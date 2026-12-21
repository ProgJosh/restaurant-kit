import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import * as s from '../../../../db/schema';
import { STEPS, type Action } from '../../../../lib/floor';

export const prerender = false;

const Body = z.object({
  action: z.enum(Object.keys(STEPS) as [Action, ...Action[]]),
  tableId: z.string().optional(),
});

const fail = (error: string, status: number) => Response.json({ error }, { status });
const changed = () => fail('Someone else already changed it', 409);

export const POST: APIRoute = async ({ params, request }) => {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('That booking cannot be changed', 400);
  const { action, tableId } = parsed.data;
  const [from, to] = STEPS[action];
  const db = drizzle(env.DB, { schema: s });
  const r = s.reservations;

  const [booking] = await db.select({ branchId: r.branchId, status: r.status, guests: r.guests }).from(r).where(eq(r.id, params.id!));
  if (!booking) return fail('We could not find that booking', 404);
  if (booking.status === 'cancelled') return fail('The guest cancelled this booking', 409);
  if (booking.status !== from) return changed();

  // The guest may cancel between the read above and the change below
  const why = async (otherwise: Response) => {
    const [latest] = await db.select({ status: r.status }).from(r).where(eq(r.id, params.id!));
    return latest?.status === 'cancelled' ? fail('The guest cancelled this booking', 409) : otherwise;
  };

  if (action !== 'confirm') {
    const moved = await db.update(r).set({ status: to }).where(and(eq(r.id, params.id!), eq(r.status, from))).returning({ id: r.id });
    return moved.length ? Response.json({ status: to }) : why(changed());
  }

  if (!tableId) return fail('Pick a table', 400);
  const [table] = await db.select({ seats: s.tables.seats }).from(s.tables).where(and(eq(s.tables.id, tableId), eq(s.tables.branchId, booking.branchId)));
  if (!table || table.seats < booking.guests) return fail('That table cannot seat them', 400);

  // The overlap check and the change are one statement, so two tablets cannot both take the table
  const confirmed = await db.run(sql`
    update reservations set status = 'confirmed', table_id = ${tableId}
    where id = ${params.id!} and status = 'requested' and not exists (
      select 1 from reservations as other
      where other.branch_id = reservations.branch_id
        and other.starts_at > reservations.starts_at - 86400
        and other.starts_at < reservations.starts_at + reservations.minutes * 60
        and other.starts_at + other.minutes * 60 > reservations.starts_at
        and other.table_id = ${tableId} and other.status in ('confirmed', 'seated')
    )`);
  return confirmed.meta.changes ? Response.json({ status: to }) : why(fail('That table is taken at that time', 409));
};
