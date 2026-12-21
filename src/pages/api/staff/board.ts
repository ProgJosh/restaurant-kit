import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { and, count, desc, eq, gte, inArray } from 'drizzle-orm';
import * as s from '../../../db/schema';
import type { Board, Ticket } from '../../../lib/board';
import { onlineEnabled, payFetch, paySecret } from '../../../lib/pay-env';
import { sweepUnpaid } from '../../../lib/settle';

export const prerender = false;

export const GET: APIRoute = async ({ url, locals }) => {
  const db = drizzle(env.DB, { schema: s });
  const branches = await db.select({ id: s.branches.id, name: s.branches.name, acceptingOrders: s.branches.acceptingOrders }).from(s.branches).limit(20);
  const asked = url.searchParams.get('branchId');
  const branch = branches.find((b) => b.id === asked) ?? branches[0];
  if (!branch) return Response.json({ error: 'No branches are set up yet' }, { status: 404 });

  const open = and(eq(s.orders.branchId, branch.id), inArray(s.orders.status, ['new', 'cooking', 'ready', 'out']));
  const now = Math.floor(Date.now() / 1000);
  // Staff keep this screen open, so it is a good moment to give back the servings of checkouts nobody paid
  if (onlineEnabled()) await sweepUnpaid(db, paySecret(), now, payFetch()).catch((error) => console.error('sweep failed', error));
  const [orders, items, waiting] = await db.batch([
    db.select({
      id: s.orders.id, number: s.orders.number, type: s.orders.type, status: s.orders.status, customer: s.orders.customer,
      mobile: s.orders.mobile, address: s.orders.address, note: s.orders.note, total: s.orders.total,
      cashBill: s.orders.cashBill, payment: s.orders.payment, createdAt: s.orders.createdAt, updatedAt: s.orders.updatedAt,
    }).from(s.orders).where(open).orderBy(desc(s.orders.createdAt), desc(s.orders.number)).limit(100),
    // A join, because D1 caps the number of values in an "in (...)" list. 4000 = 100 orders of 40 lines.
    db.select({ orderId: s.orderItems.orderId, name: s.orderItems.name, qty: s.orderItems.qty })
      .from(s.orderItems).innerJoin(s.orders, eq(s.orderItems.orderId, s.orders.id)).where(open).orderBy(s.orderItems.id).limit(4000),
    // A request whose time passed an hour ago is no longer worth answering
    db.select({ n: count() }).from(s.reservations)
      .where(and(eq(s.reservations.branchId, branch.id), gte(s.reservations.startsAt, now - 3600), eq(s.reservations.status, 'requested'))),
  ]);

  const board: Board = {
    now,
    waiting: waiting[0]?.n ?? 0,
    staff: locals.staff,
    branches,
    branchId: branch.id,
    orders: orders.map((o) => ({ ...o, items: items.filter((i) => i.orderId === o.id).map(({ name, qty }) => ({ name, qty })) }) as Ticket),
  };
  return Response.json(board);
};
