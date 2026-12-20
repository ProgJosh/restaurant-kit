import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { eq, sql } from 'drizzle-orm';
import type { SQLiteUpdateSetSource } from 'drizzle-orm/sqlite-core';
import * as s from '../../../../db/schema';
import { DishChange } from '../../../../lib/dish-rules';

export const prerender = false;

const fail = (error: string, status: number) => Response.json({ error }, { status });

export const PATCH: APIRoute = async ({ params, request }) => {
  const parsed = DishChange.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]!.message, 400);
  const db = drizzle(env.DB, { schema: s });
  // The count and the on-sale switch must not contradict each other
  const { servingsLeft, soldOut } = parsed.data;
  const change: SQLiteUpdateSetSource<typeof s.dishes> = { ...parsed.data };
  if (servingsLeft === 0) change.soldOut = true;
  // A new count puts a dish back on sale if running out is what took it off
  else if (servingsLeft && soldOut === undefined) change.soldOut = sql`case when ${s.dishes.servingsLeft} = 0 then 0 else ${s.dishes.soldOut} end`;
  // Putting a dish that ran out back on sale stops the count
  else if (soldOut === false && servingsLeft === undefined) change.servingsLeft = sql`nullif(${s.dishes.servingsLeft}, 0)`;

  // Orders already placed keep their own copy of the name and price
  const [dish] = await db.update(s.dishes).set(change).where(eq(s.dishes.id, params.id!)).returning();
  return dish ? Response.json(dish) : fail('We could not find that dish', 404);
};
