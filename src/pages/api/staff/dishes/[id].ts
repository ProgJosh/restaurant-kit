import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { eq } from 'drizzle-orm';
import * as s from '../../../../db/schema';
import { DishChange } from '../../../../lib/dish-rules';

export const prerender = false;

const fail = (error: string, status: number) => Response.json({ error }, { status });

export const PATCH: APIRoute = async ({ params, request }) => {
  const parsed = DishChange.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]!.message, 400);
  const db = drizzle(env.DB, { schema: s });
  // Orders already placed keep their own copy of the name and price
  const [dish] = await db.update(s.dishes).set(parsed.data).where(eq(s.dishes.id, params.id!)).returning();
  return dish ? Response.json(dish) : fail('We could not find that dish', 404);
};
