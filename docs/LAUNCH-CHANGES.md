# Launch changes of 26 Dec 2026: what the code says

Notes for whoever builds the owner's launch changes of 26 Dec 2026 (D144 to D150). Found by reading `183819de` with two helpers on 26 Dec 2026; nothing was run.

**Asked, not answered yet.** The PM's suggestions; ask before building the part.

1. Paid tickets: a proof the host has not answered gives the place 1 hour before the start. The ticket then appears, and the host sees "Payment not confirmed".
2. A community with one organiser: their own visit counts only if a co-host scans them.
3. "Allow friends to see you're here" is not offered at a café where the person is going to a hidden event or hangout around that time.
4. Every café on the map: nearest first, a search in the list, how a café without a card looks, and whether it can have reviews and a rank.
5. An event at a café without a card: the host ticks "I've arranged this with the café", and the page says the host arranged it.
6. The line above the map opens one new list of events and hangouts, with areas only. "Near you" means the same neighbourhood.
7. Someone only a host has scanned gets the white tick, not the right to review.

Migrations are named by their number. App paths start at `app/src/`.

## 1. One-time cards out

- App, goes: `app/c/[code].tsx`, `app/scan-card.tsx`, `components/checkIn/CardScanner.tsx` and `PrintedCardView.tsx`, `components/staff/PrintedCards.tsx`, `lib/printedCard.ts`, `lib/staffCards.ts`, `data/cardRefusal.ts`, `data/types/printedCard.ts`, `data/sim/printedCards.ts` and `printedScans.ts`. About 20 more need edits, mainly `components/staff/ShiftFlow.tsx` and `components/wallet/WalletList.tsx`.
- Admin: `cafes/[id]/cards/`, `lib/cards.ts`, `components/PrintSheet.tsx`, the link on the café page, one flag text.
- Server: 20270103100000, 20270103110000, 20270103120000, 20270103130000. Keep `visits.method = 'card'` allowed for old rows. Tests 130 to 132 go; 140, 178 and `checks/hosted.sql` mention cards.
- The friends camera (`components/friends/FriendCamera.tsx`) and the store QR (`/get`) do not depend on it.
- `/c/` is in the native link list (`app.config.ts`), so that line goes with the next build. Flow 18 goes.

## 2. XP and the Leaderboard hidden

- One constant, like `PUSHES_WORK` in `lib/firstVersion.ts`. The tab bar is a list of its own (`components/ui/TabBar.tsx`).
- XP shows on Home, after a scan, on events, people's pages, the wallet, sharing, the counter, the map (ring, note, spoken label), Profile, deleting an account, sign-in texts, the website and the store listings. 69 app test files mention these words.
- Server texts: `tell_undone`, `tell_challenge`, `tell_season` (20261223190000), `tell_season_ending` (20261223210000). The undo text is also about punches, so it is reworded, not stopped.
- `SeasonResultOpener.tsx` opens by itself; `VerifyOffer.tsx` imports from it.
- The season rows and the monthly close must keep running: the community ranking needs them.

## 3. Cafés and Explore

- **Opening on Explore:** `/` is Home, and about 30 places fall back to it. Signed-out people start on Explore already. 24 of 25 flows wait for Home first (`e2e/flows/common/start.yaml`). The location question then comes at the first opening.
- **Start a hangout:** the form can take a starting place (`FormView.tsx`), but `app/hangouts/start.tsx` has no café parameter. Use the tab's own checks first (verified, one open hangout at a time), or a person fills in the form and is stopped at Post.
- **Every café:** `status = 'live'` means partner in 23 functions, and a café needs a brand with slots and a reward. A flag of its own is needed. A café without a brand drops out of `names_place` (20261230100000), so a title that names it would reach people who are not verified. `hangout_where` refuses cafés that are not live.
- `explore_cafes` returns the whole city at once, and answers stop at 1,000 rows. One café per row and per swipe; load tests used 60 cafés.
- The app shows "Closed" when hours are missing, a "New" chip without reviews, and "Your first drink here starts a card".
- **The line above the map:** it fits beside `SavedLine` in `explore/index.tsx`. There is no count on the server yet. Areas are plain text such as "Gulberg III". An event's area is shown only when the area has two or more live cafés, otherwise the city; hangouts have no such guard. The server does not know where the person is.

## 4. Events and tickets

- Partner only today: `check_event_time` (20261223100000, which also refuses times outside listed hours), `propose_event` and `change_event` (20270112100000), accept and lapse.
- An event put in as confirmed tells no followers: the notice hangs on requested becoming confirmed (20261223190000).
- A price is a second call after the event exists, so an event that is live at once is first announced as free.
- **Ticket code:** `lib/totp.ts`, `ChangingCode` and `QrCode.tsx` can be reused. The code must cover the event and the word ticket, and wrong tickets need their own counter, or they block the barista's pass (`verify_pass`, 20261224130000).
- **Attendance:** `event_attendance.visit_id` is required, unique and goes with the visit (20261222180000). These read attendance through visits and would drop host scans: `community_totals`, `find_flags`, `close_seasons`, `event_check_in`, `event_after`.
- A deleted person's attendance stays only if they have a visit, punch or reward (20270104100000).
- An unanswered payment proof becomes going one hour before the start (20270105120000), and at once for a walk-in (20270105150000).
- The double punch reads the event on the visit (20261223150000); it must read the host's scan.
- Undoing a punch deletes attendance by visit (20261231130000). A host's scan must stay.
- Counter, comes out: `EventScan.tsx`, most of `lib/staffEvents.ts`, parts of `ShiftFlow.tsx` and `lib/staffCopy.ts`. The owner's event requests and the choice of perk stay. Flow 07 is mostly rewritten.
- The host has no guest list today, only counts (`ManageEventView.tsx`).
- `flags.staff_id` points to café staff, so a host needs a column of its own.
- Test logins cannot be organisers (20270113100000), so a store reviewer cannot reach the host's scan.

## 5. Community ranking

- `community_totals` and `community_board` (20261230110000) stay. Women-only events count only for verified women. The total includes organisers (D74), so "with guests" needs its own count.

## 6. Check in, and friends at a café

- `private.friends` and `are_friends` can be reused; a block ends a friendship.
- Distance is checked on the phone only, never on the server.
- A friend seen at a café during a hangout or event can give away its hidden place.
- The store answers on location change (`STORE-LISTINGS.md`, the Explore text, 3.7, T3, T8).
- The table needs one key to the person that goes with the account, and an end time.
- The mark above a café (`ScrollMap.tsx`) can be reused; it is tied to communities today and shows two and "+N".

## Café data

- **OpenStreetMap:** may be stored and shown with credit. A count on 26 Dec 2026 found 95 named cafés in Lahore, 17 with opening hours and 45 with an address. A list built on it may have to be shared under the same licence.
- **Overture Maps places:** may be stored, with credit to each source (Meta, Microsoft, Foursquare). Its guide mentions no opening hours. Lahore was not counted.
- **Google Places:** names and places may not be stored.
