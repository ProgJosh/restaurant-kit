import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { and, eq, gt, inArray } from 'drizzle-orm';
import * as s from '../../../../db/schema';

export const prerender = false;

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

// The guest cancels from their booking page. Anyone with the link can, as with orders.
export const POST: APIRoute = async ({ params }) => {
  const id = params.id!;
  const now = Math.floor(Date.now() / 1000);
  const db = drizzle(env.DB, { schema: s });
  const r = s.reservations;

  // The same rule as canCancel in lib/booking.ts, checked in the statement that changes it, so staff and guest cannot both win
  const cancelled = await db.update(r).set({ status: 'cancelled' })
    .where(and(eq(r.id, id), inArray(r.status, ['requested', 'confirmed']), gt(r.startsAt, now)))
    .returning({ id: r.id });
  if (cancelled.length) return json({ status: 'cancelled' });

  const [booking] = await db.select({ status: r.status }).from(r).where(eq(r.id, id));
  if (!booking) return json({ error: 'We could not find that booking' }, 404);
  if (booking.status === 'cancelled') return json({ status: 'cancelled' }); // pressed twice
  if (booking.status === 'declined') return json({ error: 'The branch has already declined this booking, so there is nothing to cancel.' }, 409);
  return json({ error: 'Your booking time has started, so it can no longer be cancelled here. Please call the branch.' }, 409);
};
