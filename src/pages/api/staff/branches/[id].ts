import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import * as s from '../../../../db/schema';

export const prerender = false;

const Body = z.object({ acceptingOrders: z.boolean() });

export const PATCH: APIRoute = async ({ params, request }) => {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Say whether the branch is taking orders' }, { status: 400 });
  const db = drizzle(env.DB, { schema: s });
  const changed = await db.update(s.branches).set(parsed.data).where(eq(s.branches.id, params.id!)).returning({ id: s.branches.id });
  return changed.length ? Response.json(parsed.data) : Response.json({ error: 'We could not find that branch' }, { status: 404 });
};
