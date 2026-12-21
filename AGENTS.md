# Dulang restaurant site

Public site (menu, cart, reservations, order tracking) plus a staff dashboard at `/staff`.
Customers pay cash (on delivery or at pickup) or online through PayMongo (GCash or card). Online payment only appears when a PayMongo key is set, and the key in use is a test key, so no real money moves. No customer accounts.

## Stack
TypeScript, Astro 7, React 19 islands, Tailwind 4, Drizzle on Cloudflare D1, deployed to Cloudflare Workers.

## Commands
- `npm run dev` start, `npm test` money and status rules, `npm run build` type check and build
- `npm run db:generate` after editing `src/db/schema.ts`, then `npm run db:local`

## Rules
- Config lives in `cloudflare.config.ts`. Do not create `wrangler.jsonc`: adapter v15 rejects it. Use the `cf` CLI, not `wrangler`.
- Bindings: `import { env } from 'cloudflare:workers'`, then `env.DB`. `Astro.locals.runtime` is gone.
- Prices are whole pesos as integers. Use `totals()`, `changeFor()`, `nextStatus()` from `src/lib/orders.ts`; never redo that math in a component.
- Build one screen per session. Do not add libraries without asking.
- Never copy the sample names, phone numbers or addresses into production data.

## Skills
- `restaurant-ui`: any public page or styling
- `restaurant-orders`: API routes, database, cart, order or reservation logic
- `restaurant-staff`: anything under `/staff`
