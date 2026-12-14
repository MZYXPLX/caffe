Redraw every punch card slot on the existing "Caffe app design" canvas as a coffee cup (D53). Keep every other board, token and component as it is.

## Context

One drink is one punch. A cup is full until its slot is punched, and empty once it is: you drink the coffee, so the cup empties. Slots carry no drink names: "Pour-over", "Before 9 am", "Oat milk", "Cold brew" and "Any drink" all go. Drink-specific tasks belong to a later feature, Sidequest (D54), which is not designed now. The reward text stays "6 punches = 1 standard drink".

Most of a nearly done card is empty cups, so the design has to show how close the reward is in another way. The owner chose option B, with a ring on the next cup and a clear line saying how many are left.

## The cup

- A 1.5px outline mug in the Lucide style, with a handle and no saucer.
- **Still to come (full):**
  - text-muted #8B96A0 outline;
  - filled with coffee in #5C6670 up to just under the rim;
  - two short steam lines above it at card size. Mini rows have no steam.
- **Punched (empty):** pink #FF7ABF outline, hollow, no steam. Pink grows as the card fills.
- **Next cup:**
  - the first cup still to come;
  - drawn in text #F3F5F6, still full;
  - at card size its tile has a 2px text-colour border.
  - A full card has no next cup.
- **Just punched (check-in success screens):** the tile has a 2px pink border, with "Now" under the cup at 13px.
- **About to be punched (staff scan result, before Confirm):** the cup is pink and empty, and its tile has a 1px dashed pink border.
- Full and empty differ by fill and steam as well as by colour, so the difference still reads without colour.

## Where it goes

- **Card size:** cups in tiles, background surface-inner #242C31, radius 16.
  - 1d welcome: 3 across in 2 rows, 64px (6 in a line looked crowded).
  - 7b check-in success: 3 across in 2 rows, 56px.
  - Check-in at an event: 4 across, 56px.
  - 8b card detail: 6 across, never under 48px.
  - 8c reward ready: 6 across, 30px.
  - Staff scan result and add customer results: 6 across, 32px. Staff boards have no next-cup ring.
  - The punch grid states on the map, punch card and pass board.
- **Mini punch row:** 16px cups, 4px apart, at most 6 per row, followed by "4 of 6" in pink. The mini row is used on Home, Wallet, the café sheet and the café page.

## The line that says how close you are

Under every customer card, in pink, at body 16/24 600, with tabular figures:
- "5 more for your reward" or "1 more for your reward";
- "Reward ready" when the card is full.

Card detail also says "6 punches = 1 standard drink." and "Your standard drink appears here when the card is full.", in place of "free drink".

## Rules

- Pink is for punch cards only.
- No emoji, no gradients, nothing pill-shaped.
- British spelling, sentence case.
- Every card still reads at 360 wide and at the largest font size.
- Screen readers hear the count and what is left, for example "4 of 6 punches, 2 more for your reward".
