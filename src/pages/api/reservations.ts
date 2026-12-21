import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { and, count, eq, gte, inArray, lt } from 'drizzle-orm';
import { z } from 'zod';
import * as s from '../../db/schema';
import { branches } from '../../lib/branches';
import { formCheck } from '../../lib/turnstile-env';
import { bookingLimit, BOOKINGS_WITHIN } from '../../lib/limits';
import { DAYS_AHEAD, freeTable, MAX_GUESTS, minutesFor, slotsFor, startsAt, upcomingDays } from '../../lib/reservations';

export const prerender = false;

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

// Messages are shown to the customer as they are
const Choice = z.object({
  branchId: z.string().refine((id) => branches.some((b) => b.id === id), 'Pick a branch'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a day'),
  guests: z.coerce.number().int().min(1, 'Pick how many are coming').max(MAX_GUESTS, `For more than ${MAX_GUESTS}, please call the branch`),
});
const Body = Choice.extend({
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Pick a time'),
  name: z.string({ message: 'Tell us your name' }).trim().min(2, 'Tell us your name').max(80, 'Tell us your name'),
  mobile: z.string().regex(/^09\d{9}$/, 'Enter a mobile number like 0917 555 0134'),
  note: z.string().trim().max(200, 'Keep the note under 200 characters'),
  turnstile: z.string().max(2048).optional(),
});

// Everything needed to work out which times are still open on one day
async function load(branchId: string, date: string) {
  const db = drizzle(env.DB, { schema: s });
  const midnight = startsAt(date, '00:00');
  const [tables, bookings] = await db.batch([
    db.select({ id: s.tables.id, seats: s.tables.seats }).from(s.tables).where(eq(s.tables.branchId, branchId)).limit(100),
    db.select({ tableId: s.reservations.tableId, guests: s.reservations.guests, startsAt: s.reservations.startsAt, minutes: s.reservations.minutes })
      .from(s.reservations)
      .where(and(
        eq(s.reservations.branchId, branchId),
        gte(s.reservations.startsAt, midnight),
        lt(s.reservations.startsAt, midnight + 86_400),
        inArray(s.reservations.status, ['requested', 'confirmed', 'seated']),
      ))
      .limit(200),
  ]);
  return { db, tables, bookings };
}

const slots = (branchId: string, date: string, now: number) =>
  upcomingDays(now).some((d) => d.date === date) ? slotsFor(branches.find((b) => b.id === branchId)!.close, date, now) : [];

export const GET: APIRoute = async ({ url }) => {
  const parsed = Choice.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message }, 400);
  const { branchId, date, guests } = parsed.data;
  const times = slots(branchId, date, Date.now() / 1000);
  if (!times.length) return json({ times: [] });
  const { tables, bookings } = await load(branchId, date);
  return json({ times: times.map((time) => ({ time, full: !freeTable(tables, bookings, startsAt(date, time), guests) })) });
};

export const POST: APIRoute = async ({ request }) => {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message }, 400);
  const { branchId, date, time, guests, name, mobile, note, turnstile } = parsed.data;
  const spam = await formCheck(request, turnstile, 'reserve');
  if (spam) return json({ error: spam }, 403);
  if (!slots(branchId, date, Date.now() / 1000).includes(time)) return json({ error: 'That time can no longer be booked. Please pick another.' }, 409);

  // At most a few requests per number a day, cancelled ones included. A request made in the last day starts no
  // earlier than a day ago and no later than the last bookable day, so the day index does the work.
  const now = Math.floor(Date.now() / 1000);
  const r = s.reservations;
  const [made] = await drizzle(env.DB, { schema: s }).select({ n: count() }).from(r).where(and(
    inArray(r.branchId, branches.map((x) => x.id)),
    gte(r.startsAt, now - BOOKINGS_WITHIN),
    lt(r.startsAt, now + (DAYS_AHEAD + 1) * 86_400),
    gte(r.createdAt, now - BOOKINGS_WITHIN),
    eq(r.mobile, mobile),
  ));
  const limit = bookingLimit(made?.n ?? 0);
  if (limit) return json({ error: limit }, 429);

  const { db, tables, bookings } = await load(branchId, date);
  const start = startsAt(date, time);
  if (!freeTable(tables, bookings, start, guests)) return json({ error: 'That time has just filled up. Please pick another.' }, 409);

  // Staff choose the table when they confirm
  const id = crypto.randomUUID();
  await db.insert(s.reservations).values({ id, branchId, name, mobile, guests, note, startsAt: start, minutes: minutesFor(guests) });
  return json({ id }, 201);
};
