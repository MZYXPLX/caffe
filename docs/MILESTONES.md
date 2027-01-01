# Milestones

Sixteen milestones (M0 to M15) plus the screens-first milestones (S0, the new design build N0 to N11, and S5), about 25 weeks for one developer. A milestone is done only when its exit check passes. When it does, tick the box and add the date, for example `- [x] **M0 ...** (done 12 Jan 2027)`.

Weeks count from the start of M0. Overlapping milestones (for example the pilot and the map) run in parallel.

**Screens first (D51, 14 Dec 2026).** After M3 the plan builds every remaining screen before its server work, so the owner gets the look and flow right before costly integrations. S0 to S5 build the screens in the real app with invented data; M5 and M7 to M11 then connect the approved screens to the server. Weeks from S0 on are estimates, to be checked again after S5.

- [x] **M0 Setup and decisions** (done 12 Dec 2026) (week 1): accounts (Apple, Google Play, Supabase, SMS provider), repo, Expo app, environments, CI. Settle the decisions due at M0 to M2.
  *Exit: the app builds on CI and installs on a test phone.*
- [x] **M1 Design system in code** (done 12 Dec 2026) (week 2): tokens, fonts, icons, and core components (button, chip, card, sheet, tab bar, mini punch row, hut, community mark, QR, inputs, stepper).
  *Exit: a gallery screen matches the tokens.*
- [x] **M2 Accounts and cafés** (done 14 Dec 2026) (week 3): phone OTP, profile, device secret, brands, cafés, staff roles, admin to add cafés and staff.
  *Exit: a barista and a customer sign in on two phones.*
- [x] **M3 Loyalty backend** (done 13 Dec 2026) (weeks 4 to 5): visits, ledgers, cards, rewards, XP, and the scan, visit, redeem, undo and add-customer endpoints, all transactional and idempotent.
  *Exit: tests cover every punch, reward and undo rule; repeat scans never double count.*
- [ ] **M4 Staff mode** (weeks 5 to 6): scanner, scan result with stepper, redeem, add customer, undo with confirmation. Built and merged with S2, 15 Dec 2026 ([PR #22](https://github.com/MZYXPLX/caffe/pull/22)), connected to the server; its exit check is part of S5 (D63).
  *Exit: scan to done takes two taps on a mid-range Android phone.*
### The launch pieces, from 29 Dec 2026 (D151): the plan now

Two or three beside each other since 30 Dec. What each holds and when it is done: `LAUNCH-FLOWS.md`, "The pieces".

- [ ] 1 What is broken: the video, counter mode, the cut-off button, the first real notification
- [x] 2 Cafés with or without a punch card (30 Dec 2026)
- [x] 3a Check in and friends at a café (30 Dec 2026; the check with two real phones is on the owner's final list)
- [x] 3b Home, Your page, Settings (30 Dec 2026)
- [x] 4 Hangouts (31 Dec 2026; the check with two real phones is on the owner's final list)
- [x] 5a Posting events at any café (31 Dec 2026)
- [x] 5b Tickets and the door (1 Jan 2027)
- [x] 6 Punch card screens, notifications, staff (31 Dec 2026; the scan with two real phones is on the owner's final list)
- [ ] 7 Everything together, then the owner's one audit

### Build order from 23 Dec 2026 (D119)

The owner's order. It replaces what was still open in J5 to J9, A4 to A6, B4, B6 and M11b below; all WhatsApp and SMS work is dropped (D120). Jobs that do not depend on each other run side by side (D134). One job, one pull request; it merges on green checks and a passing tap-through. New screens that are not on the design sheet are shown to the owner in a preview.

A day is one working day of a helper, with tests and a preview. The days are the PM's estimate of 23 Dec 2026, to be measured again after job 3. They assume the owner's accounts are ready on time (`ACCOUNTS.md`, section 4).

- [x] **Job 1 Records and what was left** (0.5): this direction in the records; a strip behind the phone's clock; the two large-text faults (5.9, 11.2). [PR #207](https://github.com/MZYXPLX/caffe/pull/207) merged 23 Dec 2026. Preview sent 23 Dec 2026.
  *Exit: the owner has the preview, with a short list of what to try.*
- [x] **Job 2 Speed** (0.5) (D122). Merged 23 and 24 Dec 2026, preview sent; not yet judged on the phone.
  *Exit: a screen opened before fills at once from its saved copy and refreshes quietly; a first open shows a grey outline.*
- [ ] **Job 3 Sign-in** (2) (D120, D121): Google and Apple in the app, the admin and the deletion page; linking owners and organisers; the counter phone code; adding by number off; the hidden test login; erase after 30 days; the new app id in the same build.
  *Exit: a new person signs in with Google and with Apple on both platforms, an owner is linked and sets up a counter phone, and an account deleted 30 days ago is gone. No phone number is asked for anywhere.*
- [ ] **Job 4 iPhone** (1.5) (D133): the iPhone build, its fixes, the flows on a Mac in CI if that works. Needs the Apple account.
  *Exit: the owner uses the app on their iPhone and gets preview updates there.*
- [ ] **Job 5 Notifications** (1) (D123).
  *Exit: a punch, an event change and a request reach a locked Android phone and a locked iPhone; the switches and the question are back.*
- [ ] **Job 6 Verification** (1.5) (D124).
  *Exit: a person records the video on both platforms, the owner approves it from a notification, the video is gone afterwards, and the four counts are kept.*
- [ ] **Job 7 Events: who sees what, women-only, walk-ins** (1) (D125, D126).
  *Exit: someone not verified cannot get an event's location from the app or the server; a walk-in reaches the organiser as a push.*
- [ ] **Job 8 Paid events** (1.5) (D127).
  *Exit: a place is held, paid, proved and confirmed; an unpaid one goes back in time; a cancelled event lists who to refund.*
- [ ] **Job 9 Printed QR code and the page that opens the right store** (0.5) (D131). Needs the domain.
  *Exit: one printed code opens the right place on an iPhone and on an Android phone.*

  **The pilot can start here (10 days in all):** iPhone through TestFlight, Android through the tester list (D133).
- [ ] **Job 10 Friends and shared punches** (1.5) (D128).
  *Exit: two phones become friends, a punch is shared, and a barista's undo takes it back.*
- [ ] **Job 11 Chat** (2) (D129). On `main` since 24 Dec 2026 (PR #252); two real phones have not tried it.
  *Exit: two friends chat with text and photos on both platforms; block, report and removing a friend close it as they should.*
- [ ] **Job 12 Hangouts** (2) (D130): the server and screens of J6 and J7. The person page is built (PR #205, #206); all of it is on `main` since 24 Dec 2026 (PR #252, #257).
  *Exit: two verified test people arrange a hangout end to end (request, accept, the place shown only after acceptance, chat), and a report and a block work.*
- **Job 13 One-time cards:** dropped on 26 Dec 2026 (D145).
  *Exit: a card switched on by a barista gives its punches once, that day only.*
- [ ] **Job 14 Before launch** (2): a last security review, speed on a cheap phone, production, the store listings. The last thing before the store pictures: every point in `FINAL-POLISH.md` checked and ticked (the owner, 26 Dec 2026).
  *Exit: M13 and M14 below.*

Beside the jobs: Google's 14-day closed test starts as soon as the Play account is verified and sign-in works; it needs the production set-up of A5 first. All fourteen come to 18.5 days.

### Screens first (D51)

Rules for S0 to S5:
- Screens get their data through the app's data layer. In S milestones it returns invented data kept on the phone; connecting later swaps the source, not the screen.
- Invented data appears only in dev and staging builds, never in production. Use the invented cafés, people and communities from the design sheet; no ratings for real businesses.
- Taps and flows work end to end, including the empty, error and edge states the canvas draws.
- Server work already built stays connected: sign-in with test numbers, the counter phone, and the staff scan, record, redeem, undo and add customer functions.
- After each step the PM publishes a preview update (D52) and the owner checks it on the phone before the next step.
- No costly integrations until S5 passes: WhatsApp and SMS for real numbers, push notifications, invite links, monitoring.

- [x] **S0 Phone previews** (done 14 Dec 2026) (week 6): over-the-air preview updates to the installed test app (D52), one fresh preview build, and a short how-to for workers. The first update is the sign-in code countdown (owner request, 14 Dec 2026).
  *Exit: a change published from a worker branch reaches the owner's phone without a reinstall.*
S1 and S2 (and M4) were built and merged on 15 Dec 2026 in the old design; S3 and S4 were never started. The redesign of 17 Dec 2026 (D64) replaces all four with the new design build below. No screen from S1 or S2 counts as done until it matches its new board.

#### New design build (D64, D70, D96)

Board numbers are in `design/BOARDS.md`. N1 is finished and merged first; from 18 Dec 2026 the rest go one job at a time (D96). Every step is checked against its boards and notes, at 360px wide and at the largest text.

- [x] **N0 Records** (done 17 Dec 2026): the approved design in the repo (decisions, rules, spec, boards), the old canvas in `archive/`.
  *Exit: nothing a worker reads still describes the old look.*
- [ ] **N1 Shared parts and café icons**: new colour tokens; boards 3.1 to 3.11; the eight café icons in six paints (4.1, 4.2).
  *Exit: the gallery matches the boards, and no lime or hut is left in the app.*
- [ ] **N2 Explore map**: 5.1 to 5.11 and the additions 4.3 to 4.5, by the rules on 5.12 and 5.13.
  *Exit: matches the boards; scrolls smoothly on the owner's phone.*
- [ ] **N3 Café**: 8.1 to 8.13 (sheet, page, list, search, reviews).
- [ ] **N4 Check in and wallet**: 9.1 to 9.4, 10.1 to 10.5.
- [ ] **N5 Counter phone, staff scan, staff events**: 15.1 to 15.11, 16.1 to 16.14, 17.1 to 17.4.
- [ ] **N6 Sign in, Home, notifications**: 6.1 to 6.10, 7.1 to 7.8, 7.10, 7.11, 18.3.
- [ ] **N7 Communities and events**: 12.1 to 12.14.
- [ ] **N8 Leaderboard and challenges**: 11.1 to 11.6.
- [ ] **N9 Organiser and owner**: 13.1 to 13.12, 14.1 to 14.9.
- [ ] **N10 Permissions, offline, errors**: 18.1, 18.2, 18.4 to 18.10.
  *Exit for N3 to N10: every screen matches its board and works end to end on the simulated world.*
- [ ] **N11 Join it up**: every tab and journey on board 1.2 works with no dead ends, and a new test build is ready for the owner's phone. (The held boards this step used to cover are now in their groups, D71.)
  *Exit: the owner can walk every journey on their phone.*

#### Build order from 21 Dec 2026 (D99), paused the same day (D100)

**Replaced on 23 Dec 2026 by the build order at the top (D119).** Kept for what each J number covers.

The owner's changes of 19 and 20 Dec 2026 (D98) add 57 boards and change 33. The owner approved this order on 21 Dec 2026. It replaces the order of N6b, N10 and N11 above. One job at a time, each ending in one pull request and one preview update, judged by the owner on the phone. Which job covers each changed board is in `BUILD-BRIEFS.md`.

- [ ] **J1 New tabs and top bar**: 3.2, 3.12, 3.13; the wallet as a page (10.1, 10.2); the list button on the map; the top bars of Home, Explore, Communities and the Leaderboard views. Needs the owner's answer to question 11 on board 1.4.
- [x] **J2 People leaderboard**: 11.1 as on the sheet since 21 Dec 2026 (how many people are above and below you, then a scrolling list).
- [x] **J3 Organiser's way in and asking for a community**: 12.1, 12.2, 12.15 to 12.21, 13.1, 13.13. Merged 23 Dec 2026 ([PR #198](https://github.com/MZYXPLX/caffe/pull/198)); not yet seen on a phone.
- [x] **J4 Profile and notifications (N6b)**: 7.3 to 7.8, 7.10, 7.11, 18.3.
- [x] **J5 Person page**: 7.12 to 7.32. Merged 23 Dec 2026 ([PR #207](https://github.com/MZYXPLX/caffe/pull/207)), switched off in the first version; Accept and Decline on 7.15 have no server part until J7. Not yet seen on a phone.
- [ ] **J6 Hangouts, part 1**: 21.1 to 21.9 and 21.21 to 21.24 (the tab, starting one, the page, asking to join). Now job 12.
- [ ] **J7 Hangouts, part 2**: 21.10 to 21.20, 21.25 and 21.26 (yours, requests, chat, change, cancel, leave, report). Now jobs 11 and 12.
- [x] **J8 Permissions, offline, errors (N10)**: 18.1, 18.2, 18.4 to 18.10.
- [ ] **J9 Join it up (N11)** and a new test build. The build now comes with job 3.
  *Exit for J1 to J9: every screen matches its board, works end to end on the simulated world, and the owner has judged it on the phone.*

- [ ] **S5 Flow review** (week 8): the owner walks every flow end to end as a customer, barista, owner and organiser; the fix list is cleared; the design sheet is updated wherever the app changed the design.
  *Exit: the owner signs off the look and flow of every screen.*

### First usable version (D100, D101)

On 21 Dec 2026 the owner paused J1 to J9 above. The first goal is a version real cafés and organisers can use. The owner's answers are in D101.

The estimate is the PM's, of 21 Dec 2026, in working days of helper jobs at the pace so far: M0 to M3 and the screens were planned at about 7 weeks and took about 9 days. A day here assumes the owner's phone check comes back the same day. That pace comes mostly from screens on invented data; these jobs touch the server and need two phones to check, so the PM measures again after A1.

It covers the app only. The accounts and the domain are with the owner; what the app needs from them, and by when, is in `ACCOUNTS.md`, section 4. Briefs are in `BUILD-BRIEFS.md`.

**Part A, cafés (about 5 working days):**
- [x] A1 The customer's real code, wallet and card (`a1-live-card`, Opus, 1 day). The app's first real data source: the code from the device secret, the wallet and one card read from the server, the punch landing after a scan. Briefed 21 Dec 2026. Merged 22 Dec 2026 ([PR #93](https://github.com/MZYXPLX/caffe/pull/93)).
- [x] A2 Redeem by scanning (`a2-redeem-scan`, Sonnet, 0.5 day). The redeem screen shows the customer's code, with no typed digits (D101); the reward goes when the barista redeems it. Merged 22 Dec 2026 ([PR #113](https://github.com/MZYXPLX/caffe/pull/113)).
- [x] A3 The first-version shell (`a3-first-shell`, Opus, 1 day). Home on real data, the Home tab only, the wallet as the ticket icon in the top bar, and nothing unfinished within reach. Merged 22 Dec 2026 ([PR #132](https://github.com/MZYXPLX/caffe/pull/132)).
- [ ] A4 Joining at the counter with a real number (`a4-real-join`, Sonnet, 0.5 day). Dropped 23 Dec 2026 (D120): jobs 3 and 9 replace it.
- [ ] A5 Production set-up (`a5-production`, Opus, 1 day). The production database, the production app id (D42) and a new build for the Play closed test. Needs the Play app and the owner's word for production. The app id is `app.thecommotion` (D132); needed for Google's closed test, as soon as sign-in works (D133).
- [ ] A6 A dry run at a real counter, and its fixes (1 day). Before the pilot, after job 9.
  *Exit: a customer at a real counter installs from the printed code, signs in, collects punches and redeems a reward, on the production set-up.*

**Part B, organisers (about 4.5 working days, after Part A):**
- [x] B1 Server for communities, members, one event, Going and Cancel with a capacity (`b1-communities-server`, Opus, 1 day). Merged 22 Dec 2026 ([PR #100](https://github.com/MZYXPLX/caffe/pull/100)); built in about an hour, about 136,000 tokens. Not yet pushed to `caffe-dev`.
- [x] B2 Attendance at the scan (`b2-attendance`, Opus, 1 day). The staff scan takes tonight's event and 0 drinks, and writes attendance in the same transaction as the visit. Server half merged 22 Dec 2026 ([PR #104](https://github.com/MZYXPLX/caffe/pull/104)), about 138,000 tokens; the counter screen merged the same day (#126). Not yet seen on a phone.
- [x] B3 The community page, the event page, Going and Cancel on real data; the Communities tab comes back (`b3-communities-live`, Opus, 1 day). Merged 22 Dec 2026 ([PR #136](https://github.com/MZYXPLX/caffe/pull/136)).
- [ ] B4 A plain share link (`b4-share-link`, Sonnet, 0.5 day). It opens the community in the app, or a small web page for people without the app. No deferred deep link. Needs the domain; done with job 9.
- [x] B5 Communities and events created by hand by the team (`b5-by-hand`, Sonnet, 0.5 day). Merged 23 Dec 2026 in [PR #192](https://github.com/MZYXPLX/caffe/pull/192) (from #181); not yet seen on a phone.
- [ ] B6 A dry run with one real event, and its fixes (0.5 day). After job 7.
  *Exit: a person opens a share link, joins, taps Going, and is scanned at the café as attending.*

**Left out of the first version:** hangouts and their chat, and the person page. Explore, café pages, reviews and ranking, the leaderboard, challenges, Manage café and the organiser tools (with the waitlist, approvals and announcements) are in it since 23 Dec 2026 (D110). Since the same day hangouts, chat and the person page are planned too (D119), and the SMS fallback is dropped (D120).

**Part D, the wider first version (D110; about 4.5 working days of helper jobs, the PM's estimate of 23 Dec 2026):** the screens and most of the server exist from Part C. Before the first real customer, beside A4 to A6.
- [x] D1 The tabs and screens on, and every one checked with 3 to 5 cafés, no ranks and few people; Manage café and the organiser tools open for the people who have the role (`d1-first-version-tabs`, Opus, 1.5 days). Merged 23 Dec 2026 in [PR #192](https://github.com/MZYXPLX/caffe/pull/192) (from #177); not yet seen on a phone.
- [x] D2 The daily job that closes ended seasons (`d2-daily-job`, 0.5 day). `public.close_ended_seasons()` exists; nothing calls it yet. Merged 23 Dec 2026 in [PR #192](https://github.com/MZYXPLX/caffe/pull/192) (from #178); not yet seen on a phone.
- [x] D3 Admin page for review reports, remove and dismiss (`d3-admin-pages`, 0.5 day). `public.team_close_report` exists. Merged 23 Dec 2026 in [PR #192](https://github.com/MZYXPLX/caffe/pull/192) (from #176); not yet seen on a phone.
- [x] D4 Admin page to create challenges (same branch as D3, 0.5 day). `public.create_challenge` and `set_challenge_active` exist. Merged 23 Dec 2026 in [PR #192](https://github.com/MZYXPLX/caffe/pull/192) (from #176); not yet seen on a phone.
- [x] D5 The terms step before a first review, kept on the server (`d5-review-terms`, 0.5 day). It needs the real terms page (`ACCOUNTS.md`, section 4, item 7) before real customers. Merged 23 Dec 2026 in [PR #192](https://github.com/MZYXPLX/caffe/pull/192) (from #178); not yet seen on a phone.
- [x] D6 Scheduled jobs beside the daily one: reminders, lapsing event requests with a notice to the organisers, clearing notifications after 30 days (`d6-scheduled-jobs`, 0.5 day). Merged 23 Dec 2026 in [PR #192](https://github.com/MZYXPLX/caffe/pull/192) (from #182); not yet seen on a phone.
- [x] D7 Notifications and Delete account open in the first version; push switches and the permission question hidden until pushes work (D111; in the joined branch, 0.5 day). Merged 23 Dec 2026 in [PR #192](https://github.com/MZYXPLX/caffe/pull/192) (from #183); not yet seen on a phone.
  *Exit: with 3 to 5 cafés and few people, a customer opens every tab, reviews a café after accepting the terms, and the team answers a report and creates a challenge without touching the database.*

**Part C, the full app on the server (D105; about 12 working days of helper jobs, the PM's rough estimate of 22 Dec 2026, to be measured again after C2):** the owner wants the test build to read every screen from the server, with sample data in the test database, "as close to a real app as possible". It runs beside Parts A and B from 22 Dec 2026. Test database and test builds only; production keeps the first-version shape until each part is ready for real customers.
- [x] C1 Sample data in the test database (`c1-sample-data`, Sonnet then Opus, 1 day). Real Lahore cafés and communities by name and place from public sources (OpenStreetMap for cafés), with invented people, visits, reviews and a season of XP. The list is kept outside this public repository; the loader is in it. Each later job adds its own sample rows. Done 22 Dec 2026: the loader merged ([PR #107](https://github.com/MZYXPLX/caffe/pull/107)) and the sample world loaded on `caffe-dev` (43 cafés, 8 communities, 187 people, 1,129 visits).
- [x] C1b The "Sample data" mark (`c1b-sample-mark`, Opus, 0.5 day). A job of its own on the owner's word of 22 Dec 2026: in a test build reading a database marked as a test database, every screen carries a visible "Sample data" mark. It is finished before the first preview update that shows real names. Merged 22 Dec 2026 ([PR #129](https://github.com/MZYXPLX/caffe/pull/129)).
- [x] C2 Explore map, list, search and the café page from the server (`c2-explore-live`, Opus, 1 day). The `cafes` table gets its building and colour. Merged 22 Dec 2026 (server #108, app #144, sample looks #142); not yet seen on a phone.
- [x] C3 Reviews and ranking, server and screens (`c3-reviews-ranking`, Opus, 2 days). Merged 22 Dec 2026 (server #114, app #148, sample reviews #154); not yet seen on a phone.
- [x] C4 Leaderboard and seasons (`c4-leaderboard-live`, Opus, 1 day). People board, past seasons and the season result merged 22 Dec 2026 (server #115, app #156); the community board followed on 23 Dec. Merged 23 Dec 2026 in [PR #192](https://github.com/MZYXPLX/caffe/pull/192) (from #172); not yet seen on a phone.
- [x] C5 Challenges, server and screens (`c5-challenges`, Opus, 1.5 days). Merged 22 Dec 2026 (server #120, app #147); not yet seen on a phone.
- [x] C6 The rest of communities: the organiser area, announcements, the waitlist, approvals and the community board (`c6-communities-rest`, Opus, 2.5 days, after Part B). Merged 23 Dec 2026 in [PR #192](https://github.com/MZYXPLX/caffe/pull/192) (from #172); not yet seen on a phone.
- [x] C7 The café owner area from the server (`c7-owner-live`, Opus, 1 day). Merged 23 Dec 2026 (server #163, app #168); not yet seen on a phone.
- [x] C8 Profile and notifications, screens and server (`c8-profile-notifications`, Opus, 2 days). Merged 23 Dec 2026 in [PR #192](https://github.com/MZYXPLX/caffe/pull/192) (from #174 and #179); not yet seen on a phone.
  *Exit: on the test build with real data chosen, every tab is back and every screen the app has reads from the server, with nothing from the simulated world.*

Not in Part C: hangouts and the person page (no screens and no server yet, M11b).

### The owner's jobs, from 21 Dec 2026 (D99)

These run beside the build and start now, because each takes weeks and the pilot (M6) cannot start without them.

- [ ] Pick the pilot area.
- [ ] Sign 3 to 5 pilot cafés.
- [ ] Confirm 2 communities for the pilot (M9's exit needs two real communities running events).
- [ ] Google Play Console account (`docs/ACCOUNTS.md`). Started 23 Dec 2026.
- [ ] Apple Developer account (`docs/ACCOUNTS.md`). Started 23 Dec 2026.
- [ ] The domain thecommotion.app. Being bought 23 Dec 2026.
- [ ] About 20 Android testers for the pilot and Google's 14-day test.
- [ ] A lawyer on the name, the verification videos and payments between users, before the pilot.
- Meta business verification: no longer needed (D120).
- [ ] Trademark check of "Commotion" by a lawyer (`docs/BRAND-NAME.md`).
- [ ] Answer the 18 questions on board 1.4: questions 1 to 3 answered 23 Dec 2026 (D115); the others are settled as defaults (D117).
- [ ] The store category for hangouts; the other store-rule questions are settled (D117, D119).
- Later: a WhatsApp number for help (before production).

### Connect and launch

- [ ] **M5 Customer loyalty** (week 9): connect the pass, success, expired code, Wallet, card detail and reward screens to the loyalty server; pushes for punches and rewards (job 5).
  *Exit: a customer redeems a reward end to end.*
- [ ] **M6 Pilot release** (weeks 10 to 13): test tracks, 3 to 5 pilot cafés, analytics, weekly fixes.
  *Exit: pilot cafés scan most orders for two straight weeks.*
  When the pilot starts, create `docs/PILOT.md` and update it weekly: scans per day, median scan time and repeat visits per café, plus café feedback and the fixes it led to. Use café names only; no customer data or staff contact details.
- [ ] **M7 Explore map** (weeks 9 to 10): connect the map, café sheet, café page, list and search to real cafés, location and walk times (D25); performance.
  *Exit: the map runs at 60 fps with 40 huts on a mid-range phone.*
- [ ] **M8 Reviews and ranking** (weeks 10 to 11): server for writing and editing reviews, replies, reports and the ranking job; connect the review screens.
  *Exit: ranks match a test data set.*
- [ ] **M9 Communities and events** (weeks 12 to 14): server work and connecting the community and event screens: communities, organiser roles, follow and join, invite links with deferred deep links, events with capacity, waitlist, approval RSVPs and recurrence, café accept and perks in staff mode, event check-in on the scan, attendance XP, map marks and Events filter, Communities tab, community and event pages, announcements and pushes.
  *Exit: two real communities run events at pilot cafés with every attendance scanned, and a new member joins from an invite link end to end.*
- [ ] **M10 Leaderboard and challenges** (weeks 15 to 16): server work and connecting the leaderboard screens: XP caps, seasons and rollover, people board, community board, challenges (including events attended and communities tried), past seasons, hide from board.
  *Exit: a test season rolls over correctly for people and communities.*
- [ ] **M11 Home and profile** (week 17): connect the Home, profile and notification screens: Home with next event, first-day Home, notifications, profile, my communities, data export, account deletion.
  *Exit: no Home section is ever empty for a new or returning customer.*
- [ ] **M11b Hangouts and person page** (now jobs 10 to 12; the person page, blocks and reports are built, PR #205 and #206; not in the 25-week plan; PM's estimate of 21 Dec 2026: 6 to 8 weeks for one developer): server work and connecting the hangout and person page screens.
  - Hangouts (about 1.5 weeks): start, change and cancel; requests in the order they came, accept, decline, lapse at the start; the limits; the exact place kept on the server until the starter accepts you.
  - Chat (about 1.5 weeks): live messages, closing 24 hours after the start, remove and leave, pushes.
  - Person page (about 1 week): photo upload and storage, prompts, the privacy switch, the tick, the three facts.
  - Safety and store rules (about 2 weeks): report a hangout, a person, a photo or a message; block a person, enforced on the server; a filter for objectionable text; terms a person must accept before their first hangout, photo or message; suspend and remove accounts; the admin queue for these reports and for removing photos (with M12); a public page with the rules, a contact and the child safety standards.
  - Connecting the screens and tests (about 1 week).
  - Store rules this answers, checked 21 Dec 2026: Google Play's User Generated Content policy (terms accepted before posting, in-app report of content and users, blocking, timely action), Google Play's Child Safety Standards policy if the app is listed as Social, and Apple's guideline 1.2 (filter, report with timely answers, block, published contact). Read the live policy pages again before the store upload.
  - Settled 23 Dec 2026 (D117, D129), except the store category: blocking a person (today's rule is only "hide for yourself"); the terms step; how fast a report about a person is answered and who answers each day; whether photos are checked before they show or only after a report; the store category and the lowest age.
  *Exit: two test people arrange a hangout end to end (request, accept, the place shown only after acceptance, chat), a report and a block work, and a reported photo is removed from the admin.*
- [ ] **M12 Admin and trust** (weeks 17 to 18): admin web app, organiser approval, requests for a community (D98), flag queue, review and event moderation, attendance flags; the report queue for people, photos, hangouts and chat messages is built with M11b.
  *Exit: the team onboards a café or a community in under 30 minutes without a developer.*
- [ ] **M13 Hardening** (weeks 19 to 20): low-end Android performance, accessibility, offline, security review, load test including a 40-person event.
  *Exit: no critical or high issues are open; crash-free above 99.5% in testing.*
- [ ] **M14 Launch** (week 21): store listings, privacy policy, terms, domain, icons and favicon, no "Made with AI" tags, 20 or more cafés and 8 or more communities signed, first month of events booked.
  *Exit: the app is public on Google Play and the App Store.*
- [ ] **M15 Stabilise** (weeks 22 to 25): launch fixes, metric review, tune XP, event rules and challenges.
  *Exit: the Phase 1 completion targets below are met.*

## Phase 1 is complete

Four weeks after launch, when all of these hold:

- [ ] Crash-free sessions above 99.5%
- [ ] Median scan-to-done under 5 seconds
- [ ] No open critical bugs
- [ ] Every screen in the design canvas and the build spec is built
- [ ] 8 or more communities each run at least one event a month

## Before launch

- [ ] Custom domain, app icons and favicon
- [ ] Privacy policy and terms, linked in sign-in and Profile
- [ ] No "Made with AI" or template credits left in the app or site
- [ ] Store listings with real screenshots, no stock or AI photos
- [ ] 20 or more cafés signed in the launch area
- [ ] 8 or more communities approved, each with an event booked in the first month
- [ ] Every screen checked at 360px wide and with the largest system font

## Later (not Phase 1)

Ideas the owner wants built after Phase 1. Each needs its own design before it is planned.

- **Sidequest** (D54, 14 Dec 2026): one XP card per customer, with its own design apart from the punch card. It holds a list of tasks, such as particular coffees or quests; finishing the list pays XP and assigns a new list.
- **Discovering people beyond hangouts and events** (owner, 23 Dec 2026): possible, not promised, and only looked at once Commotion has at least 20,000 users.
  - **The free seat:** a person picks an evening and a few interests, and the app seats 4 to 6 people together at a partner café. Only the automatic matching waits for 20,000 users: from the start, the team runs free seat tables as ordinary events of 4 to 6 people at a partner café (owner, 23 Dec 2026).
  - **People you met:** after an event, those who were scanned in and chose to be shown can see each other. One-to-one chat opens only when both tap "Stay in touch".
  - **Question of the week:** everyone answers one question, and people can reply to an answer.
  - **Regulars at a café:** people who come often and chose to be shown. Never live, because it could show strangers where someone is.
  - One-to-one chat between friends is in Phase 1 since 23 Dec 2026 (D129).
