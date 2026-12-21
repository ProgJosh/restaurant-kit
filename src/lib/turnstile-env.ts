// The Turnstile keys for this run. `npm run dev` always uses the always-pass test keys, because the real
// widget only works on the live hostname. A build always uses the real ones, and with none set it refuses every form.
import { env } from 'cloudflare:workers';
import { checkTurnstile, TEST_SECRET, TEST_SITE_KEY, type FormName } from './turnstile';

export const siteKey = (): string => (import.meta.env.DEV ? TEST_SITE_KEY : env.TURNSTILE_SITE_KEY ?? '');

// Returns null when the form may go through, otherwise what to tell the customer
export function formCheck(request: Request, token: string | undefined, form: FormName) {
  const secret = import.meta.env.DEV ? TEST_SECRET : env.TURNSTILE_SECRET ?? '';
  return checkTurnstile(token, { secret, form, ip: request.headers.get('cf-connecting-ip') });
}
