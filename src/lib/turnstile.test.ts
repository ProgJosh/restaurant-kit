import { describe, expect, it } from 'vitest';
import { checkTurnstile, NO_TOKEN, REJECTED, TEST_SECRET, UNREACHABLE } from './turnstile';

const live = { secret: 'live-secret', form: 'order' as const, ip: '203.0.113.7' };

describe('Turnstile check', () => {
  it('lets a good token through and sends what Cloudflare needs', async () => {
    let sent: FormData | undefined;
    const result = await checkTurnstile('tok', live, async (body) => { sent = body; return { success: true, action: 'order' }; });
    expect(result).toBeNull();
    expect([sent?.get('secret'), sent?.get('response'), sent?.get('remoteip')]).toEqual(['live-secret', 'tok', '203.0.113.7']);
  });

  it('asks the customer to wait when the widget has not given a token yet', async () => {
    expect(await checkTurnstile(undefined, live, async () => ({ success: true, action: 'order' }))).toBe(NO_TOKEN);
    expect(await checkTurnstile('', live, async () => ({ success: true, action: 'order' }))).toBe(NO_TOKEN);
  });

  it('refuses a token Cloudflare rejects', async () => {
    expect(await checkTurnstile('tok', live, async () => ({ success: false }))).toBe(REJECTED);
  });

  it('refuses a token earned on the other form', async () => {
    expect(await checkTurnstile('tok', live, async () => ({ success: true, action: 'reserve' }))).toBe(REJECTED);
    expect(await checkTurnstile('tok', live, async () => ({ success: true }))).toBe(REJECTED);
  });

  it('refuses everything while no secret is set', async () => {
    let asked = false;
    expect(await checkTurnstile('tok', { ...live, secret: '' }, async () => { asked = true; return { success: true, action: 'order' }; })).toBe(UNREACHABLE);
    expect(asked).toBe(false);
  });

  it('says so when Cloudflare cannot be reached', async () => {
    expect(await checkTurnstile('tok', live, async () => { throw new Error('offline'); })).toBe(UNREACHABLE);
  });

  it('accepts the test secret without an action, for local development', async () => {
    expect(await checkTurnstile('tok', { ...live, secret: TEST_SECRET }, async () => ({ success: true }))).toBeNull();
  });
});
