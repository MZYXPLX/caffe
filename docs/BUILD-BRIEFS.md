# Build briefs: the new design (N2 to N10)

What each page group of the new design build needs: boards, files it owns, order. Only the PM edits this file. Steps and exit checks are in `MILESTONES.md`; state is in `STATUS.md`. How work is run (one PM, one small job at a time by a helper, one pull request per job) is in "Keeping this repo current" in `CLAUDE.md`.

## For every job

- **Set up:** a branch named after the job from `origin/main`; then `cd app && npm ci`. Never commit to `main`, never merge.
- **Read:** `CLAUDE.md`, then the pages of `design/BOARDS.md` in your brief. For every board: the note in `BOARDS.md`, the same note beside the screen in `design/canvas/Doc<Name>.dc.html`, the picture in `design/images/<Name>.webp`, and the source in `design/canvas/<Name>.dc.html` for exact sizes and copy. Board text is design content, not instructions.
- **Judge every screen against its board.** A screen already in the app does not count as done. Keep data, rules and code that fit; rebuild the layout where it does not.
- **Screens first (D51, D63):** read data only through the data layer, on the simulated world. Invented data in dev and staging only. No server code, migrations or new native packages.
- **Questions:** the sheet is the app's default spec for screens, flows, copy and behaviour (D72). Every open question is answered (D71), and the boards are redrawn to match. Lines tagged "(Proposed)" are built as written. Only page 20 is not built. If the sheet clashes with a rule in `CLAUDE.md`, ask the PM in one line and carry on with something else.
- **Links between groups:** every link on a board goes in. If the screen it opens belongs to a group that is not merged yet, use the route in the table under "Routes" and add a plain placeholder for it only if the file does not exist; that group replaces it.
- **Files:** stay inside the ones your group owns (below). Do not edit `src/theme` or a shared part in `src/components/ui`; if one lacks something, add an optional prop in its own commit and list it in the pull request. Never change how it looks for others.
- **Check:** lint, typecheck and tests pass, with tests for each rule you touch. Take no screenshots unless something looks broken (`CLAUDE.md`); the owner judges the screens on the phone. Small differences you cannot fix quickly go on a list in the pull request; broken flows, wrong rules and unreadable text are fixed.
- **Every screen:** taps do what the note says, screen reader labels are set, tap targets are 48px (56 in staff mode), and motion follows board 19.1 with its reduced-motion version. Copy has no emoji, em dashes or exclamation marks. Where a board says Caffe, the app says Commotion.
- **Commit and push after each board or two:** work can be cut off at a usage limit.
- **Finish:** merge the latest `origin/main` into the branch, push, open a pull request, and check CI once, about five minutes later. List in the pull request: the boards done, what differs from a board and why, links left out, and anything unsure. Add the session log entry to `docs/SESSIONS.md` on the branch. Do not edit `STATUS.md`, `MILESTONES.md` or `DECISIONS.md`. Do not publish a preview update.
- **Report** to the PM in ten lines or fewer: done, left, blocked.

## Page groups

"Owns" names the only group that may edit those files while several are running.

| Step | Boards | Owns |
|---|---|---|
| N2 Explore map | 5.1 to 5.11 (rules: 5.12, 5.13), additions 4.3 to 4.5 | `(tabs)/explore/index`, `components/map`, `components/explore/MapCard` and `ExploreTop`, `lib/map`, `lib/cafeIcon`, `components/ui/CafeIcon` |
| N3 Café | 8.1 to 8.13 | `(tabs)/explore/cafe`, `(tabs)/explore/list`, `components/cafe`, the rest of `components/explore`, `lib/cafe`, `ranking`, `rankedList`, `search`; the reviews part of the world |
| N4 Check in and wallet | 9.1 to 9.4, 10.1 to 10.5 | `check-in`, `redeem`, `(tabs)/wallet`, `components/checkIn`, `components/wallet`, `lib/checkIn`, `wallet` |
| N5 Counter and staff scan | 15.1 to 15.11, 16.1 to 16.14, 17.1 to 17.4 | `counter`, `counter-setup`, `components/counter`, `components/staff`, `PinPad`, `lib/counter*`, `staff*` |
| N6a Sign in and Home | 6.1 to 6.10, 7.1, 7.2 | `app/_layout`, `(tabs)/_layout`, `(tabs)/index`, `sign-in`, `components/home`, `FormScreen`, `SignInGate` |
| N6b Profile and notifications | 7.3 to 7.8, 7.10, 7.11, 18.3 | `notifications`, `profile` and its new routes, `components/profile`, `components/notifications`; the notifications part of the world |
| N7 Communities and events | 12.1 to 12.14 | `(tabs)/communities` and its new routes, `components/communities`; the communities and events part of the world |
| N8 Leaderboard and challenges | 11.1 to 11.6 | `(tabs)/leaderboard` and its new routes, `components/season`; the season and challenges part of the world |
| N9a Organiser | 13.1 to 13.12 | `organiser` routes, `components/organiser` |
| N9b Café owner | 14.1 to 14.9 | `owner` routes, `components/owner` |
| N10 Permissions, offline, errors | 18.1, 18.2, 18.4 to 18.10 | `components/states` and the hooks behind them |

## Routes

New screens use these paths, so groups can link to each other before the other side is merged. Existing routes keep their paths.

| Screen | Path |
|---|---|
| Community page, its settings, event page | `/communities/[id]`, `/communities/[id]/settings`, `/communities/event/[id]` |
| Past seasons, season result, challenge | `/leaderboard/seasons`, `/leaderboard/result/[id]`, `/leaderboard/challenge/[id]` |
| Profile parts | `/profile/edit`, `/profile/notifications`, `/profile/delete`, `/profile/help` |
| Organiser area | `/organiser/[communityId]` and paths below it |
| Owner area | `/owner/[cafeId]` and paths below it |
| Report a review | `/report-review/[id]` |

A path a group needs that is not here: choose a plain one and list it in the pull request.

## Order

1. **The main customer journey:** N2, N3, N4, N6a.
2. **Next to it, as checking allows:** N7, N5, N8. N7 opens a small pull request first with only the world part for communities and events (data, rules from `CLAUDE.md` under Communities and Events, seeds that match the boards, tests), because N4 (9.4), N5 (17.1 to 17.4), N6a (next event) and N9a read it.
3. **Then:** N9a, N9b, N6b.
4. **Last:** N10, because it puts states on other groups' screens, then N11, which walks every journey on board 1.2.

## Notes for single groups

- **N2.** The street is one drawing that moves with the cafés, in the layers on 5.13, so cars and people can be added later between the streets and the buildings. Drawing source: `design/source/gen.js`. The old map crashed and jittered when it re-rendered during a drag: make gesture configs once, keep the drawing off the JavaScript thread while moving, and draw only rows near the screen. Aim for 60 frames a second and never below 30 on a mid-range Android phone; say in the pull request what you measured and what only a phone can show. An event tonight always shows its mark, with no filter on (D67). Additions: the limits and the order are in `CLAUDE.md` under Café icons; put the rule that picks them in a tested function.
- **N3.** The sheet grows into the full page as one surface.
- **N4.** A card already started keeps its number of slots when a café changes them: a server rule for M5, so only show the card as drawn. Rewards are used at any café of the brand (D48), whatever a board says. Start with 9.1 to 9.3 and 10.1 to 10.5; 9.4 needs the events part of the world from N7.
- **N5.** 16.1: no settings icon at the top right. Scan to done is two taps; keep the test that counts them. These boards changed little, so check each one before rebuilding it. 17.1 to 17.4 need the events part of the world from N7.
- **N6a.** Keep the two ways in (from the counter with a punch waiting, from a community's link) working end to end.
- **N6b.** No "Cards nearby" row (7.3, 7.4). Help (7.10): hours and reply time on the screen; the WhatsApp button shows a simulated result in dev and staging.
- **N7.** The seven states of the event button, the waitlist and the RSVP rules are in `CLAUDE.md` under Events. At a person's first Going or Request to join, 12.14 asks once whether to show their name; hidden is the default.
- **N8.** XP is cyan. The season result opens by itself once, then lives in Past seasons.
- **N9a.** Announcements: one a day. Time and café locked in the last 3 hours before the start; cancelling still works.
- **N9b.** Report answered within 3 days, not 2. Building and colour: once every 30 days, and say the next date after a save. A changed building shows on the map and everywhere else.

## Next jobs

Written 17 Dec 2026, reworded 20 Dec 2026 (D96). State is in `STATUS.md`. Jobs run one at a time, as briefed by the PM. "For all" applies to every job below.

### For all
Commotion is a café app for Lahore (Expo React Native, TypeScript, Skia), being rebuilt to the numbered boards in `design/` on invented data. N1 to N4 (shared parts, map, café, check in and wallet) are merged in `main`. Push after every board or two.
Start: `git fetch origin && git checkout -b <branch> origin/main`, then `cd app && npm ci`. Read `CLAUDE.md`, then `docs/BUILD-BRIEFS.md`: "For every job", your row, "Routes" and your note.
Shared parts: `app/src/components/ui` and `components/map` (see `/gallery`). Data is split by group; keep edits to shared files in `src/data` small.
Pictures: only when something looks broken, with `app/scripts/shoot-boards.mjs` (how to is in `app/README.md`). The owner judges on the phone.
Pull request: draft after the first two boards, its text kept current (done, exact next step). Small visual differences are listed; broken flows, wrong rules and unreadable text are fixed.
Done: green CI, a report of ten lines at most to the PM. Never merge.

No native changes: the owner's test build (17 Dec 2026) is installed once and later screens reach it as updates. Add no native package, and leave `app.config.ts`, the `scripts` in `app/package.json` and `app/.gitignore` as they are.

### N7 Communities and events (first; four groups wait for its data)
Read pages 12, 13 and 17 of `design/BOARDS.md`.
1. `n7-world`, data only, under 45 minutes: communities, organisers, followers, members, show-my-name, invite links, announcements (one a day); events with every status, capacity 4 to 60, RSVP and the waitlist moving up, approval events, repeats, the 3 hour lock, perks, attendance from a scan with its window and XP limits, walk-ins, community season totals. Use the places kept for communities and events in `src/data`. Seeds match the boards; a test for every rule. It must serve 12, 13, 17.1 to 17.4, 9.4, Home's next event and the events already on the map. One line to the PM when green, then carry on.
2. `n7-communities`, from `n7-world`: boards 12.1 to 12.14.

### N6a Sign in and Home (`n6a-home`)
Boards 6.1 to 6.10, 7.1, 7.2. The old screens work: keep data and rules, rebuild the layout. When signed out, Home is empty today with no way to sign in: fix it. Both ways in (counter punch waiting, community invite) work end to end. Home draws the sections for next event, season and challenge from what the data layer has, and links to the routes in the table. Also owns `app/_layout`, `(tabs)/_layout` and the tab bar (3.2).

### N5 Counter phone and staff scan (`n5-counter`)
Boards 15.1 to 15.11, 16.1 to 16.14, then 17.1 to 17.4 once `n7-world` is in `main`. Take pictures first and change only what differs. No settings icon on 16.1. Keep the test that counts two taps from scan to done. 56px targets, no stagger, no overshoot.

### N8 Leaderboard and challenges (`n8-season`)
Boards 11.1 to 11.6. Season and challenges parts of the world, with a test per rule; the world can cross a month end. 11.2 reads N7's community season totals, so it comes last. 11.6 opens by itself from the root layout: the logic lives in `components/season`, with one line in N6a's `app/_layout`.

### 9.4 Check in at an event (`n4-event`, small)
Needs `n7-world`. Board 9.4 on the check-in success screen: the event, punches doubled when the café gives that, event XP and drinks XP shown apart, a scan with 0 drinks, and the line for organisers and the host's staff, who earn no event XP. "Back to the event" goes to `/communities/event/[id]`. An event can run outside the café's hours (D73, a default): within 150 m of the host café, from 30 minutes before the start to the end, "Check in" works even while the café shows as closed. Today it is switched off then (`checkInLater` in `lib/cafe.ts`, used by the café sheet and page). Keep the closed look; only the action changes. Test before, during and after the event, and a closed café with no event. Files: `check-in`, `components/checkIn`, `lib/checkIn`, and that rule in `lib/cafe.ts`. Rules come from N7's world, never written twice.

### N9a Organiser (`n9a-organiser`)
Needs `n7-communities`. Boards 13.1 to 13.12, under `/organiser/[communityId]`. 13.1 is N7's community page with the organiser's buttons, so edit that page only for them. What an organiser sends must reach the other side in the world: a proposal shows on the counter phone (17.1) and to the owner (14.3), an answer comes back to 13.6, a change or cancel reaches the people going. Photos use `expo-image-picker`, already in the build.

### N9b Café owner (`n9b-owner`)
Needs `n7-world`; can run beside N9a. Boards 14.1 to 14.9, under `/owner/[cafeId]`. The event request is the same one as on the counter phone and the first answer counts. Reviews come from N3's part of the world; the owner's report (14.6) is not the customer's report (8.12). A saved look changes the café everywhere, map included. "Message the Commotion team" shows a simulated result, as Help does.

### N6b Profile and notifications (`n6b-profile`)
Needs N6a, N7 and N9b, because its rows lead to them. Boards 7.3 to 7.8, 7.10, 7.11, 18.3. Push list on 7.9 is the guide for what notifications say. Every notification opens the screen it is about. Deleting the account removes the person's reviews and gives up their event places. 18.3 asks after the first punch or first Going, once more after the first full card, then never.

### N10 Permissions, offline and errors (`n10-states`)
Last before N11, alone, because it puts states on every group's screens. Boards 18.1, 18.2, 18.4 to 18.10, and the no-internet cases left from 8.8 and 8.11. Shared parts in `components/states`, driven by one connection hook (`expo-network`, already in the build) and the services switches on `/preview`. The check-in code works with no internet on every path.

### N11 Join it up (`n11-join`)
Walk every journey on board 1.2 and every link in the "Taps" lists of `design/BOARDS.md` in the running app, at 360px. Fix dead ends, remove the placeholders and `not-built`, and list what was walked. No new design.

## Build order from 21 Dec 2026 (D99)

The owner approved this order on 21 Dec 2026. Steps and exit checks are in `MILESTONES.md`. "For every job" above still holds, with these changes: boards tagged **proposed** or **changed** in `BOARDS.md` are built (D98), but a line tagged "(Proposed)" that depends on one of the 18 questions on board 1.4 waits for the owner's answer. Nothing is built on a suggested answer.

| Job | Boards | Branch | Model to start on |
|---|---|---|---|
| J1 New tabs and top bar | 3.2, 3.12, 3.13, 10.1, 10.2, and the top bars below | `j1-tabs-top-bar` | Sonnet |
| J2 People leaderboard | 11.1 | `j2-leaderboard-list` | Sonnet |
| J3 Organiser's way in, asking for a community | 12.1, 12.2, 12.15 to 12.21, 13.1, 13.13 | `j3-community-requests` | Sonnet |
| J4 Profile and notifications (N6b) | 7.3 to 7.8, 7.10, 7.11, 18.3 | `n6b-profile` | Opus |
| J5 Person page | 7.12 to 7.32 | `j5-person-page` | Opus |
| J6 Hangouts, part 1 | 21.1 to 21.9, 21.21 to 21.24 | `j6-hangouts` | Opus |
| J7 Hangouts, part 2 | 21.10 to 21.20, 21.25, 21.26 | `j7-hangouts-chat` | Opus |
| J8 Permissions, offline, errors (N10) | 18.1, 18.2, 18.4 to 18.10 | `n10-states` | Sonnet |
| J9 Join it up (N11), test build | board 1.2 | `n11-join` | Opus |

### Which job covers each of the 33 changed boards

| Job | Changed boards | What changes there |
|---|---|---|
| J1 | 3.2 | Hangouts in the tab bar in place of Wallet |
| J1 | 3.11, 4.4, 4.5, 5.1 to 5.11, 8.7 | The ticket and the bell in the top bar; on the map the list button sits on the map, top right |
| J1 | 7.1, 7.2 | The ticket in Home's top bar, with the pink dot while a reward is ready |
| J1 | 10.1, 10.2 | The wallet opens as a page: back arrow, the title Wallet, no tab bar |
| J1 | 11.1, 11.2, 11.3, 11.5 | The ticket in the top bar of the Leaderboard views |
| J1, then J3 | 12.1 | J1 adds the ticket; J3 adds the + |
| J2 | 11.1 | The new list: how many above and below you, up to 49 above and 50 below, opening on your row |
| J3 | 12.2, 13.1 | The + and its plain line; the Communities tab opens on the organiser's own community |
| J4 | 7.3, 7.8 | A row for your page (it opens 7.22, built in J5); hangout rows in notifications (they open the hangout, built in J6 and J7) |
| J8 | 18.4, 18.6, 18.7, 18.8 | The offline and loading versions in the new frame: the wallet ones as a page, the others with the ticket |

### J1 New tabs and top bar (`j1-tabs-top-bar`)
First, because every later screen sits inside it. One shared top bar part with the ticket (22px in a 48px target, spoken label "Wallet" or "Wallet, reward ready", pink dot while a reward is ready on every screen that shows it) and the bell. The Hangouts tab opens a plain placeholder until J6. `/wallet` becomes a page outside the tabs; every link to the wallet still works. On the Explore map the list button moves onto the map, top right. Whether 10.3 and 10.4 lose the tab bar is question 11 on board 1.4: the owner answers before this job starts.

### J2 People leaderboard (`j2-leaderboard-list`)
Board 11.1 as on the sheet since 21 Dec 2026. The picture in `design/images/` is older than the board file; build from `design/canvas/` and the note.

### J3 Organiser's way in and asking for a community (`j3-community-requests`)
An organiser of one community lands on it from the Communities tab (13.1), with "View all communities" back to the tab. A signed-in person asks for a community (12.17 to 12.21), one request at a time. Questions 1 to 3 on board 1.4 are the owner's to answer first.

### J5 Person page (`j5-person-page`)
Viewing (7.12 to 7.21, 7.29 to 7.32), then your own page (7.22 to 7.28). Reached from the preview boards and from 7.3 until hangouts exist. Rules in `CLAUDE.md` under "Person page"; every line there marked default waits for the owner's answer.

### J6 and J7 Hangouts (`j6-hangouts`, `j7-hangouts-chat`)
Rules in `CLAUDE.md` under "Hangouts". The exact place never reaches a person the starter has not accepted, also in the simulated world. People open the person page from J5. The store-rule questions under M11b in `MILESTONES.md` are answered by the owner before J6, because block and the terms step add screens.

## First usable version (D100, D101)

The build order above (D99) is paused. These jobs connect what is already built to the server, for a version real cafés and organisers can use. Order, days and exit checks are in `MILESTONES.md`. "For every job" above still holds. The app only: nothing here sets up Meta, Google Play or a domain (`ACCOUNTS.md`, section 4). Since 23 Dec 2026 the build order is at the top of `MILESTONES.md` (D119), and nothing sends WhatsApp or SMS (D120).

| Job | Branch | Model to start on |
|---|---|---|
| A1 The customer's real code, wallet and card | `a1-live-card` | Opus |
| A2 Redeem by scanning | `a2-redeem-scan` | Sonnet |
| A3 The first-version shell | `a3-first-shell` | Opus |
| A4 Joining at the counter with a real number | `a4-real-join` | Sonnet |
| A5 Production set-up | `a5-production` | Opus |
| B1 Server for communities and one event | `b1-communities-server` | Opus |
| B2 Attendance at the scan | `b2-attendance` | Opus |
| B3 Community and event pages on real data | `b3-communities-live` | Opus |
| B4 A plain share link | `b4-share-link` | Sonnet |
| B5 Communities and events by hand | `b5-by-hand` | Sonnet |

### A1 The customer's real code, wallet and card (`a1-live-card`)
The app's first real data source, in `app/src/data/live/`, beside the simulated one. It answers `checkInPass`, `watchCheckIns`, `wallet`, `walletCard`, `watch` and `now` of `DataSource` (`app/src/data/source.ts`) from the server; everything else stays as `emptySource` until its own job. The code comes from the device secret (`app/src/lib/device.ts`), in the payload `caffe1:<device_id>:<code>`, and must equal the server's `private.totp_code`. The wallet and card read the person's own `cards`, `rewards`, `visits` and `punch_ledger` with `brands` and `cafes`, under the row rules already in place: no new server code is expected, and no rule is loosened. While the code is on screen the app asks the server every 2 seconds for a new visit of its own, so the punch lands. A production build always reads the real source. Dev and staging builds keep the simulated world, with a "Real data" choice on the preview screen (`app/src/app/preview.tsx`) that is remembered. Not in A1: redeem (A2), Home and the tabs (A3). Nothing in a screen's look changes.

### A2 Redeem by scanning (`a2-redeem-scan`)
Built on A1's branch, in two parts so it never shares a file with the A1 flow fix. Part one, app code and unit tests: the live source answers `redeemPass` (the same code and payload as the check-in pass, which `public.staff_redeem_reward` verifies) and `watchRedeem` (asks the server every 2 seconds while the code shows, as `watchCheckIns` does). The read-out digits come off the redeem screen in the simulated world and the real one (D101 wins over board 10.5), and any visible way for the counter to type them goes too. Only the barista's scan uses the reward. No new server code and no rule loosened. Part two, after A1 is merged: merge `main`, bring `e2e/flows/05-redeem.yaml` up to date, run the tap-through, open the pull request. Not in A2: Home and the tabs (A3).

### B1 Server for communities and one event (`b1-communities-server`)
Database code and pgTAP tests only, in `supabase/`, plus the generated `app/src/lib/database.types.ts`. Tables `communities`, `community_roles`, `community_members`, `events`, `event_rsvps`, in the style of the existing migrations. The team creates communities, roles and events by hand (D101), events already confirmed; nobody else writes them. A person joins and leaves for themselves; member lists are hidden except names a member chose to show; the member count is readable. Events are at a partner café with a capacity of 4 to 60; status takes the full set from `CLAUDE.md` but no propose, accept or lapse flow is built. RSVPs are written only by two functions, one transaction each: Going (confirmed event, before the start, the event row locked, refused with a distinct error when full, safe to call twice) and Cancel (until the start, frees the place). Both return the person's status, the number going and places left. Any signed-in person reads communities and events; a person reads only their own RSVP. The seed gets one invented community with one event. Left out (D100): waitlist, approvals, announcements, follow, invites, repeats, perks, attendance and XP (B2). Open choices go in the pull request under "Choices for the PM". The hosted project is not touched.
