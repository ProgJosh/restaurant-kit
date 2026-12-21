// The PayMongo keys for this run. With no secret key set, online payment is simply not offered and checkout takes cash only.
import { env } from 'cloudflare:workers';
import { isTestKey, type Post } from './paymongo';

export const paySecret = (): string => env.PAYMONGO_SECRET_KEY ?? '';
export const webhookSecret = (): string => env.PAYMONGO_WEBHOOK_SECRET ?? '';
export const onlineEnabled = () => Boolean(paySecret());
// A test key moves no real money, so checkout says so
export const payTestMode = () => isTestKey(paySecret());

// `npm run dev` may point the payment calls at a stand-in server (PAYMONGO_API_BASE in .env.local), so the flow can be
// tried without an account. A deployed build ignores it, so the secret key can only ever go to PayMongo.
export function payFetch(): Post | undefined {
  const base = import.meta.env.DEV ? (import.meta.env as Record<string, string | undefined>).PAYMONGO_API_BASE : undefined;
  return base ? (url, init) => fetch(url.replace('https://api.paymongo.com/v1', base), init) : undefined;
}
