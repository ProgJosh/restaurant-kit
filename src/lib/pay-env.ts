// The PayMongo keys for this run. With no secret key set, online payment is simply not offered and checkout takes cash only.
import { env } from 'cloudflare:workers';
import { isTestKey, type Post } from './paymongo';

// These two are not declared in cloudflare.config.ts (see the note there), so they are not in the Env type.
// A deployed build reads them from the Worker's secrets. `npm run dev` reads them from .dev.vars, which is read at run
// time and never goes into a build. Do not read them from import.meta.env: Astro copies every value in .env files into the build.
const bindings = env as unknown as Record<string, string | undefined>;

export const paySecret = (): string => bindings.PAYMONGO_SECRET_KEY ?? '';
export const webhookSecret = (): string => bindings.PAYMONGO_WEBHOOK_SECRET ?? '';
export const onlineEnabled = () => Boolean(paySecret());
// A test key moves no real money, so checkout says so
export const payTestMode = () => isTestKey(paySecret());

// `npm run dev` may point the payment calls at a stand-in server (PAYMONGO_API_BASE in .dev.vars), so the flow can be
// tried without an account. A deployed build ignores it, so the secret key can only ever go to PayMongo.
export function payFetch(): Post | undefined {
  const base = import.meta.env.DEV ? bindings.PAYMONGO_API_BASE : undefined;
  return base ? (url, init) => fetch(url.replace('https://api.paymongo.com/v1', base), init) : undefined;
}
