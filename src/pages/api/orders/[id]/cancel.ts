import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { and, eq, sql } from 'drizzle-orm';
import * as s from '../../../../db/schema';

export const prerender = false;

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

// Public: the random order id in the tracking link is what lets a customer cancel. Only a `new` order can be cancelled.
export const POST: APIRoute = async ({ params }) => {
  const id = params.id!;
  const db = drizzle(env.DB, { schema: s });

  // One transaction, servings first: they go back only while the order is still new, so if the kitchen
  // accepts it at the same moment, neither the servings nor the status change.
  const [, cancelled] = await db.batch([
    db.update(s.dishes).set({
      // A dish that ran out on its own count goes back on sale, as when staff raise the count from 0
      soldOut: sql`case when ${s.dishes.servingsLeft} = 0 then 0 else ${s.dishes.soldOut} end`,
      servingsLeft: sql`${s.dishes.servingsLeft} + (select sum(${s.orderItems.qty}) from ${s.orderItems} where ${s.orderItems.orderId} = ${id} and ${s.orderItems.dishId} = ${s.dishes.id})`,
    }).where(and(
      sql`${s.dishes.servingsLeft} is not null`,
      sql`${s.dishes.id} in (select ${s.orderItems.dishId} from ${s.orderItems} where ${s.orderItems.orderId} = ${id})`,
      sql`exists (select 1 from ${s.orders} where ${s.orders.id} = ${id} and ${s.orders.status} = 'new')`,
    )),
    db.update(s.orders).set({ status: 'cancelled', updatedAt: sql`(unixepoch())` })
      .where(and(eq(s.orders.id, id), eq(s.orders.status, 'new'))).returning({ id: s.orders.id }),
  ]);
  if (cancelled.length) return json({ status: 'cancelled' });

  const [order] = await db.select({ status: s.orders.status }).from(s.orders).where(eq(s.orders.id, id));
  if (!order) return json({ error: 'We could not find that order' }, 404);
  if (order.status === 'cancelled') return json({ status: 'cancelled' }); // a second tap, or another tab
  return json({ error: 'The kitchen has already accepted this order, so it can no longer be cancelled here. Please call the branch.' }, 409);
};
