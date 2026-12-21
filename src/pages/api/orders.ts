import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { and, count, eq, gte, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import * as s from '../../db/schema';
import { branches } from '../../lib/branches';
import { OPEN_FOR, orderLimit } from '../../lib/limits';
import { onlineEnabled, payFetch, paySecret } from '../../lib/pay-env';
import { createCheckout, PayError } from '../../lib/paymongo';
import { inChunks, ITEMS_PER_INSERT, totals } from '../../lib/orders';
import { cancelOrder, sweepUnpaid } from '../../lib/settle';
import { shortOf } from '../../lib/stock';
import { formCheck } from '../../lib/turnstile-env';

export const prerender = false;

// Messages are shown to the customer as they are
const text = (min: number, max: number, message: string) => z.string({ message }).trim().min(min, message).max(max, message);

const Body = z.object({
  branchId: z.string(),
  type: z.enum(['delivery', 'pickup']),
  customer: text(2, 80, 'Tell us your name'),
  mobile: z.string().regex(/^09\d{9}$/, 'Enter a mobile number like 0917 555 0134'),
  address: z.object({
    street: text(3, 120, 'Enter your house number and street'),
    barangay: text(2, 80, 'Enter your barangay'),
    city: text(2, 80, 'Enter your city'),
    landmark: text(0, 160, 'Keep the landmark under 160 characters'),
  }).nullable(),
  // Allergies and requests for the kitchen. Optional, so a checkout page loaded before this field existed still works.
  note: text(0, 200, 'Keep the note for the kitchen under 200 characters').default(''),
  cashBill: z.number().int().positive().nullable(),
  items: z.array(z.object({ id: z.string(), qty: z.number().int().min(1).max(30) })).min(1).max(40),
  // Optional, so a checkout page loaded before online payment existed still places a cash order
  payment: z.enum(['cash', 'online']).default('cash'),
  turnstile: z.string().max(2048).optional(),
}).refine((b) => b.type === 'pickup' || b.address, { message: 'Delivery needs an address' });

const json = (data: unknown, status = 200) => Response.json(data, { status });

export const POST: APIRoute = async ({ request, url }) => {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message }, 400);
  const b = parsed.data;
  const spam = await formCheck(request, b.turnstile, 'order');
  if (spam) return json({ error: spam }, 403);
  const db = drizzle(env.DB, { schema: s });
  const online = b.payment === 'online';
  if (online && !onlineEnabled()) return json({ error: 'Online payment is not available right now. Please choose cash.' }, 409);

  // Give back the servings of checkouts nobody paid. It must never stop a new order.
  if (onlineEnabled()) await sweepUnpaid(db, paySecret(), Math.floor(Date.now() / 1000), payFetch()).catch((error) => console.error('sweep failed', error));

  // At most a few open orders per number. Branch, status and time first, so the board index does the work.
  const o = s.orders;
  const [open] = await db.select({ n: count() }).from(o).where(and(
    inArray(o.branchId, branches.map((x) => x.id)),
    inArray(o.status, ['awaiting', 'new', 'cooking', 'ready', 'out']),
    gte(o.createdAt, Math.floor(Date.now() / 1000) - OPEN_FOR),
    eq(o.mobile, b.mobile),
  ));
  const limit = orderLimit(open?.n ?? 0);
  if (limit) return json({ error: limit }, 429);

  const [branch] = await db.select().from(s.branches).where(eq(s.branches.id, b.branchId));
  if (!branch?.acceptingOrders) return json({ error: 'This branch is not taking online orders right now' }, 409);

  // Prices always come from the database, never from the browser.
  const found = await db.select().from(s.dishes).where(inArray(s.dishes.id, b.items.map((i) => i.id)));
  const lines = b.items.map((i) => ({ dish: found.find((d) => d.id === i.id), qty: i.qty }));
  const gone = lines.find((l) => !l.dish || l.dish.soldOut);
  if (gone) return json({ error: `${gone.dish?.name ?? 'A dish'} is sold out` }, 409);
  const short = shortOf(b.items, found);
  if (short) return json({ error: `Only ${short.servingsLeft} of ${short.name} left. Lower the quantity and try again` }, 409);

  const t = totals(lines.map((l) => ({ price: l.dish!.price, qty: l.qty })), b.type);
  if (!online && b.cashBill !== null && b.cashBill < t.total) return json({ error: 'That bill is smaller than the total' }, 400);

  const id = crypto.randomUUID();
  // Count the servings down in the same transaction as the order, so two customers cannot both get the last one
  const countDown = b.items
    .filter((i) => found.some((d) => d.id === i.id && d.servingsLeft !== null))
    .map((i) => db.update(s.dishes).set({
      servingsLeft: sql`${s.dishes.servingsLeft} - ${i.qty}`,
      soldOut: sql`case when ${s.dishes.servingsLeft} <= ${i.qty} then 1 else ${s.dishes.soldOut} end`,
    }).where(eq(s.dishes.id, i.id)));
  const save = db.batch([
    db.insert(s.orders).values({ id, branchId: b.branchId, type: b.type, customer: b.customer, mobile: b.mobile, address: b.address, note: b.note, cashBill: online ? null : b.cashBill, ...t,
      // An online order stays hidden from the kitchen until PayMongo confirms the payment
      status: online ? 'awaiting' : 'new', payment: b.payment,
      number: sql`(select coalesce(max(number), 2000) + 1 from orders)` }),
    ...inChunks(lines.map((l) => ({ orderId: id, dishId: l.dish!.id, name: l.dish!.name, price: l.dish!.price, qty: l.qty })), ITEMS_PER_INSERT)
      .map((chunk) => db.insert(s.orderItems).values(chunk)),
    ...countDown,
  ]);
  try {
    await save;
  } catch (error) {
    // The database check: someone else took the servings between the look above and now
    if (!`${error} ${(error as Error).cause}`.includes('CHECK constraint')) throw error;
    return json({ error: 'Someone just ordered the last of a dish. Check your order and try again' }, 409);
  }
  if (!online) return json({ id }, 201);

  // Online: open the PayMongo checkout. If that fails, release the order so nothing is held for a payment that cannot happen.
  try {
    const [saved] = await db.select({ number: s.orders.number }).from(s.orders).where(eq(s.orders.id, id));
    const checkout = await createCheckout(
      { id, number: saved!.number, lines: lines.map((l) => ({ name: l.dish!.name, price: l.dish!.price, qty: l.qty })), deliveryFee: t.deliveryFee },
      paySecret(), url.origin, payFetch(),
    );
    await db.update(s.orders).set({ checkoutId: checkout.id, checkoutUrl: checkout.url }).where(eq(s.orders.id, id));
    return json({ id, payUrl: checkout.url }, 201);
  } catch (error) {
    await cancelOrder(db, id, 'awaiting').catch(() => null);
    if (error instanceof PayError) return json({ error: error.message }, 502);
    throw error;
  }
};
