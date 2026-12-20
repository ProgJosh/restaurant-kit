import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { sql } from 'drizzle-orm';
import * as s from '../db/schema';
import { MAX_DISHES } from './menu';

// The whole menu in the order it was entered. `failed` lets a page tell an error from an empty menu.
export async function loadDishes() {
  try {
    const dishes = await drizzle(env.DB, { schema: s }).select().from(s.dishes).orderBy(sql`rowid`).limit(MAX_DISHES);
    return { dishes, failed: false };
  } catch (error) {
    console.error(error);
    return { dishes: [], failed: true };
  }
}
