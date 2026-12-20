import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { and, asc, count, eq, gte, inArray, isNotNull, lt, lte, sum } from 'drizzle-orm';
import * as s from '../../../db/schema';
import { dayOf } from '../../../lib/floor';
import { MAX_DISHES } from '../../../lib/menu';
import { DAYS_AHEAD, startsAt } from '../../../lib/reservations';
import { LOW_AT } from '../../../lib/stock';
import type { DayBooking, LowDish, Today } from '../../../lib/today';

export const prerender = false;

export const GET: APIRoute = async ({ url, locals }) => {
  const db = drizzle(env.DB, { schema: s });
  const branches = await db.select({ id: s.branches.id, name: s.branches.name, acceptingOrders: s.branches.acceptingOrders }).from(s.branches).limit(20);
  const asked = url.searchParams.get('branchId');
  const branch = branches.find((b) => b.id === asked) ?? branches[0];
  if (!branch) return Response.json({ error: 'No branches are set up yet' }, { status: 404 });

  const now = Math.floor(Date.now() / 1000);
  const midnight = startsAt(dayOf(now), '00:00');
  const r = s.reservations;
  const o = s.orders;
  const fresh = and(eq(o.branchId, branch.id), eq(o.status, 'new'));
  const [tables, bookings, orders, items, sales, low] = await db.batch([
    db.select({ id: s.tables.id, label: s.tables.label, seats: s.tables.seats }).from(s.tables)
      .where(eq(s.tables.branchId, branch.id)).orderBy(asc(s.tables.seats), asc(s.tables.id)).limit(100),
    db.select({
      id: r.id, tableId: r.tableId, status: r.status, name: r.name, mobile: r.mobile, guests: r.guests,
      startsAt: r.startsAt, minutes: r.minutes, note: r.note, createdAt: r.createdAt,
    }).from(r).where(and(
      eq(r.branchId, branch.id),
      gte(r.startsAt, midnight),
      lt(r.startsAt, midnight + (DAYS_AHEAD + 1) * 86_400),
      inArray(r.status, ['requested', 'confirmed', 'seated', 'done']),
    )).orderBy(asc(r.startsAt)).limit(1000),
    db.select({ id: o.id, number: o.number, type: o.type, note: o.note, createdAt: o.createdAt })
      .from(o).where(fresh).orderBy(asc(o.createdAt), asc(o.number)).limit(100),
    db.select({ orderId: s.orderItems.orderId, name: s.orderItems.name, qty: s.orderItems.qty })
      .from(s.orderItems).innerJoin(o, eq(s.orderItems.orderId, o.id)).where(fresh).orderBy(s.orderItems.id).limit(4000),
    // Cash is collected when an order is finished, so that is when it counts. The createdAt bound keeps the index in use.
    db.select({ type: o.type, bills: count(), sales: sum(o.total).mapWith(Number) }).from(o)
      .where(and(eq(o.branchId, branch.id), eq(o.status, 'done'), gte(o.createdAt, midnight - 86_400), gte(o.updatedAt, midnight)))
      .groupBy(o.type),
    db.select({ id: s.dishes.id, name: s.dishes.name, servingsLeft: s.dishes.servingsLeft }).from(s.dishes)
      .where(and(eq(s.dishes.soldOut, false), isNotNull(s.dishes.servingsLeft), lte(s.dishes.servingsLeft, LOW_AT)))
      .orderBy(asc(s.dishes.servingsLeft)).limit(MAX_DISHES),
  ]);

  const today: Today = {
    now,
    staff: locals.staff,
    branches,
    branchId: branch.id,
    tables,
    bookings: bookings as DayBooking[],
    orders: orders.map((order) => ({ ...order, items: items.filter((i) => i.orderId === order.id).map(({ name, qty }) => ({ name, qty })) })),
    sales,
    low: low as LowDish[],
  };
  return Response.json(today);
};
