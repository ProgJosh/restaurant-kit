import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import * as s from '../../../../../db/schema';
import { nextStatus } from '../../../../../lib/orders';

export const prerender = false;

// `from` is the status the staff member saw, so two tablets tapping at once move an order only one step
const Body = z.object({ from: z.enum(['new', 'cooking', 'ready', 'out']) });

const fail = (error: string, status: number) => Response.json({ error }, { status });
const moved = () => fail('Someone else already moved it', 409);

export const POST: APIRoute = async ({ params, request }) => {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('That order cannot be moved', 400);
  const { from } = parsed.data;
  const db = drizzle(env.DB, { schema: s });

  const [order] = await db.select({ type: s.orders.type, status: s.orders.status }).from(s.orders).where(eq(s.orders.id, params.id!));
  if (!order) return fail('We could not find that order', 404);
  if (order.status === 'cancelled') return fail('The customer cancelled this order', 409);
  const to = nextStatus(from, order.type);
  if (order.status !== from || !to) return moved();

  const changed = await db.update(s.orders).set({ status: to, updatedAt: sql`(unixepoch())` })
    .where(and(eq(s.orders.id, params.id!), eq(s.orders.status, from))).returning({ id: s.orders.id });
  return changed.length ? Response.json({ status: to }) : moved();
};
