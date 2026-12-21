import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { eq } from 'drizzle-orm';
import * as s from '../../../../db/schema';
import { payFetch, paySecret } from '../../../../lib/pay-env';
import { cancelOrder, releaseUnpaid } from '../../../../lib/settle';

export const prerender = false;

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

// Public: the random order id in the tracking link is what lets a customer cancel.
// A cash order can be cancelled while it is new. An online order that is not paid yet can always be. A paid one needs a refund, so the branch does that.
export const POST: APIRoute = async ({ params }) => {
  const id = params.id!;
  const db = drizzle(env.DB, { schema: s });
  const [order] = await db.select({ id: s.orders.id, status: s.orders.status, payment: s.orders.payment, total: s.orders.total, checkoutId: s.orders.checkoutId })
    .from(s.orders).where(eq(s.orders.id, id));
  if (!order) return json({ error: 'We could not find that order' }, 404);
  if (order.status === 'cancelled') return json({ status: 'cancelled' }); // a second tap, or another tab

  if (order.status === 'awaiting') {
    // Close the checkout first, so nobody can pay for an order that is already cancelled
    if (await releaseUnpaid(db, order, paySecret(), payFetch())) return json({ status: 'cancelled' });
    const [now] = await db.select({ status: s.orders.status }).from(s.orders).where(eq(s.orders.id, id));
    if (now?.status === 'cancelled') return json({ status: 'cancelled' });
    return json({ error: now?.status === 'awaiting'
      ? 'We could not close your payment page just now. Please try again in a moment.'
      : 'Your payment just went through, so this order can no longer be cancelled here. Please call the branch and we will refund it.' }, 409);
  }
  if (order.status === 'new' && order.payment === 'online') {
    return json({ error: 'This order is already paid online, so it cannot be cancelled here. Please call the branch and we will refund it.' }, 409);
  }
  // One transaction, servings first: they go back only while the order is still new, so if the kitchen
  // accepts it at the same moment, neither the servings nor the status change.
  if (order.status === 'new' && (await cancelOrder(db, id, 'new'))) return json({ status: 'cancelled' });

  const [latest] = await db.select({ status: s.orders.status }).from(s.orders).where(eq(s.orders.id, id));
  if (latest?.status === 'cancelled') return json({ status: 'cancelled' });
  return json({ error: 'The kitchen has already accepted this order, so it can no longer be cancelled here. Please call the branch.' }, 409);
};
