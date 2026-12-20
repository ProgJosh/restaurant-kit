import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { eq } from 'drizzle-orm';
import * as s from '../../../db/schema';

export const prerender = false;

// Public: anyone with the link can call this, so it never returns the name, address or mobile number.
export const GET: APIRoute = async ({ params }) => {
  const db = drizzle(env.DB, { schema: s });
  const [found, items] = await db.batch([
    db.select({ number: s.orders.number, type: s.orders.type, status: s.orders.status }).from(s.orders).where(eq(s.orders.id, params.id!)),
    db.select({ name: s.orderItems.name, price: s.orderItems.price, qty: s.orderItems.qty }).from(s.orderItems).where(eq(s.orderItems.orderId, params.id!)).limit(40),
  ]);
  const order = found[0];
  if (!order) return Response.json({ error: 'We could not find that order' }, { status: 404 });
  return Response.json({ ...order, items }, { headers: { 'cache-control': 'no-store' } });
};
