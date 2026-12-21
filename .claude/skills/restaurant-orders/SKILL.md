---
name: restaurant-orders
description: Data rules for Dulang orders, cart, menu and reservations. Use when writing API routes, database queries, migrations, checkout logic or reservation logic.
---

# Orders and reservations

Already written and tested, extend these instead of rewriting: `src/db/schema.ts`, `src/lib/orders.ts`, `src/lib/cart.ts`, `src/pages/api/orders.ts`.

## Order status
`new` -> `cooking` -> `ready` -> `out` (delivery only) -> `done`. `cancelled` only from `new`.
Change status only through `nextStatus(status, type)`.

## Money
- Integers in pesos. Delivery fee is `DELIVERY_FEE` (79), pickup is free.
- The server recalculates every total from database prices. Ignore any price the browser sends.
- `cashBill` null means exact amount. Reject a bill below the total. An online order has no cash bill.
- Online payment (PayMongo): the order is saved `awaiting` and staff never see it until the payment is confirmed. Amounts sent to PayMongo are centavos. Confirm a payment only by asking PayMongo again (`settleIfPaid`) and comparing with our own total, never by trusting the webhook body or the browser. A paid online order is refunded by staff in PayMongo, not cancelled on the site.
- Order items copy the dish name and price so later menu edits never change old orders.

## Endpoints
| Route | Who | Does |
|---|---|---|
| `POST /api/orders` | public | done, use as the pattern |
| `GET /api/orders/[id]` | public | status and items only, no address or mobile number |
| `POST /api/reservations` | public | creates `requested` |
| `GET /api/staff/board` | staff | open orders for one branch |
| `POST /api/staff/orders/[id]/next` | staff | moves one step |
| `POST /api/staff/reservations/[id]` | staff | confirm with a table, or decline |
| `PATCH /api/staff/dishes/[id]` | staff | price, sold out, allergens |

Each route: `export const prerender = false`, validate with zod, return `{ error }` in plain words with the right status code.

## Reservations
- 105 minutes by default, 120 for 5 or more guests. Two bookings on one table must not overlap: `a.start < b.end && b.start < a.end`. Check again on confirm.
- Store times as unix seconds. Show them in `Asia/Manila`.
- Only offer tables where `seats >= guests`, smallest first.

## Free plan limits that shape the code
- 10 ms CPU per request. Never hash passwords here; staff sign in through Cloudflare Access.
- 5 million rows read and 100,000 rows written per day. Every list query needs an index and a limit.
- At most 50 queries per request. Use `db.batch`, never a query inside a loop.

## Abuse
Public POST routes need Cloudflare Turnstile and a simple limit per mobile number before launch.

## Done when
`npm test` passes, with a new test for every new rule.
