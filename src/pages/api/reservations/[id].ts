import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { eq } from 'drizzle-orm';
import * as s from '../../../db/schema';

export const prerender = false;

// Public: anyone with the link can call this, so it returns the status only, never the name or mobile number.
export const GET: APIRoute = async ({ params }) => {
  const db = drizzle(env.DB, { schema: s });
  const [booking] = await db.select({ status: s.reservations.status }).from(s.reservations).where(eq(s.reservations.id, params.id!));
  if (!booking) return Response.json({ error: 'We could not find that booking' }, { status: 404 });
  return Response.json(booking, { headers: { 'cache-control': 'no-store' } });
};
