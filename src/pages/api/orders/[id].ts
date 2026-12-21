import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { eq } from 'drizzle-orm';
import * as s from '../../../db/schema';
import { payFetch, paySecret } from '../../../lib/pay-env';
import { settleIfPaid } from '../../../lib/settle';

export const prerender = false;

// Public: anyone with the link can call this, so it never returns the name, address or mobile number.
export const GET: APIRoute = async ({ params }) => {
  const db = drizzle(env.DB, { schema: s });
  const [found, items] = await db.batch([
    db.select({ id: s.orders.id, number: s.orders.number, type: s.orders.type, status: s.orders.status, payment: s.orders.payment, total: s.orders.total, checkoutId: s.orders.checkoutId })
      .from(s.orders).where(eq(s.orders.id, params.id!)),
    db.select({ name: s.orderItems.name, price: s.orderItems.price, qty: s.orderItems.qty }).from(s.orderItems).where(eq(s.orderItems.orderId, params.id!)).limit(40),
  ]);
  const order = found[0];
  if (!order) return Response.json({ error: 'We could not find that order' }, { status: 404 });
  // An online order is paid on PayMongo's page, so ask it whether that has happened
  const status = order.status === 'awaiting' && (await settleIfPaid(db, order, paySecret(), payFetch())) ? 'new' : order.status;
  return Response.json({ number: order.number, type: order.type, status, payment: order.payment, items }, { headers: { 'cache-control': 'no-store' } });
};
