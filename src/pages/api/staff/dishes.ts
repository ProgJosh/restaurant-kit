import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { and, count, eq, gte, sql } from 'drizzle-orm';
import * as s from '../../../db/schema';
import { NewDish } from '../../../lib/dish-rules';
import { MAX_DISHES, type Menu } from '../../../lib/menu';

export const prerender = false;

const fail = (error: string, status: number) => Response.json({ error }, { status });

export const GET: APIRoute = async ({ url, locals }) => {
  const db = drizzle(env.DB, { schema: s });
  // The menu is the same everywhere; the branch only decides the counts in the sidebar
  const branches = await db.select({ id: s.branches.id }).from(s.branches).limit(20);
  const asked = url.searchParams.get('branchId');
  const branchId = (branches.find((b) => b.id === asked) ?? branches[0])?.id ?? '';

  const now = Math.floor(Date.now() / 1000);
  const [dishes, fresh, requests] = await db.batch([
    db.select().from(s.dishes).orderBy(sql`rowid`).limit(MAX_DISHES),
    db.select({ n: count() }).from(s.orders).where(and(eq(s.orders.branchId, branchId), eq(s.orders.status, 'new'))),
    db.select({ n: count() }).from(s.reservations)
      .where(and(eq(s.reservations.branchId, branchId), gte(s.reservations.startsAt, now - 3600), eq(s.reservations.status, 'requested'))),
  ]);

  const menu: Menu = { staff: locals.staff, dishes, newOrders: fresh[0]?.n ?? 0, waiting: requests[0]?.n ?? 0 };
  return Response.json(menu);
};

export const POST: APIRoute = async ({ request }) => {
  const parsed = NewDish.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]!.message, 400);
  const db = drizzle(env.DB, { schema: s });

  const existing = await db.select({ name: s.dishes.name }).from(s.dishes).limit(MAX_DISHES);
  if (existing.length >= MAX_DISHES) return fail(`The menu holds ${MAX_DISHES} dishes at most`, 409);
  // Also stops a second tap after a slow connection from adding the dish twice
  const name = parsed.data.name.toLowerCase();
  if (existing.some((d) => d.name.toLowerCase() === name)) return fail(`There is already a dish called ${parsed.data.name}`, 409);

  const [dish] = await db.insert(s.dishes).values({ id: crypto.randomUUID(), ...parsed.data }).returning();
  return Response.json(dish, { status: 201 });
};
