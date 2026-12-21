import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

const now = sql`(unixepoch())`;

export const branches = sqliteTable('branches', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  acceptingOrders: integer('accepting_orders', { mode: 'boolean' }).notNull().default(true),
});

export const dishes = sqliteTable('dishes', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  section: text('section').notNull(),
  price: integer('price').notNull(), // whole pesos
  serves: text('serves').notNull(),
  image: text('image'),
  allergens: text('allergens', { mode: 'json' }).$type<string[]>().notNull().default([]),
  soldOut: integer('sold_out', { mode: 'boolean' }).notNull().default(false),
  // null = not counted. The database refuses to go below 0: that check is written by hand in
  // migration 0002, so keep it if a later migration rebuilds this table.
  servingsLeft: integer('servings_left'),
});

export const orders = sqliteTable('orders', {
  id: text('id').primaryKey(), // random, used in the tracking link
  number: integer('number').notNull(), // shown as DL-2218
  branchId: text('branch_id').notNull().references(() => branches.id),
  type: text('type', { enum: ['delivery', 'pickup'] }).notNull(),
  status: text('status', { enum: ['awaiting', 'new', 'cooking', 'ready', 'out', 'done', 'cancelled'] }).notNull().default('new'), // awaiting: an online order not paid yet, hidden from staff
  customer: text('customer').notNull(),
  mobile: text('mobile').notNull(),
  address: text('address', { mode: 'json' }).$type<{ street: string; barangay: string; city: string; landmark: string } | null>(),
  note: text('note').notNull().default(''),
  subtotal: integer('subtotal').notNull(),
  deliveryFee: integer('delivery_fee').notNull(),
  total: integer('total').notNull(),
  cashBill: integer('cash_bill'), // null = exact amount
  payment: text('payment', { enum: ['cash', 'online'] }).notNull().default('cash'),
  paidAt: integer('paid_at'), // unix seconds, set when an online payment is confirmed
  checkoutId: text('checkout_id'), // the PayMongo checkout session of an online order
  checkoutUrl: text('checkout_url'), // where the customer pays, kept so they can come back to it
  paymentId: text('payment_id'), // the PayMongo payment, needed for a refund
  createdAt: integer('created_at').notNull().default(now),
  updatedAt: integer('updated_at').notNull().default(now),
}, (t) => [index('orders_board').on(t.branchId, t.status, t.createdAt), uniqueIndex('orders_number').on(t.number)]);

export const orderItems = sqliteTable('order_items', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orderId: text('order_id').notNull().references(() => orders.id),
  dishId: text('dish_id').notNull(),
  name: text('name').notNull(), // copied so later menu edits never change old orders
  price: integer('price').notNull(),
  qty: integer('qty').notNull(),
}, (t) => [index('items_order').on(t.orderId)]);

export const tables = sqliteTable('tables', {
  id: text('id').primaryKey(),
  branchId: text('branch_id').notNull().references(() => branches.id),
  label: text('label').notNull(),
  seats: integer('seats').notNull(),
}, (t) => [index('tables_branch').on(t.branchId)]);

export const reservations = sqliteTable('reservations', {
  id: text('id').primaryKey(),
  branchId: text('branch_id').notNull().references(() => branches.id),
  tableId: text('table_id').references(() => tables.id), // set when staff confirm
  status: text('status', { enum: ['requested', 'confirmed', 'seated', 'done', 'declined', 'no_show', 'cancelled'] }).notNull().default('requested'), // cancelled: by the guest
  name: text('name').notNull(),
  mobile: text('mobile').notNull(),
  guests: integer('guests').notNull(),
  startsAt: integer('starts_at').notNull(), // unix seconds
  minutes: integer('minutes').notNull().default(105),
  note: text('note').notNull().default(''),
  createdAt: integer('created_at').notNull().default(now),
}, (t) => [index('res_day').on(t.branchId, t.startsAt)]);
