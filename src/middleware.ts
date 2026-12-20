import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';
import { teamKeys, verifyAccess } from './lib/access';

// Access keys rarely change, so keep them for an hour
let cached: { keys: Awaited<ReturnType<typeof teamKeys>>; until: number } | null = null;
async function keys(teamDomain: string) {
  if (!cached || cached.until < Date.now()) cached = { keys: await teamKeys(teamDomain), until: Date.now() + 3_600_000 };
  return cached.keys;
}

export const onRequest = defineMiddleware(async (context, next) => {
  // Match on the route that will run, not the typed URL, so an odd spelling cannot slip past
  if (!context.routePattern.startsWith('/api/staff')) return next();

  // There is no Access in front of `npm run dev`. A build always checks.
  let who: { email: string } | null = { email: 'Local preview' };
  if (!import.meta.env.DEV) {
    who = await verifyAccess(
      context.request.headers.get('cf-access-jwt-assertion'),
      { teamDomain: env.ACCESS_TEAM_DOMAIN, aud: env.ACCESS_AUD },
      keys,
      Date.now() / 1000,
    );
  }
  if (!who) return Response.json({ error: 'Sign in again to use the staff pages' }, { status: 403 });

  context.locals.staff = who.email;
  const response = await next();
  response.headers.set('cache-control', 'no-store');
  return response;
});
