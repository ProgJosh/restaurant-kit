import { expect, test, vi } from 'vitest';
import { centavos, checkPaid, createCheckout, expireCheckout, isTestKey, METHODS, paidEvent, PayError, type Post, UNREACHABLE, verifySignature } from './paymongo';

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const session = (attributes: object) => ({ data: { id: 'cs_1', type: 'checkout_session', attributes } });
const order = { id: 'ord-1', number: 2050, lines: [{ name: 'Sinigang', price: 320, qty: 2 }, { name: 'Halo-halo', price: 150, qty: 1 }], deliveryFee: 79 };

test('pesos become centavos', () => {
  expect(centavos(320)).toBe(32000);
});

test('a checkout lists every line and the delivery fee, in centavos, and comes back to the order page', async () => {
  const send = vi.fn<Post>(async () => reply(200, session({ checkout_url: 'https://checkout.paymongo.com/abc' })));
  const result = await createCheckout(order, 'sk_test_x', 'https://dulang.example', send);
  expect(result).toEqual({ id: 'cs_1', url: 'https://checkout.paymongo.com/abc' });
  const [url, init] = send.mock.calls[0]!;
  expect(url).toBe('https://api.paymongo.com/v1/checkout_sessions');
  expect((init.headers as Record<string, string>).authorization).toBe(`Basic ${btoa('sk_test_x:')}`);
  const sent = JSON.parse(init.body as string).data.attributes;
  expect(sent.line_items).toEqual([
    { name: 'Sinigang', amount: 32000, currency: 'PHP', quantity: 2 },
    { name: 'Halo-halo', amount: 15000, currency: 'PHP', quantity: 1 },
    { name: 'Delivery', amount: 7900, currency: 'PHP', quantity: 1 },
  ]);
  expect(sent).toMatchObject({ payment_method_types: METHODS, reference_number: 'ord-1', success_url: 'https://dulang.example/order/ord-1', cancel_url: 'https://dulang.example/order/ord-1' });
});

test('pickup has no delivery line', async () => {
  const send = vi.fn<Post>(async () => reply(200, session({ checkout_url: 'https://x' })));
  await createCheckout({ ...order, deliveryFee: 0 }, 'sk_test_x', 'https://d.example', send);
  expect(JSON.parse(send.mock.calls[0]![1].body as string).data.attributes.line_items).toHaveLength(2);
});

test('a refused or unreachable payment service becomes one plain message', async () => {
  await expect(createCheckout(order, 'sk_test_x', 'https://d', async () => reply(401, { errors: [{ detail: 'Invalid key' }] }))).rejects.toThrow(UNREACHABLE);
  await expect(createCheckout(order, 'sk_test_x', 'https://d', async () => { throw new Error('offline'); })).rejects.toBeInstanceOf(PayError);
  await expect(createCheckout(order, 'sk_test_x', 'https://d', async () => reply(200, session({})))).rejects.toThrow(UNREACHABLE);
});

test('paid means a payment inside the session says paid, whatever the session status says', async () => {
  const pay = (status: string) => session({ status: 'active', payments: [{ id: 'pay_9', attributes: { status, amount: 64000 } }] });
  expect(await checkPaid('cs_1', 'sk', async () => reply(200, pay('paid')))).toEqual({ paid: true, paymentId: 'pay_9', amount: 64000 });
  expect(await checkPaid('cs_1', 'sk', async () => reply(200, pay('pending')))).toEqual({ paid: false });
  expect(await checkPaid('cs_1', 'sk', async () => reply(200, session({ status: 'active' })))).toEqual({ paid: false });
  await expect(checkPaid('cs_1', 'sk', async () => reply(500, {}))).rejects.toBeInstanceOf(PayError);
});

test('expiring: closed means the order can be released, a payment under way means leave it', async () => {
  expect(await expireCheckout('cs_1', 'sk', async () => reply(200, session({ status: 'expired' })))).toBe(true);
  expect(await expireCheckout('cs_1', 'sk', async () => reply(404, {}))).toBe(true);
  const refuse = (after: object): Post => async (url) => (url.endsWith('/expire') ? reply(400, { errors: [{ detail: 'no' }] }) : reply(200, session(after)));
  expect(await expireCheckout('cs_1', 'sk', refuse({ status: 'expired', payments: [] }))).toBe(true); // already expired
  expect(await expireCheckout('cs_1', 'sk', refuse({ status: 'active', payments: [{ id: 'p', attributes: { status: 'paid', amount: 1 } }] }))).toBe(false);
  expect(await expireCheckout('cs_1', 'sk', refuse({ status: 'active', payments: [] }))).toBe(false); // an ongoing payment
});

test('a test key is recognised', () => {
  expect(isTestKey('sk_test_abc')).toBe(true);
  expect(isTestKey('sk_live_abc')).toBe(false);
});

// ---- webhook ----
const secret = 'whsk_secret';
const body = JSON.stringify({ data: { id: 'evt_1', type: 'event', attributes: { type: 'checkout_session.payment.paid', livemode: false, data: { id: 'cs_77', type: 'checkout_session', attributes: { reference_number: 'ord-1' } } } } });
const now = 1_800_000_000;
async function signed(t: number, text = body, key = secret) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`${t}.${text}`));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

test('a correctly signed test webhook passes, from te or from li', async () => {
  const sig = await signed(now);
  expect(await verifySignature(`t=${now},te=${sig},li=`, body, secret, now)).toBe(true);
  expect(await verifySignature(`t=${now},te=,li=${sig}`, body, secret, now)).toBe(true);
});

test('a webhook is refused when anything is off', async () => {
  const sig = await signed(now);
  expect(await verifySignature(`t=${now},te=${sig},li=`, body + ' ', secret, now)).toBe(false); // body changed
  expect(await verifySignature(`t=${now},te=${sig},li=`, body, 'whsk_other', now)).toBe(false); // wrong secret
  expect(await verifySignature(`t=${now + 1},te=${sig},li=`, body, secret, now)).toBe(false); // timestamp changed
  expect(await verifySignature(`t=${now - 301},te=${await signed(now - 301)},li=`, body, secret, now)).toBe(false); // too old
  expect(await verifySignature(`t=${now},te=,li=`, body, secret, now)).toBe(false); // no signature
  expect(await verifySignature(null, body, secret, now)).toBe(false);
  expect(await verifySignature(`t=${now},te=${sig},li=`, body, '', now)).toBe(false); // no secret set
});

test('only a paid checkout event names a session and an order', () => {
  expect(paidEvent(body)).toEqual({ sessionId: 'cs_77', orderId: 'ord-1' });
  expect(paidEvent(body.replace('checkout_session.payment.paid', 'payment.failed'))).toBeNull();
  expect(paidEvent(body.replace('"reference_number":"ord-1"', '"reference_number":""'))).toBeNull();
  expect(paidEvent('not json')).toBeNull();
  expect(paidEvent('{}')).toBeNull();
});
