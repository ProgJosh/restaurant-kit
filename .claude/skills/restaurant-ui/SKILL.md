---
name: restaurant-ui
description: Design system for the Dulang restaurant site. Use when building or styling any public page or component (home, menu, reserve, checkout, order tracking).
---

# Restaurant UI

The finished design is in `design/<Screen>.html`. It is the source of truth for copy, spacing and layout.
To save tokens, find the section first (`grep -n "How many are eating" design/Main.html`) and read only those lines. Never read every design file.

## Look
A table covered in banana leaf, seen from above. Flat blocks of color, huge condensed headlines, food shot from directly overhead.

| Token | Use |
|---|---|
| `leaf` | header, footer, selected state |
| `leaf-2` | second green, staff chart |
| `capiz` | page background |
| `paper` | cards, inputs |
| `salt` | one main action per screen: check out, place order. Reserve panels |
| `yolk` | order and add buttons, selected dish |
| `ink` / `mute` | text / secondary text |

Text on `yolk` is always `ink`. Text on `salt` is always white.

## Type
- Headlines: class `display`, sentence case. Desktop 102 to 150px for page titles, 92px sections, 46 to 60px panels. Phone 78, 64, 46.
- Everything else: Albert Sans. Body 17px, never below 15px. Weight 700 for names, prices, buttons.

## Layout
- Container `max-w-[1440px]`, side padding 40px, 20px on phones. Single breakpoint at 860px.
- Panels radius 18px, dish cards 16px, buttons and inputs 10px. No shadows, no gradients.
- Buttons at least 46px tall. Main buttons 52 to 58px.
- The order and reservation summary is sticky on desktop and becomes a sticky bottom bar on phones.

## Do not
- Add small caps labels above headings, arrows in buttons, icons in circles, stat rows, or emoji.
- Center headlines. Everything aligns left.
- Crop food photos at an angle or place text over the food.
- Color a single word of a headline.

## Islands
Pages are static Astro. Only these are React, with `client:visible`: table hotspots, people picker, cart, reservation picker, checkout form.

Screen by screen notes: `references/screens.md`. Read only the heading you need.

## Done when
The screen matches the design at 1440 and 390 wide, works by keyboard, shows empty, sold-out and error states, and `npm run build` passes.
