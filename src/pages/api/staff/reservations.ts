import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { and, asc, count, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import * as s from '../../../db/schema';
import { dayOf, STILL_HERE, type Booking, type Floor } from '../../../lib/floor';
import { DAYS_AHEAD, minutesFor, startsAt } from '../../../lib/reservations';

export const prerender = false;

const fail = (error: string, status: number) => Response.json({ error }, { status });

export const GET: APIRoute = async ({ url, locals }) => {
  const db = drizzle(env.DB, { schema: s });
  const branches = await db.select({ id: s.branches.id, name: s.branches.name }).from(s.branches).limit(20);
  const asked = url.searchParams.get('branchId');
  const branch = branches.find((b) => b.id === asked) ?? branches[0];
  if (!branch) return fail('No branches are set up yet', 404);

  const now = Math.floor(Date.now() / 1000);
  const midnight = startsAt(dayOf(now), '00:00');
  const r = s.reservations;
  const [tables, bookings, fresh] = await db.batch([
    db.select({ id: s.tables.id, label: s.tables.label, seats: s.tables.seats }).from(s.tables)
      .where(eq(s.tables.branchId, branch.id)).orderBy(asc(s.tables.seats), asc(s.tables.id)).limit(100),
    db.select({
      id: r.id, tableId: r.tableId, status: r.status, name: r.name, mobile: r.mobile, guests: r.guests,
      startsAt: r.startsAt, minutes: r.minutes, note: r.note, createdAt: r.createdAt,
    }).from(r).where(and(
      eq(r.branchId, branch.id),
      gte(r.startsAt, midnight),
      lt(r.startsAt, midnight + (DAYS_AHEAD + 1) * 86_400),
      inArray(r.status, ['requested', 'confirmed', 'seated']),
    )).orderBy(asc(r.startsAt)).limit(1000),
    db.select({ n: count() }).from(s.orders).where(and(eq(s.orders.branchId, branch.id), eq(s.orders.status, 'new'))),
  ]);

  const floor: Floor = {
    now, staff: locals.staff, branches, branchId: branch.id, tables,
    bookings: bookings as Booking[], newOrders: fresh[0]?.n ?? 0,
  };
  return Response.json(floor);
};

const WalkIn = z.object({
  branchId: z.string(),
  tableId: z.string({ message: 'Pick a table' }),
  guests: z.number().int().min(1, 'Pick how many are coming').max(20),
  name: z.string().trim().max(80, 'Keep the name under 80 characters'),
});

export const POST: APIRoute = async ({ request }) => {
  const parsed = WalkIn.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]!.message, 400);
  const { branchId, tableId, guests, name } = parsed.data;
  const db = drizzle(env.DB, { schema: s });

  const [table] = await db.select({ seats: s.tables.seats }).from(s.tables).where(and(eq(s.tables.id, tableId), eq(s.tables.branchId, branchId)));
  if (!table || table.seats < guests) return fail('That table cannot seat them', 400);

  const id = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);
  const minutes = minutesFor(guests);
  // One statement, so two tablets cannot both take the table
  const added = await db.run(sql`
    insert into reservations (id, branch_id, table_id, status, name, mobile, guests, starts_at, minutes)
    select ${id}, ${branchId}, ${tableId}, 'seated', ${name || 'Walk-in'}, '', ${guests}, ${now}, ${minutes}
    where not exists (
      select 1 from reservations
      where branch_id = ${branchId} and starts_at > ${now - 86_400} and starts_at < ${now + minutes * 60} and table_id = ${tableId}
        and ((status = 'confirmed' and starts_at + minutes * 60 > ${now}) or (status = 'seated' and starts_at > ${now - STILL_HERE}))
    )`);
  return added.meta.changes ? Response.json({ id }, { status: 201 }) : fail('That table has just been taken', 409);
};
