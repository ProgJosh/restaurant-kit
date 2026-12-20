# Screens

## Home (`design/Main.html`, `/`)
Hero photo `public/images/table.jpg` keeps its 16:10 ratio so hotspots stay on the dishes. Positions are percentages:
belly 58,30; sinigang 74,43; karekare 23.5,13; sinangag 81,62; itlog 18.5,63; juice 58.5,81; skewers 94,54.5; lumpia 7,50.
On phones the photo is 940px wide inside a horizontal scroller.
People picker: for `g` guests, sinigang ceil(g/4), belly floor((g+1)/4), kare-kare floor(g/5), lumpia ceil(g/6), sinangag ceil(g/2), flan ceil(g/4), juice g. Show the first six that are above zero, but total all of them.

## Menu (`design/Menu.html`, `/menu`)
Sections in order: Sabaw, Ulam, Inihaw at pampagana, Kanin, Matamis at inumin.
Dishes with photos sit two per row. If a section has an odd number of photos, the first is full width with the photo on the left. Dishes without photos are full width text rows.
The Add button turns `leaf` and reads "2 in order" once the dish is in the cart. Sold out: button disabled, reads "Sold out".

## Reserve (`design/Reserve.html`, `/reserve`)
14 days from today, closed days disabled. Full times are struck through and disabled. The salt panel repeats the choice in words. The button says "Request this table" because staff still confirm.

## Checkout (`design/Checkout.html`, `/checkout`)
Cash choices: exact amount, then the first three of 500, 1000, 1500, 2000, 3000, 5000 that cover the total. Pickup hides the address fields and changes the heading to "Cash at the counter".

## Track order (`design/Status.html`, `/order/[id]`)
Headline states the expected time. Four steps: received, cooking, rider, at your door. Pickup has three. Poll every 20 seconds and stop when done or when the tab is hidden.
