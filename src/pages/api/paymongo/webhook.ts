import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { eq } from 'drizzle-orm';
import * as s from '../../../db/schema';
import { payFetch, paySecret, webhookSecret } from '../../../lib/pay-env';
import { paidEvent, verifySignature } from '../../../lib/paymongo';
import { settleIfPaid } from '../../../lib/settle';

export const prerender = false;

// PayMongo calls this when a customer pays. It is public, so the signature is checked on the raw text before anything
// else, and what the event says is only used to know which order to ask PayMongo about.
export const POST: APIRoute = async ({ request }) => {
  const raw = await request.text();
  if (!(await verifySignature(request.headers.get('paymongo-signature'), raw, webhookSecret(), Date.now() / 1000))) {
    return new Response('Bad signature', { status: 400 });
  }
  const event = paidEvent(raw);
  if (!event) return new Response('ok'); // some other event: nothing to do

  const db = drizzle(env.DB, { schema: s });
  const [order] = await db.select({ id: s.orders.id, status: s.orders.status, total: s.orders.total, checkoutId: s.orders.checkoutId })
    .from(s.orders).where(eq(s.orders.id, event.orderId));
  // An order we do not know, or one for another checkout: retrying would never help, so answer yes
  if (!order || order.checkoutId !== event.sessionId) {
    console.error('paid event for an order we cannot match', event.orderId);
    return new Response('ok');
  }
  if (order.status !== 'awaiting') return new Response('ok'); // already settled, or cancelled

  await settleIfPaid(db, order, paySecret(), payFetch());
  const [after] = await db.select({ status: s.orders.status }).from(s.orders).where(eq(s.orders.id, order.id));
  // Still unpaid in our books (PayMongo could not be reached): ask PayMongo to send the event again
  return after?.status === 'awaiting' ? new Response('try again', { status: 503 }) : new Response('ok');
};
