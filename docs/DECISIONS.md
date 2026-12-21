# Decisions

Every product decision, newest changes at the top of each table. **Confirmed** means the project owner chose it. **Default** means it is a working assumption proposed during planning: build on it only after the owner confirms, or when the milestone that needs it arrives and the owner has been asked.

To change a decision, edit its row (status, date, what was decided) and, if it changes a rule, update `CLAUDE.md` and `spec/index.html` in the same commit.

## Confirmed

| ID | Decision | Confirmed |
|---|---|---|
| D99 | Leaderboard, people (board 11.1): under the top three the list scrolls and holds up to 49 people above you and 50 below, opening with your own row in view. Owner, to the design assistant, drawn on the sheet (version `1797729891-ea6c`). That a person in the top three is not repeated in the list is the assistant's addition, a default until the owner confirms it. The Communities view (11.2) is unchanged. | 21 Dec 2026 |
| D98 | Hangouts, the person page, asking for a community in the app, the organiser's way in to their community, the wallet as a ticket icon in the top bar and the Hangouts tab in its place are part of Phase 1. Owner, 20 Dec 2026, to the design assistant: write their rules into `CLAUDE.md` and the build spec and merge the sheet copy. The rules are as drawn on pages 7, 12, 13 and 21 and boards 3.2, 3.12 and 3.13 of the design sheet. The 18 questions open on board 1.4 are built with their suggested answers and stay defaults. No milestone and no server data model is planned for them yet: that is for the PM. | 20 Dec 2026 |
| D97 | XP colour: cyan `#74E4DF` stays for XP, the leaderboard and challenges. Soft blue `#8FB8FF` was tried on the design sheet on 20 Dec 2026 and dropped on 21 Dec 2026; the app never changed. On the map, a café in your challenge that is not in focus has its label in cyan dimmed `#61BDBA` (board 2.1). Owner, to the PM and on the sheet (version `1797729891-ea6c`). | 21 Dec 2026 |
| D96 | Way of working from 18 Dec 2026 (replaces D46 and D69, and the manager set-up in D72). One PM session runs and no other: no manager, no worker sessions, nothing in parallel. The PM gives one small job at a time to a helper inside its own session (Agent tool) with a short brief: only the files, the owner's words, what done looks like and a step budget. The PM takes few steps and does not read code or pictures itself. Each job ends in one pull request and one preview update; the owner judges it on their Android phone, and the PM merges only on the owner's word and green checks (records-only pull requests on green checks alone). Each job's tokens are measured and told to the owner. When the PM's steps pass about 150,000 tokens each, it hands over to a fresh PM. Owner: "pm takes a starting load, PM opens helper sessions and only gives the relevant information to each"; helpers run inside the PM's session because a new session starts at about 87,000 tokens. Why: the parallel build of 17 Dec used about 864 million tokens in two days and the result fell short of the design. | 18 Dec 2026 |
| D95 | Explore map swipe: once a swipe has moved 12px it moves the map exactly one café, however long or fast, on the camera spring: the same move as tapping a café further away. A new swipe while it moves goes one café on from where it is heading. The stretch at the ends stays. Changes D56 for the map, which no longer follows the finger. Owner, 18 Dec 2026, confirmed on the phone (PR #74). | 18 Dec 2026 |
| D1 | The app is called Commotion; it replaces the working name Caffe. Why, and what was checked: `docs/BRAND-NAME.md`. A trademark lawyer still has to clear it before launch. Internal names keep `caffe`: the repo, app ids (D42), Expo and Supabase projects, storage keys, the check-in pass format and the WhatsApp template names. English only; no Urdu version for now. | 16 Dec 2026 |
| D2 | Launch city is Lahore. | Oct 2026 |
| D3 | Phase 1: per-café punch cards, café ranking from reviews, and a user leaderboard of XP from coffees and challenges, kept separate from punches. | Oct 2026 |
| D4 | Cafés are onboarded one by one by the Commotion team. | Oct 2026 |
| D5 | Customers are added by cafés at the counter when offered a punch card. | Oct 2026 |
| D74 | An organiser's own visit to their community's event counts on the community board. Owner, through the design session: "Yes, count it". They still earn no event XP there. | 17 Dec 2026 |
| D72 | The design sheet is the app's default spec for screens, flows, copy and behaviour. Owner: "the design sheet serves as the default app spec". Where it clashes with a rule in `CLAUDE.md`, ask the owner. Until 18 Dec 2026 the design session managed the PM; D96 ended that. | 17 Dec 2026 |
| D71 | The owner accepted the designer's suggestion for all 21 open questions on the sheet, which releases every held board except page 20 (people and cars, later). Owner: "Ill go with your suggestions to get a completed app, then after using it myself ill suggest changes". All of it may change once they have used the app. The answers are in the table below. | 17 Dec 2026 |
| D70 | Build what is approved now, review the rest later. Every screen is judged against the new sheet; no screen built before it counts as done. Working server code, the data layer and code that fits are kept. The owner, asked which screens are safe: "Which screens do you think are safe enough to build right now ill leave the ones that need review for later", and "Ignore whats already built since the design has changed a lot". The held boards are marked "wait" in `design/BOARDS.md`. | 17 Dec 2026 |
| D68 | The map has quiet night streets, low buildings and trees around the cafés (changes D57, where the map showed cafés only). Nothing around a café may be louder than the café. Still no route, no "You are here" dot and no street names. Cars, people and restaurants come later. Owner, with the sheet. | 17 Dec 2026 |
| D67 | An event tonight always shows its community's mark on the map, at full strength, also over cafés that are not in focus. Events later this week show only with the Events filter on, at 50%. Replaces D62. Owner, 16 Dec, and with the sheet. | 17 Dec 2026 |
| D66 | Colour meanings: pink is punch cards and rewards, white `#DDE3E7` is cafés, ratings, ranks and reviews, cyan `#74E4DF` is XP, leaderboard and challenges. Lime is gone. Owner, with the sheet. | 17 Dec 2026 |
| D65 | Café icons: eight small buildings (corner shop, kiosk, cottage, pavement café, garden café, roof terrace, round café, coffee van), each in six paints, replace the glass huts. Every café has a building and colour from the day it is added; its owner can change both later. Status (your card, a challenge) shows on the cup sign, the name label and the ring, never on the building. Owner, with the sheet. | 17 Dec 2026 |
| D64 | The design sheet on the "Caffe map directions" canvas (https://claude.ai/artifact/PpXCR7DbrSm1WXsY5hvLEY, version `1797487909-6dd6`) is the app's design and replaces the "Caffe app design" canvas completely. Owner: "Approve the sheet", then "Approve them" for the 14 screens added the same day, and "completely replace the old design with this". Not covered: the 21 questions on board 1.4 (below), lines tagged "Proposed", and the choice of people and vehicles (page 20). Copies in `design/`. | 17 Dec 2026 |
| D61 | Event places on the Explore map card: "9 of 12" when 3 or fewer places are left, otherwise "11 going" (board C1b shows both). Built in S1 step 8. Owner, with the open defaults. | 15 Dec 2026 |
| D60 | The check-in pass renews its code every 30 s while it shows. If the app comes back from the background, or the phone is unlocked, after the code's window has passed, it shows the expired code (7c) with "Show a new code" instead of a new code. Built in S1 step 6. Owner, with the open defaults. | 15 Dec 2026 |
| D55 | A café shows "Closing soon" (caution colour) from 30 minutes before it closes (board 4b draws a café 25 minutes from closing). Built in S1 step 4. Owner, with the open defaults. | 15 Dec 2026 |
| D36 | The community board ranks by verified attendances this season, never member count. Owner, with the open defaults. | 15 Dec 2026 |
| D35 | No community chat in the app; a community can link its WhatsApp group. Owner, with the open defaults. | 15 Dec 2026 |
| D34 | No new accent colour for communities; a community is shown by its mark in a white ring. Owner, with the open defaults. | 15 Dec 2026 |
| D33 | An RSVP can be cancelled until the event starts. Owner, with the open defaults. | 15 Dec 2026 |
| D32 | Changing the time or café of a confirmed event sends it back to the café as a new request. Owner, with the open defaults. | 15 Dec 2026 |
| D31 | Event attendance XP: +30 per event, once per event, at most 2 events a day. Owner, with the open defaults. | 15 Dec 2026 |
| D30 | Organisers propose events; the host café accepts within 48 hours or the request lapses. Owner, with the open defaults. | 15 Dec 2026 |
| D29 | The Commotion team creates communities after approving an organiser; no self-serve creation. Owner, with the open defaults. | 15 Dec 2026 |
| D28 | Customers can also join from a community's invite link, not only at the counter. Owner, with the open defaults. | 15 Dec 2026 |
| D27 | Communities is a fifth tab: Home, Explore, Communities, Wallet, Leaderboard. Owner, with the open defaults. | 15 Dec 2026 |
| D63 | Build the whole app before changes (extends D51). The PM runs S1 to S4 straight through without the owner's phone check after each step; the owner gets updates as it goes and gives one change list in S5. Every outside service is simulated so the whole app works end to end on the phone: sign-in codes, WhatsApp and SMS, pushes (as in-app banners and the notification list), invite links and deferred deep links, location, and the server for loyalty, reviews, communities, events, XP and challenges, with state kept on the phone and a reset on the preview page. Two-person flows (barista scans customer, organiser and host café) can be played on one phone by switching sides. Simulations live behind the data layer and appear only in dev and staging builds; after S5 each one is swapped for the real service, milestone by milestone, without changing the screens. Owner's words: "The options for this will exist and be simulated as if they are working for me to get my full experience". Open defaults are settled with the owner before the run. | 15 Dec 2026 |
| D57 | (Streets added by D68; huts are now café icons, D65.) Explore is a map that scrolls up (replaces the street of 14 Dec, and the step 3 map with pan, pinch, zoom and clusters). One fixed isometric night view that only scrolls up, away from you: drag down to move up to the next café, drag up to come back; no sideways movement, pinch, zoom, clusters or Show all. One café per row, every hut 96px, nearest at the front. The front café is in focus (dashed ring, filled label); the others sit at 50%. A card at the bottom shows the café in focus with its place in the order, for example "1 of 10". Tapping the café in focus only raises the sheet at peek; swiping up, or swiping the card up, opens the full café page. No headline on the screen. Swiping up at the nearest café shows the hint "Swipe down for cafés further away". The card has no main button (owner, 15 Dec, PR #20). Filters (Open now, My cards, Events) take the cafés that do not match off the map. With location off, the top-ranked café sits at the front. The map shows only cafés: no route, no You dot, no street names; Route on the café sheet opens Google Maps with directions. Drawn on the canvas `1797281360-f973` (PR #19, merged 15 Dec): screens 3a, 3b, 3d to 3f, Events on C1a to C1c and the café sheets 4a to 4f; the rules are in `CLAUDE.md`. Owner, 14 and 15 Dec. | 15 Dec 2026 |
| D56 | Motion: the app should feel smooth and polished, with state of the art animation. Movement follows the finger and can be caught mid-move, things settle with springs at the speed they were flicked, and taps answer at once. Gestures and animation run on the UI thread, so a new test build adds the gesture, animation and haptics packages (with location and the S2 camera, so the owner reinstalls once). A full motion board from Claude Design comes first. Every screen review includes a smoothness check on a mid-range Android phone. Owner, after finding the S1 screens stiff and jittery. Built on the canvas 14 Dec 2026 (PR #18): the sheet now settles on a spring (was 280 ms), the map eases on a spring (was 320 ms), and the route draws with ease out (was linear); tokens in `CLAUDE.md` under Motion. | 14 Dec 2026 |
| D54 | Sidequest is a later feature, not Phase 1: one XP card per customer, with its own design apart from the punch card, holding a list of tasks such as particular coffees or quests. Finishing the list pays XP and assigns a new list. XP only, never punches. Needs its own design before it is planned (listed under "Later" in `MILESTONES.md`). Owner. | 14 Dec 2026 |
| D53 | Punch card slots show a coffee cup: full until that slot is punched, empty once it is. Slots carry no drink names, because one drink is one punch; drink-specific tasks belong to Sidequest (D54). The owner chose the look from two options (canvas `1797211383-b669`, PR #16): full grey cups still to come, empty pink cups once punched, a white ring on the next cup, and a pink "N more for your reward" line under each card. Owner, from the S1 step 1 phone check. | 14 Dec 2026 |
| D52 | Owner previews: each worker step reaches the owner's installed test app as an over-the-air preview update (EAS Update), not a web link, so the owner sees the real app on a real phone. A new build is needed only when native parts change. | 14 Dec 2026 |
| D51 | Screens first: after M3, every remaining screen is built in the real app with invented data and approved by the owner on a phone (S0 to S5 in `MILESTONES.md`) before its server work and before costly integrations (WhatsApp and SMS for real numbers, push, invite links, monitoring). Invented data only in dev and staging builds. Server work already built stays connected. Owner, because screens seen late were costly to redo. | 14 Dec 2026 |
| D50 | Action colour is burgundy `#962D4F` (was orange `#BD4B2D`): the one primary button and the staff mode band, white text at 7.5:1. Burgundy is too dark for a tab icon, so the active tab icon and label are `text` white. Owner, in the canvas (version `1797186156-019f`). | 13 Dec 2026 |
| D49 | The bottom sheet has no 1px line on its top edge; the one shadow alone sets it off the map. Owner, from the M1b phone check (the canvas still draws the line). | 13 Dec 2026 |
| D47 | Counter phone timings: the counter phone locks to the name list after 10 minutes idle or on End shift; a shift lasts at most 12 hours; 5 wrong PINs block that person for 5 minutes. | 13 Dec 2026 |
| D48 | Rewards can be redeemed at any café of the brand that gave them, matching the shared punch card for a chain. Each reward also records the café that issued it. | 13 Dec 2026 |
| D45 | The map and live cafés (with their brands) can be seen before sign-in. Signing in is asked for at the first action that needs an account, such as check in, joining a community or going to an event. | 13 Dec 2026 |
| D44 | Café staff: one shared counter phone per café, signed in once for the café by its owner. Baristas tap their name and a 4-digit PIN to give punches, which unlocks counter jobs only. Roles are `owner` and `barista`. Owners use their own phone (own sign-in, no PIN) for owner actions (events, perks, review replies, numbers), or their own PIN on the counter phone. The Commotion team adds staff and sets PINs in Phase 1. | 13 Dec 2026 |
| D43 | Design rules in CLAUDE.md and the spec follow the design canvas: check-in, leaderboard, list and staff cards have a 1px line border, Home, café, community and event cards have none (accent border for state); pink also marks the check-in pass timer; orange also marks the staff band; the active tab is an orange icon with a white label, not filled; extra type sizes 18, 22 and 24; gutter 16px at 360px wide or narrower. | 12 Dec 2026 |
| D40 | Group orders: the payer is scanned for all the drinks, or each friend with the app is scanned for their own. No shared-order feature in Phase 1. | 10 Dec 2026 |
| D23 | Drinks per scan: up to 20 by default, set per café, so one scan covers a group order. Scans over 10 drinks are flagged for the Commotion team. XP still counts only 3 drinks per café per day (D24). | 10 Dec 2026 |
| D24 | XP per drink: 10 XP per drink, at most 3 drinks and 2 check-ins per café per day count toward XP; +40 XP for a first visit to a new café. | 10 Dec 2026 |
| D22 | "At the café" radius: 150 m. Within it the main action is Check in; elsewhere it is Route. | 10 Dec 2026 |
| D20 | Sign-in codes and counter invite links go by WhatsApp first (WhatsApp Business API), with a Pakistani SMS gateway as fallback. Specific providers chosen in M2. | 10 Dec 2026 |
| D21 | Tech stack: Expo React Native with TypeScript, React Native Skia for the map, Supabase (Postgres and PostGIS), Expo push, Next.js admin, Sentry and PostHog. Messaging channel: see D20. | 9 Dec 2026 |
| D8 | Communities and events are part of Phase 1, not a later phase. Each community has its own page, and a café hosting an event shows the community's mark over its hut. | 8 Dec 2026 |

## Defaults awaiting confirmation

| ID | Decision | Default | Needed by |
|---|---|---|---|
| D73 | Check in at an event outside the café's hours | An event the café accepted may run outside its normal hours, as boards 9.4 and 12.6 draw it. People at the event can check in from 30 minutes before the start to the end, even while the café shows as closed. Still open: whether an organiser may propose such a time. Board 13.5 says no, and the app follows 13.5. Proposed by the design session on 17 Dec 2026, which will ask the owner | S5 |
| D75 | Host café's staff on the community board | Their own visit to an event at their café counts too, as built, and earns no event XP. Not asked yet; the owner decided only about organisers (D74) | S5 |
| D76 | Kind of approval on a proposed event | When an organiser picks "Approval needed" (13.5), they also pick "Women only" or "18 and over", because the event page and the café's request say which. Not drawn on the sheet. Proposed by the design session on 17 Dec 2026 | S5 |
| D42 | Production app id | Not chosen. Dev and staging use `com.caffeapp.dev` and `com.caffeapp.staging` as placeholders. The production id is permanent once uploaded to Google Play, so choose it (ideally from the owned domain, for example `com.getcommotion`, D1) before the first Play upload | M6 |
| D25 | Walk times | Walk times on labels and the card come from a routing service; the map layout itself is now D57 | M7 |
| D26 | Café pricing | Free for the first cohort; no billing in Phase 1 | Pilot |
| D37 | Bingo rows on punch cards | Not in Phase 1; possibly a per-café option later | After launch |
| D38 | Light theme | Planned, not built | After launch |
| D39 | Paid event tickets | Not in Phase 1 | After launch |
| D41 | Shared orders in the app | Not in Phase 1; a payer passing punches to friends could come later | After launch |

## Answers to the design sheet's questions (D71)

The 21 questions on board 1.4, answered by the owner on 17 Dec 2026. Nothing is open. The sheet was redrawn to match the same day, and each answer is now a rule in its board's note.

| Board | Answer | Change to what is drawn |
|---|---|---|
| 4.1 | Two cafés on one street may share building and colour. The team avoids it when adding a café; an owner can pick any pair. | None |
| 4.3 to 4.5 | Busy: 10 or more check-ins in the last hour. Popular: top 3 in the neighbourhood by check-ins this month. Top rated: top 3 in the neighbourhood by score, with 5 or more reviews. New: the first 30 days after the café joins. Popular and top rated show only in neighbourhoods with 10 or more partner cafés. At most two additions on one café, the first two in this order: reward ready, event tonight, closing soon, busy, top rated, popular, new. | None |
| 7.3, 7.4 | No "Cards nearby" alert. | Remove that row |
| 7.5 | Deleting the account deletes the person's reviews too. | None |
| 7.8 | Notifications are kept for 30 days. | None |
| 7.10 | Signing in on a new phone stops the old phone's code. The owner answers help on WhatsApp, 12 to 8 pm every day. The number does not exist yet: dev and staging show a simulated result, and production must not ship without it. | Add the hours and "We reply within a day" |
| 8.13 | A customer can hide one person's reviews and name, for themselves only. | None |
| 10.3 | A card already started keeps its old number of slots. Server rule for M5. | None |
| 11.6 | Opens by itself once after a season ends, then lives in Past seasons. | None |
| 12.9 | Names are hidden until turned on. The app asks once, the first time a person taps Going. Hidden is the default. | New board 12.14, Show your name? |
| 13.2 | About: 400 characters. Up to 6 photos. | None |
| 13.3 | One announcement a day. Messages about a changed or cancelled event do not count. | None |
| 13.8 | Time and café are locked in the last 3 hours before the start. Cancelling still works. | None |
| 14.1 | The four numbers as drawn. Show them to a real café owner before the pilot. | None |
| 14.5 | Reply: 300 characters. | None |
| 14.7 | Promise an answer within 3 days. | Change the number from 2 |
| 14.8 | An owner can change building and colour once every 30 days; the Commotion team any time. | Say when it can be changed next |
| 16.1 | No Staff settings icon. | Remove it |
| 18.3 | Ask a second time after the first full card, then never again. | None |
| 20.1, 20.3 | People style B, Rounded. Start with the rickshaw, the motorbike and the small car. Later work. | None |

## Rejected or superseded

| ID | Decision | Why |
|---|---|---|
| D69 | Several workers at once for the new design build, after the shared parts are merged (changes D46 for this build). Each has its own page group, branch, worktree and pull request; the PM names one owner for shared files and merges in a set order. Owner: "Several workers". | Replaced by D96 on 18 Dec 2026. |
| D46 | Way of working: (for the new design build, see D69) one worker session at a time; the PM steers it step by step and checks each reply; the PM merges after verifying and green CI, with no owner approval needed per merge. Target: a running app in about two weeks from 13 Dec 2026. | Replaced by D96 on 18 Dec 2026. |
| D62 | Community marks show on the Explore map only with the Events filter on, as the canvas draws them (map guide, C1a to C1c): full brightness when the event is today, 50% later this week. `CLAUDE.md` and the spec changed to match (they read as always on). Built in S1 step 8. Owner, with the other open defaults before the whole-app run (D63). | Replaced by D67 on 17 Dec 2026. |
| D7 | "Caffe app design" is the design canvas carried forward. | Replaced by the design sheet (D64). |
| D6 | Visual direction: the owner's neon isometric night map, with each café as a glowing glass hut. Earlier directions (Kashi tiles, sketch, pixel art, 2.5D road) are dropped. | The isometric night map stays; glass huts and neon are replaced by café icons (D65) and quiet streets (D68). |
| D94 | Name "Caffe" | Working name, replaced by Commotion (D1). |
| D90 | Name "Kaafi" | Replaced by Caffe, then Commotion (D1). |
| D91 | Kashi tile, sketch, pixel-art and 2.5D road directions | Replaced by the neon isometric map (D6). |
| D92 | "CafeXP" canvas | Not carried forward (D7). |
| D93 | Four tabs (Home, Explore, Wallet, Leaderboard) | Communities tab added (D27). |
