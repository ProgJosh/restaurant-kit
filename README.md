# Dulang restaurant website

1. Unzip, open the folder in a terminal, run `npm install`. Needs Node 22.23.4 or newer.
2. `npm run db:local`, then `npm run db:seed`, then `npm run dev`.
3. Open Claude Code (or OpenCode) in this folder. Both read the same `AGENTS.md` and `.claude/skills`.

Already written and tested: database tables, sample menu, money and status rules, cart, and the place-order API.

## Build order, one session each
1. `Build the shared header and footer, then the Home page from design/Main.html.`
2. `Build the Menu page with the working cart.`
3. `Build Checkout and the order tracking page.`
4. `Build the reservations API and the Reserve page.`
5. `Build the staff Orders board.` Then Reservations, Menu, Today.

Start a new session (`/clear`) between steps so old work is not paid for again.

## Going live
1. `npx cf auth login`, then create the database: `npx cf d1 create --name dulang`.
2. Put the new id in `cloudflare.config.ts`, then `npx cf d1 migrations apply <id>`.
3. Protect `/staff` and `/api/staff` with Cloudflare Access, and put the team domain and Audience tag in `cloudflare.config.ts`.
4. Create a Turnstile widget for your hostname and put its site key in `TURNSTILE_SITE_KEY`. The order and reserve forms are refused until the secret is set.
5. The first time, upload the Turnstile secret with the deploy: `npm run deploy -- --secrets-file secrets.json`, where the file holds `{"TURNSTILE_SECRET": "..."}`. Delete the file afterwards. Later deploys keep the secret, so plain `npm run deploy` is enough. Its "Missing required secrets" warning is expected.

`npm run dev` always uses Cloudflare's test keys, which pass every check. Do not put the secret in `.dev.vars`.

The name, people, prices and phone numbers are made up. Replace all of them.
