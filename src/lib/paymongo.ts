// PayMongo Checkout Sessions, called with plain fetch (no SDK). Every function takes the network call as its last
// argument so the rules can be tested without the internet. Amounts here are pesos; PayMongo wants centavos.
const API = 'https://api.paymongo.com/v1';

export const centavos = (pesos: number) => pesos * 100;
// Only the methods the docs show working with a checkout session. Maya is left out until its value is confirmed.
export const METHODS = ['gcash', 'card'];
// A checkout nobody pays is released after this long, and its servings go back on the menu
export const UNPAID_AFTER = 30 * 60;
export const isTestKey = (secret: string) => secret.startsWith('sk_test_');

export type Post = (url: string, init: RequestInit) => Promise<Response>;
const call: Post = (url, init) => fetch(url, init);

const headers = (secret: string) => ({ authorization: `Basic ${btoa(`${secret}:`)}`, 'content-type': 'application/json' });

export class PayError extends Error {}
export const UNREACHABLE = 'We could not reach the payment service. Please try again, or choose cash.';

type Session = { id: string; attributes: { status?: string; checkout_url?: string; payments?: { id: string; attributes: { status: string; amount: number } }[] } };

async function request(path: string, secret: string, init: RequestInit, send: Post) {
  const response = await send(`${API}${path}`, { ...init, headers: headers(secret) }).catch(() => null);
  if (!response) throw new PayError(UNREACHABLE);
  const body = (await response.json().catch(() => null)) as { data?: Session; errors?: { detail?: string }[] } | null;
  return { ok: response.ok, status: response.status, session: body?.data, detail: body?.errors?.[0]?.detail ?? '' };
}

export type Checkout = { id: string; url: string };

// `order` is what the customer is paying for. The checkout page shows these lines and the delivery fee.
export async function createCheckout(
  order: { id: string; number: number; lines: { name: string; price: number; qty: number }[]; deliveryFee: number },
  secret: string, origin: string, send: Post = call,
): Promise<Checkout> {
  const line = (name: string, price: number, qty: number) => ({ name, amount: centavos(price), currency: 'PHP', quantity: qty });
  const items = order.lines.map((l) => line(l.name, l.price, l.qty));
  if (order.deliveryFee) items.push(line('Delivery', order.deliveryFee, 1));
  const back = `${origin}/order/${order.id}`;
  const { ok, session } = await request('/checkout_sessions', secret, {
    method: 'POST',
    body: JSON.stringify({ data: { attributes: {
      line_items: items, payment_method_types: METHODS, reference_number: order.id, description: `Dulang order DL-${order.number}`,
      success_url: back, cancel_url: back, send_email_receipt: false, show_line_items: true,
    } } }),
  }, send);
  const url = session?.attributes.checkout_url;
  if (!ok || !session?.id || !url) throw new PayError(UNREACHABLE);
  return { id: session.id, url };
}

export type Paid = { paid: true; paymentId: string; amount: number } | { paid: false };

// "At most one entry in payments has status paid" (PayMongo docs). The session's own status only says active or expired.
export async function checkPaid(id: string, secret: string, send: Post = call): Promise<Paid> {
  const { ok, session } = await request(`/checkout_sessions/${encodeURIComponent(id)}`, secret, { method: 'GET' }, send);
  if (!ok || !session) throw new PayError(UNREACHABLE);
  const payment = session.attributes.payments?.find((p) => p.attributes.status === 'paid');
  return payment ? { paid: true, paymentId: payment.id, amount: payment.attributes.amount } : { paid: false };
}

// true: the session is closed and cannot be paid now. false: it has a payment or one under way, so leave the order alone.
export async function expireCheckout(id: string, secret: string, send: Post = call): Promise<boolean> {
  const { ok, status } = await request(`/checkout_sessions/${encodeURIComponent(id)}/expire`, secret, { method: 'POST' }, send);
  if (ok || status === 404) return true;
  // 400 is "already expired", "has a paid payment" or "has an ongoing payment". Ask which.
  const now = await request(`/checkout_sessions/${encodeURIComponent(id)}`, secret, { method: 'GET' }, send);
  return now.session?.attributes.status === 'expired' && !now.session.attributes.payments?.some((p) => p.attributes.status === 'paid');
}

// ---- Webhook ----

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const TOLERANCE = 5 * 60; // seconds a webhook may differ from our clock

async function sign(secret: string, message: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message)));
}

// Compares every character, so the time it takes says nothing about how much matched
function same(a: string, b: string) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

// Header: "t=<unix seconds>,te=<test signature>,li=<live signature>". The signature is HMAC-SHA256 of "<t>.<raw body>"
// with the webhook's own secret. A test key puts its signature in te and leaves li empty, a live key does the opposite.
export async function verifySignature(header: string | null, rawBody: string, secret: string, now: number): Promise<boolean> {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => { const i = p.indexOf('='); return [p.slice(0, i).trim(), p.slice(i + 1).trim()]; }));
  const t = Number(parts.t);
  const given = parts.te || parts.li;
  if (!Number.isFinite(t) || !given || Math.abs(now - t) > TOLERANCE) return false;
  return same(await sign(secret, `${parts.t}.${rawBody}`), given);
}

// The checkout session and our order id (the reference number we sent) from a "paid" event, or null for any other
// event. The event's own contents are never trusted for the amount: the caller asks PayMongo again with checkPaid.
export function paidEvent(rawBody: string): { sessionId: string; orderId: string } | null {
  try {
    const attributes = JSON.parse(rawBody)?.data?.attributes;
    if (attributes?.type !== 'checkout_session.payment.paid') return null;
    const sessionId = attributes.data?.id;
    const orderId = attributes.data?.attributes?.reference_number;
    return typeof sessionId === 'string' && sessionId && typeof orderId === 'string' && orderId ? { sessionId, orderId } : null;
  } catch {
    return null;
  }
}
