// The database side of online payment: mark an order paid, or release one nobody paid. Each change is one statement
// that only applies while the order is in the status it was read in, so a webhook, a page visit and a cancel
// arriving together cannot both win.
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import * as s from '../db/schema';
import { branches } from './branches';
import { centavos, checkPaid, expireCheckout, PayError, type Post, UNPAID_AFTER } from './paymongo';

type Db = DrizzleD1Database<typeof s>;
type Unpaid = { id: string; total: number; checkoutId: string | null };

// Cancel an order and give its servings back, only while it is still in `from`
export async function cancelOrder(db: Db, id: string, from: 'new' | 'awaiting'): Promise<boolean> {
  const [, cancelled] = await db.batch([
    db.update(s.dishes).set({
      // A dish that ran out on its own count goes back on sale, as when staff raise the count from 0
      soldOut: sql`case when ${s.dishes.servingsLeft} = 0 then 0 else ${s.dishes.soldOut} end`,
      servingsLeft: sql`${s.dishes.servingsLeft} + (select sum(${s.orderItems.qty}) from ${s.orderItems} where ${s.orderItems.orderId} = ${id} and ${s.orderItems.dishId} = ${s.dishes.id})`,
    }).where(and(
      sql`${s.dishes.servingsLeft} is not null`,
      sql`${s.dishes.id} in (select ${s.orderItems.dishId} from ${s.orderItems} where ${s.orderItems.orderId} = ${id})`,
      sql`exists (select 1 from ${s.orders} where ${s.orders.id} = ${id} and ${s.orders.status} = ${from})`,
    )),
    db.update(s.orders).set({ status: 'cancelled', updatedAt: sql`(unixepoch())` })
      .where(and(eq(s.orders.id, id), eq(s.orders.status, from))).returning({ id: s.orders.id }),
  ]);
  return cancelled.length > 0;
}

// Ask PayMongo whether this order has been paid, and if so send it to the kitchen. true when it was just settled.
export async function settleIfPaid(db: Db, order: Unpaid, secret: string, send?: Post): Promise<boolean> {
  if (!order.checkoutId || !secret) return false;
  try {
    const paid = await checkPaid(order.checkoutId, secret, send);
    // The amount is checked against our own total, never taken from the browser or the webhook body
    if (!paid.paid || paid.amount !== centavos(order.total)) return false;
    const done = await db.update(s.orders)
      .set({ status: 'new', paidAt: sql`(unixepoch())`, paymentId: paid.paymentId, updatedAt: sql`(unixepoch())` })
      .where(and(eq(s.orders.id, order.id), eq(s.orders.status, 'awaiting'))).returning({ id: s.orders.id });
    return done.length > 0;
  } catch (error) {
    if (error instanceof PayError) return false; // PayMongo did not answer. The next visit or the webhook tries again.
    throw error;
  }
}

// Close the checkout, then cancel the order. If the checkout cannot be closed because a payment is under way,
// check once for the result and leave the order for the kitchen. true when the order was cancelled.
export async function releaseUnpaid(db: Db, order: Unpaid, secret: string, send?: Post): Promise<boolean> {
  if (order.checkoutId) {
    let closed = false;
    try {
      closed = await expireCheckout(order.checkoutId, secret, send);
    } catch (error) {
      if (!(error instanceof PayError)) throw error;
    }
    if (!closed) {
      await settleIfPaid(db, order, secret, send);
      return false;
    }
  }
  return cancelOrder(db, order.id, 'awaiting');
}

// Checkouts left unpaid for UNPAID_AFTER give their servings back. A few at a time, so one request stays small.
export async function sweepUnpaid(db: Db, secret: string, now: number, send?: Post): Promise<number> {
  const stale = await db.select({ id: s.orders.id, total: s.orders.total, checkoutId: s.orders.checkoutId }).from(s.orders).where(and(
    inArray(s.orders.branchId, branches.map((b) => b.id)),
    eq(s.orders.status, 'awaiting'),
    lt(s.orders.createdAt, now - UNPAID_AFTER),
  )).limit(5);
  let released = 0;
  for (const order of stale) {
    if (await settleIfPaid(db, order, secret, send)) continue; // paid after all, and the webhook never arrived
    if (await releaseUnpaid(db, order, secret, send)) released += 1;
  }
  return released;
}
