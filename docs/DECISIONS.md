# Decisions

Every product decision, newest changes at the top of each table. **Confirmed** means the project owner chose it. **Default** means it is a working assumption proposed during planning: build on it only after the owner confirms, or when the milestone that needs it arrives and the owner has been asked.

To change a decision, edit its row (status, date, what was decided) and, if it changes a rule, update `CLAUDE.md` and `spec/index.html` in the same commit.

## Confirmed

| ID | Decision | Confirmed |
|---|---|---|
| D1 | The app is called Caffe (working name). English only; no Urdu version for now. | Oct 2026 |
| D2 | Launch city is Lahore. | Oct 2026 |
| D3 | Phase 1: per-café punch cards, café ranking from reviews, and a user leaderboard of XP from coffees and challenges, kept separate from punches. | Oct 2026 |
| D4 | Cafés are onboarded one by one by the Caffe team. | Oct 2026 |
| D5 | Customers are added by cafés at the counter when offered a punch card. | Oct 2026 |
| D6 | Visual direction: the owner's neon isometric night map, with each café as a glowing glass hut. Earlier directions (Kashi tiles, sketch, pixel art, 2.5D road) are dropped. | Oct 2026 |
| D7 | "Caffe app design" is the design canvas carried forward. | Oct 2026 |
| D57 | Explore is a street. It opens on one zigzag street of cafés in the same isometric night style. The café nearest the bottom is the focus; tapping it shows that café's card. Swiping up and down moves forward and back along the street, and tapping above the focus brings the next café down. The customer picks the order, nearest first by default. Filters (Open now, My cards, Events) keep every café on the street and only move the focus to the next café that matches. "Show all" at the top zooms out and rearranges the street into the full map of real positions (the map built in S1 step 3, D25); tapping a hut there returns to the street with that café as the focus. The direction to each café comes from its stored location and the phone's location and compass. Every change between these is animated (D56). Replaces the single map in the canvas map guide. Drawn on the canvas 14 Dec 2026 (PR #18) in the flat street look, which the owner chose. Owner. | 14 Dec 2026 |
| D56 | Motion: the app should feel smooth and polished, with state of the art animation. Movement follows the finger and can be caught mid-move, things settle with springs at the speed they were flicked, and taps answer at once. Gestures and animation run on the UI thread, so a new test build adds the gesture, animation and haptics packages (with location and the S2 camera, so the owner reinstalls once). A full motion board from Claude Design comes first. Every screen review includes a smoothness check on a mid-range Android phone. Owner, after finding the S1 screens stiff and jittery. Built on the canvas 14 Dec 2026 (PR #18): the sheet now settles on a spring (was 280 ms), the map eases on a spring (was 320 ms), and the route draws with ease out (was linear); tokens in `CLAUDE.md` under Motion. | 14 Dec 2026 |
| D54 | Sidequest is a later feature, not Phase 1: one XP card per customer, with its own design apart from the punch card, holding a list of tasks such as particular coffees or quests. Finishing the list pays XP and assigns a new list. XP only, never punches. Needs its own design before it is planned (listed under "Later" in `MILESTONES.md`). Owner. | 14 Dec 2026 |
| D53 | Punch card slots show a coffee cup: full until that slot is punched, empty once it is. Slots carry no drink names, because one drink is one punch; drink-specific tasks belong to Sidequest (D54). The owner chose the look from two options (canvas `1797211383-b669`, PR #16): full grey cups still to come, empty pink cups once punched, a white ring on the next cup, and a pink "N more for your reward" line under each card. Owner, from the S1 step 1 phone check. | 14 Dec 2026 |
| D52 | Owner previews: each worker step reaches the owner's installed test app as an over-the-air preview update (EAS Update), not a web link, so the owner sees the real app on a real phone. A new build is needed only when native parts change. | 14 Dec 2026 |
| D51 | Screens first: after M3, every remaining screen is built in the real app with invented data and approved by the owner on a phone (S0 to S5 in `MILESTONES.md`) before its server work and before costly integrations (WhatsApp and SMS for real numbers, push, invite links, monitoring). Invented data only in dev and staging builds. Server work already built stays connected. Owner, because screens seen late were costly to redo. | 14 Dec 2026 |
| D50 | Action colour is burgundy `#962D4F` (was orange `#BD4B2D`): the one primary button and the staff mode band, white text at 7.5:1. Burgundy is too dark for a tab icon, so the active tab icon and label are `text` white. Owner, in the canvas (version `1797186156-019f`). | 13 Dec 2026 |
| D49 | The bottom sheet has no 1px line on its top edge; the one shadow alone sets it off the map. Owner, from the M1b phone check (the canvas still draws the line). | 13 Dec 2026 |
| D47 | Counter phone timings: the counter phone locks to the name list after 10 minutes idle or on End shift; a shift lasts at most 12 hours; 5 wrong PINs block that person for 5 minutes. | 13 Dec 2026 |
| D48 | Rewards can be redeemed at any café of the brand that gave them, matching the shared punch card for a chain. Each reward also records the café that issued it. | 13 Dec 2026 |
| D46 | Way of working: one worker session at a time; the PM steers it step by step and checks each reply; the PM merges after verifying and green CI, with no owner approval needed per merge. Target: a running app in about two weeks from 13 Dec 2026. | 13 Dec 2026 |
| D45 | The map and live cafés (with their brands) can be seen before sign-in. Signing in is asked for at the first action that needs an account, such as check in, joining a community or going to an event. | 13 Dec 2026 |
| D44 | Café staff: one shared counter phone per café, signed in once for the café by its owner. Baristas tap their name and a 4-digit PIN to give punches, which unlocks counter jobs only. Roles are `owner` and `barista`. Owners use their own phone (own sign-in, no PIN) for owner actions (events, perks, review replies, numbers), or their own PIN on the counter phone. The Caffe team adds staff and sets PINs in Phase 1. | 13 Dec 2026 |
| D43 | Design rules in CLAUDE.md and the spec follow the design canvas: check-in, leaderboard, list and staff cards have a 1px line border, Home, café, community and event cards have none (accent border for state); pink also marks the check-in pass timer; orange also marks the staff band; the active tab is an orange icon with a white label, not filled; extra type sizes 18, 22 and 24; gutter 16px at 360px wide or narrower. | 12 Dec 2026 |
| D40 | Group orders: the payer is scanned for all the drinks, or each friend with the app is scanned for their own. No shared-order feature in Phase 1. | 10 Dec 2026 |
| D23 | Drinks per scan: up to 20 by default, set per café, so one scan covers a group order. Scans over 10 drinks are flagged for the Caffe team. XP still counts only 3 drinks per café per day (D24). | 10 Dec 2026 |
| D24 | XP per drink: 10 XP per drink, at most 3 drinks and 2 check-ins per café per day count toward XP; +40 XP for a first visit to a new café. | 10 Dec 2026 |
| D22 | "At the café" radius: 150 m. Within it the main action is Check in; elsewhere it is Route. | 10 Dec 2026 |
| D20 | Sign-in codes and counter invite links go by WhatsApp first (WhatsApp Business API), with a Pakistani SMS gateway as fallback. Specific providers chosen in M2. | 10 Dec 2026 |
| D21 | Tech stack: Expo React Native with TypeScript, React Native Skia for the map, Supabase (Postgres and PostGIS), Expo push, Next.js admin, Sentry and PostHog. Messaging channel: see D20. | 9 Dec 2026 |
| D8 | Communities and events are part of Phase 1, not a later phase. Each community has its own page, and a café hosting an event shows the community's mark over its hut. | 8 Dec 2026 |

## Defaults awaiting confirmation

| ID | Decision | Default | Needed by |
|---|---|---|---|
| D60 | When the expired pass shows | The pass renews its code every 30 s while it shows. If the app comes back from the background, or the phone is unlocked, after the code's window has passed, it shows the expired code (7c) with "Show a new code" instead of a new code. Built in S1 step 6. | S1 owner check |
| D59 | Street swipe direction | Swiping down pulls the next café down into focus, as tapping above does; swiping up goes back one. Swipes on the café sheet still move the sheet. | Street map design |
| D58 | Street order with location off | "Nearest first" needs the phone's location. With location off, the street starts with the top-ranked café in the city and offers to turn location on. | Street map design |
| D55 | Closing soon | A café shows "Closing soon" (caution colour) from 30 minutes before it closes. No rule set it; board 4b draws a café 25 minutes from closing. Built in S1 step 4. | S1 owner check |
| D42 | Production app id | Not chosen. Dev and staging use `com.caffeapp.dev` and `com.caffeapp.staging` as placeholders. The production id is permanent once uploaded to Google Play, so choose it (ideally from the owned domain) before the first Play upload | M6 |
| D25 | Map | Stylised isometric layout built from real coordinates; walk times from a routing service | M7 |
| D26 | Café pricing | Free for the first cohort; no billing in Phase 1 | Pilot |
| D27 | Communities as a fifth tab | Five tabs: Home, Explore, Communities, Wallet, Leaderboard. The canvas already uses this. | M9 |
| D28 | Second way to join | Customers can also join from a community's invite link, not only at the counter | M9 |
| D29 | Who creates communities | The Caffe team, after approving an organiser; no self-serve creation | M9 |
| D30 | Who creates events | Organisers propose; the host café accepts within 48 hours or the request lapses | M9 |
| D31 | Event attendance XP | +30 per event, once per event, at most 2 events a day | M9 |
| D32 | Changing a confirmed event | A new time or café sends it back to the café as a new request | M9 |
| D33 | Cancelling an RSVP | Allowed until the event starts | M9 |
| D34 | Community colour | No new accent; the community's mark in a white ring | M9 |
| D35 | Community chat | None in the app; link the community's WhatsApp group | M9 |
| D36 | Community board measure | Verified attendances this season, never member count | M10 |
| D37 | Bingo rows on punch cards | Not in Phase 1; possibly a per-café option later | After launch |
| D38 | Light theme | Planned, not built | After launch |
| D39 | Paid event tickets | Not in Phase 1 | After launch |
| D41 | Shared orders in the app | Not in Phase 1; a payer passing punches to friends could come later | After launch |

## Rejected or superseded

| ID | Decision | Why |
|---|---|---|
| D90 | Name "Kaafi" | Replaced by Caffe. |
| D91 | Kashi tile, sketch, pixel-art and 2.5D road directions | Replaced by the neon isometric map (D6). |
| D92 | "CafeXP" canvas | Not carried forward (D7). |
| D93 | Four tabs (Home, Explore, Wallet, Leaderboard) | Communities tab added (D27). |
