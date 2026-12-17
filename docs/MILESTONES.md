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
### Screens first (D51)

Rules for S0 to S5:
- Screens get their data through the app's data layer. In S milestones it returns invented data kept on the phone; connecting later swaps the source, not the screen.
- Invented data appears only in dev and staging builds, never in production. Use the invented cafés, people and communities from the design sheet; no ratings for real businesses.
- Taps and flows work end to end, including the empty, error and edge states the canvas draws.
- Server work already built stays connected: sign-in with test numbers, the counter phone, and the staff scan, record, redeem, undo and add customer functions.
- After each step the worker publishes a preview update (D52) and the owner checks it on the phone before the next step.
- No costly integrations until S5 passes: WhatsApp and SMS for real numbers, push notifications, invite links, monitoring.

- [x] **S0 Phone previews** (done 14 Dec 2026) (week 6): over-the-air preview updates to the installed test app (D52), one fresh preview build, and a short how-to for workers. The first update is the sign-in code countdown (owner request, 14 Dec 2026).
  *Exit: a change published from a worker branch reaches the owner's phone without a reinstall.*
S1 and S2 (and M4) were built and merged on 15 Dec 2026 in the old design; S3 and S4 were never started. The redesign of 17 Dec 2026 (D64) replaces all four with the new design build below. No screen from S1 or S2 counts as done until it matches its new board.

#### New design build (D64, D69, D70)

Board numbers are in `design/BOARDS.md`. N1 is finished and merged first; N2 to N10 can run side by side. Every step is checked against its boards and notes, at 360px wide and at the largest text.

- [x] **N0 Records** (done 17 Dec 2026): the approved design in the repo (decisions, rules, spec, boards), the old canvas in `archive/`.
  *Exit: nothing a worker reads still describes the old look.*
- [ ] **N1 Shared parts and café icons**: new colour tokens; boards 3.1 to 3.11; the eight café icons in six paints (4.1, 4.2).
  *Exit: the gallery matches the boards, and no lime or hut is left in the app.*
- [ ] **N2 Explore map**: 5.1 to 5.11, by the rules on 5.12 and 5.13.
  *Exit: matches the boards; scrolls smoothly on the owner's phone.*
- [ ] **N3 Café**: 8.1 to 8.11 (sheet, page, list, search, reviews).
- [ ] **N4 Check in and wallet**: 9.1 to 9.4, 10.1 to 10.5.
- [ ] **N5 Counter phone, staff scan, staff events**: 15.1 to 15.11, 16.1 to 16.14, 17.1 to 17.4.
- [ ] **N6 Sign in, Home, notifications**: 6.1 to 6.10, 7.1, 7.2, 7.8.
- [ ] **N7 Communities and events**: 12.1 to 12.8, 12.12, 12.13.
- [ ] **N8 Leaderboard and challenges**: 11.1 to 11.5.
- [ ] **N9 Organiser and owner**: 13.1, 13.5 to 13.7, 13.9 to 13.12, 14.3, 14.4.
- [ ] **N10 Permissions, offline, errors**: 18.1, 18.2, 18.4 to 18.10.
  *Exit for N3 to N10: every screen matches its board and works end to end on the simulated world.*
- [ ] **N11 Held boards**: 4.3 to 4.5, 7.3 to 7.7, 7.10, 7.11, 8.12, 8.13, 11.6, 12.9 to 12.11, 13.2 to 13.4, 13.8, 14.1, 14.2, 14.5 to 14.9, 18.3. Not started until the owner has reviewed them and answered their questions (`docs/DECISIONS.md`).
  *Exit: no board in `design/BOARDS.md` says "wait", apart from page 20.*

- [ ] **S5 Flow review** (week 8): the owner walks every flow end to end as a customer, barista, owner and organiser; the fix list is cleared; the design sheet is updated wherever the app changed the design.
  *Exit: the owner signs off the look and flow of every screen.*

### Connect and launch

- [ ] **M5 Customer loyalty** (week 9): connect the pass, success, expired code, Wallet, card detail and reward screens to the loyalty server; sign-in from the counter invite link; pushes for punches and rewards.
  *Exit: a counter-added customer redeems a reward end to end.*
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
- [ ] **M12 Admin and trust** (weeks 17 to 18): admin web app, organiser approval, flag queue, review and event moderation, attendance flags.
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
