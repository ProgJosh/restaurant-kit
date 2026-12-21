// Cloudflare Turnstile: the public order and reservation forms send a token, the server asks Cloudflare if it is good.

// Cloudflare's published test keys. They always pass, so `npm run dev` works without a real widget.
export const TEST_SITE_KEY = '1x00000000000000000000AA';
export const TEST_SECRET = '1x0000000000000000000000000000000AA';

export type FormName = 'order' | 'reserve';

// Shown to the customer as they are
export const NO_TOKEN = 'Wait a moment for the spam check to finish, then try again.';
export const REJECTED = 'The spam check did not pass. Please try again.';
export const UNREACHABLE = 'We could not run the spam check. Please try again in a moment.';

type Verdict = { success?: boolean; action?: string };

// Returns null when the token is good, otherwise what to tell the customer
export async function checkTurnstile(
  token: string | undefined,
  { secret, form, ip }: { secret: string; form: FormName; ip: string | null },
  post: (body: FormData) => Promise<Verdict> = siteverify,
): Promise<string | null> {
  if (!secret) return UNREACHABLE; // not set up means no form gets through
  if (!token) return NO_TOKEN;
  const body = new FormData();
  body.set('secret', secret);
  body.set('response', token);
  if (ip) body.set('remoteip', ip);
  let verdict: Verdict;
  try {
    verdict = await post(body);
  } catch {
    return UNREACHABLE;
  }
  if (verdict.success !== true) return REJECTED;
  // A token earned on one form cannot be spent on the other. The test secret does not report an action.
  if (secret !== TEST_SECRET && verdict.action !== form) return REJECTED;
  return null;
}

async function siteverify(body: FormData): Promise<Verdict> {
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
  if (!response.ok) throw new Error(`siteverify ${response.status}`);
  return response.json();
}
