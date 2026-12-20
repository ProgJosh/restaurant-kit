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
3. Protect `/staff` with Cloudflare Access and add Turnstile to the public forms.
4. `npm run deploy`.

The name, people, prices and phone numbers are made up. Replace all of them.
