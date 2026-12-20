---
name: restaurant-staff
description: Staff dashboard rules for Dulang. Use when building or changing any page under /staff (today, orders board, reservations timeline, menu editor).
---

# Staff dashboard

Designs: `design/Staff-Today.html`, `Staff-Orders.html`, `Staff-Reservations.html`, `Staff-Menu.html`. Read only the one you are building.
Same tokens as `restaurant-ui`. Differences: page titles 46px, body 16px, panels radius 14px, sidebar 220px in `leaf`.

## Build
- One static Astro shell per page with one React app (`client:only="react"`). Data comes from `/api/staff/*`.
- Protect `/staff` and `/api/staff` with Cloudflare Access. Also verify the `Cf-Access-Jwt-Assertion` header on the server, against the team's public keys. Do not write a login form.
- Poll every 10 seconds while the tab is visible, pause when hidden. Play a sound only for a new order.

## Screens
- **Today**: what needs an answer comes first (salt panel, oldest on top), then seats by half hour, sales by channel, dishes running low.
- **Orders**: four columns, New, Cooking, Ready, Out for delivery. One button per ticket, named after what happens: Accept and cook, Mark ready, Hand to rider, Picked up and paid, Mark delivered. Cooking for 20 minutes or more shows "late" in words and in `salt`. Allergy notes always have the yellow background.
- **Reservations**: rows are tables, columns are hours. Seated is solid, confirmed is light green, waiting is dashed yellow. Never rely on color alone.
- **Menu**: click a row to edit at the right. The on-sale switch saves at once; the form needs Save changes.

## Interaction
- Update the screen first, then send. If it fails, put the ticket back and say what failed.
- It must work on a tablet by touch: 44px targets, nothing that needs hover.
- Use a real `<table>` for sales and the menu list.

## Done when
A new order placed on the public site shows up within 10 seconds and can be taken to done without a page reload.
