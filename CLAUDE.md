# Caffe

This is the brief for every Claude Code session on this project, whoever is running it. Read it, then read `docs/STATUS.md` before doing anything else. Everything a session needs is in this repo; nothing depends on one person's machine or account.

## Where things are

| Path | What it is |
|---|---|
| `CLAUDE.md` | This brief: product, rules, architecture, design rules. |
| `docs/STATUS.md` | Where the project is right now and what is next. Read first. |
| `docs/MILESTONES.md` | The 16-milestone plan with exit checks and progress ticks. |
| `docs/DECISIONS.md` | Every product decision, confirmed or still a default. |
| `docs/SESSIONS.md` | One entry per working session, newest first. |
| `docs/ACCOUNTS.md` | Step-by-step set-up of the owner's accounts: Meta (WhatsApp), Google Play and Apple. No secrets go in it. |
| `spec/index.html` | The build spec: screen mockups, flows, rules, data model, API, plan. Open it in a browser. |
| `design/canvas/` | A snapshot of the "Caffe app design" canvas from Claude Design: the source of truth for how screens look. |
| `design/prompts/` | Prompts sent to Claude Design, kept so the canvas can be rebuilt or extended. |
| `archive/` | Superseded material. Do not build from it. |

When the design canvas and this file disagree on how something looks, the canvas wins. When they disagree on a rule, this file wins; record the conflict in `docs/DECISIONS.md` and ask the project owner.

Online copies exist but are not needed: the build spec is a private claude.ai artifact on the owner's account, and the canvas is at https://claude.ai/artifact/B4hXrP5aoYevBfoXSZATru. A promo video project lives only on the owner's machine and is not part of this repo.

## The product

Caffe is a mobile app for café culture in Lahore, Pakistan. It is English only, Android first, with iOS from the same code. Phase 1 has four features.

1. **Punch cards (loyalty).**
   - Every partner café has its own punch card. The café sets the number of slots (6 to 12) and the reward text, for example "6 punches = 1 free drink".
   - One drink is one punch. A full card creates one reward.
   - Punches and rewards belong to one café brand; a chain's locations share one card.
2. **Café rankings.**
   - Only customers with a verified visit in the last 30 days can review a café.
   - Cafés are ranked per neighbourhood and per city.
3. **Leaderboard.**
   - Customers earn XP from coffees at partner cafés and from challenges.
   - XP is status only and is never spent.
   - Monthly seasons, city by city.
4. **Communities and events.**
   - Book circles, run crews, game nights and similar groups each have a community page, like cafés do.
   - Communities hold events at partner cafés. While an event is on or coming up, the community's mark floats above the host café's hut on the map.
   - Communities are a main reason people install the app. Treat them as core Phase 1, not an add-on.

Punches and XP come from the same visit but are separate currencies. Never merge them in code, copy or colour.

### Who uses it

- **Customers:** see cafés on a map, check in, collect punches, redeem rewards, review cafés, follow their season rank and challenges, and join communities and go to their events.
- **Baristas:** use staff mode on the café's shared counter phone (D44).
  - The counter phone is signed in once for the café by its owner. At the start of a shift a barista taps their name and enters their 4-digit PIN; the phone locks back to the name list at the end of the shift or after idle time. Every punch records the barista who gave it.
  - Scan the customer's code, set the number of drinks and confirm. That is two taps.
  - Redeem rewards and add new customers by phone number.
  - Undo the last punch within 10 minutes.
  - A barista's PIN unlocks counter jobs only, never owner actions.
- **Café owners:** one role, `owner`, with the same counter jobs plus owner actions: accept or decline event requests, set event perks, reply to and report reviews, and see the café's numbers.
  - From their own phone, signed in with their own +92 number, in a "Manage café" area. No PIN.
  - On the counter phone, with their own PIN.
  - In Phase 1 the Caffe team adds and removes owners and baristas and sets PINs.
- **Community organisers:** approved one by one by the Caffe team. They edit the community page, propose events, post announcements and share invite links. They never mark attendance.
- **The Caffe team:** onboards cafés and communities one by one through an internal admin. There is no self-serve café sign-up in Phase 1.

### How a customer joins

There are two ways in.

**At the counter:**
1. A barista offers a card.
2. In staff mode, the barista enters the customer's +92 mobile number.
3. The customer gets an SMS link, signs in with a 6-digit code, and finds their card with the first punch already on it.

**From a community:**
1. An organiser shares the community's invite link (WhatsApp, Instagram, or a QR code at an event).
2. The link opens the community in the app, or the store and then the community after install (deferred deep link).
3. The customer signs in with their +92 number and a 6-digit code and is already a member.

## Rules the code must enforce

### Check-in
- The pass is a TOTP-style code from a per-device secret, with a 30-second window, and works offline.
- Staff scan the customer; customers never scan the café.
- Each code window is accepted once. A repeat scan returns the first result.
- Max drinks per scan: 20 (per-café setting), so one scan covers a group order. A full card turns into a reward and the rest of the drinks go on a new card.
- Group orders: the barista either scans the payer for all the drinks, or scans each friend who has the app for their own drinks. There is no in-app shared order.
- "Check in" is the main action only within 150 m of the café. Elsewhere the main action is "Route".

### Rewards
- Unused rewards expire after 90 days, with a notice 7 days before.
- Rewards are redeemed at any café of the brand that gave them (D48).
- If a customer saves a reward for later, drinks in the same order punch a new card.

### XP
- 10 XP per drink.
- At most 3 drinks and 2 check-ins per café per day count toward XP.
- +40 XP for a first visit to a new café.
- Each challenge pays its XP once.
- Ties go to whoever reached the total first.
- Customers can hide from public boards and keep their XP.

### Ranking
- `score = (C * m + sum(w * r)) / (C + sum(w))`, where `m` is the city average, `C = 10` and `w` halves every 12 months.
- A café is ranked from 5 reviews; before that it shows "New".
- Rank is never paid for.

### Reviews
- One per customer per café, editable.
- Overall 1 to 5 stars, plus coffee, atmosphere and service, up to 3 tags and up to 600 characters.
- Cafés can reply and report. Only the Caffe team removes reviews.

### Trust
- Staff cannot earn punches or XP at their own café, or review it.
- Flag patterns such as one barista punching the same few customers, any scan of more than 10 drinks, or bursts of reviews.

### Communities
- Created by the Caffe team after approving an organiser. One to three organisers or co-hosts each.
- Customers follow (event pushes) or join (counted as a member). Member lists are hidden; each member can choose to show their name.
- Announcements from organisers only. No in-app chat; a community can link its WhatsApp group.
- The community board ranks communities each season by verified attendances at their events, never by member count. Ties go to whoever reached the total first.

### Events
- Only at partner cafés. The organiser proposes; the host café accepts or declines in staff mode within 48 hours, or the request lapses.
- Capacity is required, 4 to 60 people. When full, RSVPs join a waitlist that moves up automatically, with a push.
- RSVP is open or needs organiser approval (used for women-only or 18+ events). Events can repeat weekly or monthly.
- Attendance counts only from a barista scan at the host café, from 30 minutes before the start to the end. The scan may have 0 drinks. Walk-ins count if there is room.
- +30 XP per event attended, once per event, at most 2 events a day. Organisers and the host café's staff earn no attendance XP at their own events.
- The café can set an event perk, such as a double punch for attendees. Caffe never sets it.
- Attendance is written in the same transaction as the visit, unique on `(event_id, user_id)`.
- Event status: requested, then confirmed, declined or lapsed (48 hours); confirmed, then cancelled or done. Changing the time or café after confirmation sends a new request to the café.
- RSVP status: going, waitlist (in order of joining), pending (approval events), cancelled. When someone cancels, the first on the waitlist becomes going and gets a push. Anyone can cancel until the start.
- The event page button has seven states: Going, You are going (Cancel), Join waitlist, You are Nth on the waitlist (Leave waitlist), Request to join, Request sent, Event cancelled. The full flow is in the build spec under Flows.

### Server-side only
Every change to punches, rewards, XP or attendance runs in one database transaction on the server. The app never writes these tables directly.

## Architecture

| Part | Choice |
|---|---|
| App | React Native with Expo, TypeScript. Customer and staff modes in one app. |
| Map | React Native Skia drawing an isometric scene from real coordinates. Huts, routes and labels are custom drawing, not map tiles. |
| Backend | Supabase: Postgres with PostGIS, auth, storage. Server logic in Postgres functions and edge functions. |
| SMS | WhatsApp Business API first for sign-in codes and counter invite links, with a Pakistani SMS gateway as fallback (D20). Specific providers are chosen in M2. |
| Push | Expo notifications. |
| Links | App links and universal links with deferred deep linking, for community invites. |
| Admin | A small Next.js web app. |
| Monitoring | Sentry and PostHog. |

Expo changes between SDK versions. Before using an Expo, EAS or React Native API, check the SDK version in `app/package.json` and read the matching docs at `https://docs.expo.dev/versions/v<major>.0.0/` rather than relying on memory. Add packages with `npx expo install`.

### Data model

- `users`, `devices` (TOTP secret, push token)
- `brands` (card slots, reward text, max drinks per scan), `cafes` (location, area, hours, photos), `cafe_staff` (role `owner` or `barista`, display name, hashed 4-digit PIN kept server-side, optional link to the person's own account)
- `visits`: the verified event, unique on `(user_id, code_window)`; has `event_id`; drinks may be 0 only with an event
- Append-only ledgers:
  - `punch_ledger`, with cached totals in `cards`;
  - `xp_ledger`, unique on `(source, source_id)`, with cached totals in `season_totals`.
- `rewards`, `seasons`, `challenges` (template plus JSON params), `challenge_progress`
- `reviews`, `review_replies`, `cafe_scores`, `flags`
- `communities`, `community_roles`, `community_members`, `invites`, `announcements`
- `events`, `event_rsvps`, `event_attendance`, `community_season_totals`

## Design rules

The app is dark only in Phase 1: an isometric night map where each café is a glowing glass hut.

### Colour tokens

| Token | Value | Meaning |
|---|---|---|
| bg | `#090C10` | Screens and the map |
| surface | `#161C22` | Cards, sheets, tab bar |
| surface-inner | `#242C31` | Boxes inside cards, inputs |
| line | `#384048` | Map grid, dividers, input edges |
| text | `#F3F5F6` | Main text |
| text-muted | `#8B96A0` | Secondary text |
| pink | `#FF7ABF` | Punch cards, rewards, the walking route to a café, and the check-in pass timer. Nothing else. |
| cyan | `#74E4DF` | Cafés, ratings, ranks, reviews. Nothing else. |
| lime | `#DAF77F` | XP, leaderboard, challenges. Nothing else. |
| action | `#962D4F` | Burgundy. The one primary button on a screen (white text) and the staff mode band |
| caution | `#F2B66D` | Closing soon, reward expiring |
| danger | `#FF8F8F` | Errors and destructive actions |
| open | `#61B8B2` on `#29342D` | The "Open" chip |

### Map huts
Pink means you hold a card there, lime means the café counts toward an active challenge, cyan means everything else.

### Punch cards
- Each slot is a coffee cup (D53): full and grey (`text-muted` outline, coffee `#5C6670`, steam at card size) until punched, empty and pink once punched. The next cup to fill is drawn in `text` white with a 2px ring at card size. Slots never name a drink.
- Under every customer card a pink line says how close the reward is: "2 more for your reward", or "Reward ready" when full.
- Components on the canvas: `PunchCups` (card size) and `MiniPunchRow` (14px cups).

### Communities
- No new accent colour. A community is shown by its own mark inside a 2px white (`text`) ring on `bg`.
- On the map the mark floats above the host café's hut: full brightness when the event is today, 50% when it is later this week.
- Until a community supplies its mark, show its initials in Lora inside the ring.

### Type
- **Lora 500** for headings: screen headline 34/40, café name 30/36, section title 20/26.
- **Atkinson Hyperlegible Next** for everything else: body 16/24, small 14/20, labels 13/18.
- **Extra sizes from the design canvas:** top bar title 18/24, codes and profile initials 24, stepper numbers 22/28, map café labels 13/18 (the staff scan result stepper is Lora 34/40), tab labels 12.
- Use tabular figures for numbers in columns, codes and timers.

### Shape and space
- **Radii:** cards and sheets 24px, inner boxes 16px, buttons 16px, chips 10px. Small parts: toggles 14, the segment inside a switch 13, icon tiles 12, progress bars and the sheet handle 2 to 4. Nothing pill-shaped.
- **Borders:** check-in, leaderboard, list and staff cards have a 1px `line` border; Home, café, community and event cards have none. Inputs and secondary buttons have a 1px `line` border. A card can take its accent colour as its border to show state, such as the reward-ready card, your own leaderboard row or an active challenge.
- **Spacing:** a 4px grid with a 20px screen gutter, 16px on screens 360px wide or narrower.
- **Tap targets:** at least 48px, and 56px in staff mode.
- **Icons:** a 1.5px outline set, Lucide style.

### Navigation
- **Tabs:** Home, Explore, Communities, Wallet, Leaderboard. Tab labels 12px. The active tab is not filled: its icon and label are `text` white, the label at weight 600. Burgundy is too dark for a 3:1 icon on the tab bar, so it stays off the tabs. Inactive tabs are `text-muted`.
- **Explore is a street (D57):** a flat street with one café at a time as the main content, standing large on one side, and the next three or four stepping back toward a far point, each smaller, quieter and closer together. No tilt: depth comes only from near and far. The focus café has a 164px hut, a filled label and its distance and direction ("350 m north-east") with a white arrow that turns with the compass. The glowing pink walking route is part of the ground grid: it walks the grid lines up the middle of the street and the cafés stand beside it. A route never touches a hut, on the street or on the map; it stops a grid step short of the café. There is no grey road. Swipe down for the next café, up to go back, tap above the focus café for the next one (D59 default). The count shows the place, "2 of 13".
- **Explore order:** Nearest first (default) or Top ranked. With location off the street starts at the top-ranked café in Lahore, with no walk times, distances or arrows (D58 default).
- **Explore filters:** Open now, My cards, Events. They dim cafés that do not match and the street skips them; the count follows the filter ("2 of 5 open").
- **Show all:** a control in the Explore top bar turns the street into the map: huts slide to their real places, with clusters, labels and the route. Tapping a hut goes back to the street with that café in focus; "Back to street" returns to the café you left. The ranked list stays one tap away from the list icon.
- **Leaderboard switch:** People, Communities, Challenges.
- **Staff mode** has no tab bar and a burgundy band showing "Staff mode" and the café name.
- **The café sheet** opens by tapping the focus hut on the street. Three heights on a 844px screen: peek (top at 584), half (top at 420) and full, which is the full café page. The street lifts so the focus hut stays visible above the sheet. Swipes that start on the sheet move the sheet, never the street.

### Motion (D56)
The Motion board on the canvas lists every interaction with its token, interruption, haptic and reduced-motion version.
- **Principles:** follow the finger one to one; everything can be interrupted; springs carry the flick speed; a press shows within one frame; hut, sheet and full page are one surface; calm, little overshoot, one main thing moving at a time; only position, scale and opacity animate; 60 fps on a mid-range Android phone, never below 30.
- **Durations:** fast 120 ms, standard 240 ms, slow 400 ms, stagger 80 ms.
- **Easing:** out `cubic-bezier(0.2, 0, 0, 1)` for arriving, in-out `(0.4, 0, 0.2, 1)` for moving, in `(0.4, 0, 1, 1)` for leaving, linear for time only (the pass timer).
- **Springs (response, damping ratio):** sheet 0.38 s, 0.9; street 0.42 s, 0.86; camera 0.5 s, 1; page 0.36 s, 1; morph (Show all) 0.6 s, 1; snap (small controls) 0.26 s, 0.92.
- **Press:** scale 0.97 and opacity 0.88 within one frame; 8px of movement cancels it. Flick: 500 px/s moves the sheet one stop. Map momentum decays at 0.997 per ms; ends stretch (sheet 0.3, street 0.35, map 0.55 up to 64px).
- **Set moments:** the route draws in 400 ms ease out; a punch lands at 240 ms per cup, 80 ms apart; XP counts up over 400 ms.
- **Haptics:** light (sheet to peek, toggle, stepper, banner, pull to refresh), medium (staff Undo), success (punch, reward ready, check-in, redeem, staff Confirm), warning (refused scan, wrong code, expired pass). None on scrolling, swiping, panning or ordinary taps.
- **Reduced motion:** cuts and 120 ms fades only; the route appears whole; the pass timer still runs.
- **Never:** confetti, parallax, scroll-triggered animation, cursor effects, or a new accent colour for motion. Staff mode is faster and plainer: no stagger, no overshoot.
- **Accessibility:** every hut has a spoken label, for example "Grove Coffee, your card, 4 min walk, north-east, open until 6 pm". Screen readers get Next café and Previous café actions.

### Copy
- **Words:** café, punch card, punches, reward, check in, XP, challenge, season, leaderboard, community, event, going, organiser. Never "points" or "club" in app copy; a community's own name stays as written.
- **Writing style:** British spelling, sentence case.
- **Formats:** +92 300 1234567, Rs 650, 31 Oct, "Open until 6 pm", "4 min walk".

### Never
- No purple gradients, and no gradients at all except the soft halo under huts.
- No pill-shaped buttons.
- No emoji, em dashes or exclamation marks.
- No fake reviews, testimonials or metrics presented as real.
- No stock or AI-generated photos. Use marked placeholders until cafés supply their own.
- No vague hype copy.
- No religious symbols as decoration.

### Accessibility
Text contrast is at least 4.5:1. Every screen must work at 360px wide and with the largest system font.

## Development plan

Sixteen milestones, about 25 weeks for one developer: setup, design system in code, accounts and cafés, loyalty backend, staff mode, customer loyalty, pilot, explore map, reviews and ranking, communities and events, leaderboard and challenges, home and profile, admin and trust, hardening, launch, stabilise. The full list with exit checks and progress is in `docs/MILESTONES.md`. A milestone is done only when its exit check passes.

**Screens first (D51).** After the loyalty backend, every remaining screen is built in the real app with invented data (S0 to S5 in `docs/MILESTONES.md`) and checked by the owner on their phone through preview updates (D52), before its server work and before costly integrations (WhatsApp and SMS for real numbers, push, invite links, monitoring). Screens read data through the app's data layer, so connecting them later swaps the source, not the screen. Invented data appears only in dev and staging builds, never in production. Server work already built stays connected.

**Phase 1 is complete** four weeks after launch, when all five of these hold:
- crash-free sessions above 99.5%;
- median scan-to-done under 5 seconds;
- no open critical bugs;
- every screen in the design canvas and the build spec is built;
- 8 or more communities each run at least one event a month.

## Decisions

Product decisions live in `docs/DECISIONS.md`. Anything marked "default" there is a working assumption, not a confirmed choice: ask the project owner before building something that depends on it, and record the answer.

## Working with the project owner

- The owner plans in Claude Design. Ideas and discussion come first; write a prompt or build only when asked.
- Their style rules (the "Never" list above) apply to every screen, page and piece of copy.
- All example cafés, communities and people in designs are invented. Never attach made-up ratings to real Lahore businesses, and never commit real customer or café data to this repo.

## Keeping this repo current

Several sessions and people work from this repo, so the record has to stay true. Work is run by a project manager (PM) session that runs one worker session at a time, steers it step by step (checking each reply before the next step), then verifies the result and merges it (D46). Any fresh session must be able to pick up from the repo alone.

### Worker sessions

- **Branch:** work on a branch named after the task, for example `m0-setup` or `m3a-schema-ledgers`. Never commit to `main`. Push the branch and open a pull request. The PM merges it after verifying it; never merge it yourself.
- **Reports:** keep replies to the PM short and plain: what was done, what is left, what blocks you. No repetition; details go in the pull request. Wait for CI to finish and pass before reporting a step done.
- **End of every session:** add an entry at the top of `docs/SESSIONS.md` on your branch with what you did, what is left, and exactly where you stopped (branch, last commit, the next step).
- **Hands off:** do not edit `docs/STATUS.md`, `docs/MILESTONES.md` or `docs/DECISIONS.md`. Only the PM does. If you find a decision is needed or a doc is wrong, say so in your pull request and your `SESSIONS.md` entry.

### PM sessions

- **Starting a worker:** give it the cheapest model that can do the task well: Haiku for read-only checks and small edits, Sonnet for most build work (screens, admin pages, tests, wiring existing functions), Opus only for hard server rules (ledgers, transactions, security, auth) or tricky design. Step up only if its work comes back wrong. Exception (owner, 14 Dec 2026): worker sessions from S1 step 4 on run on Opus until the owner says otherwise.
- **One session per task:** every task gets a new worker session: each step of a milestone sent to a worker (from S1 step 4 on), and each design request to Claude Design. Never reuse a finished or paused session for a new task; a new session can start from an old branch. When a worker's task is done, rename its session to end in "(completed)". (Owner, 14 Dec 2026.)
- **Long PM sessions:** when the PM session gets long enough to risk context rot, tell the owner and offer a handover to a fresh PM session that starts from the repo, after making `docs/STATUS.md` and the `docs/SESSIONS.md` handover entry current.
- **A task is prompted, reviewed, accepted or rejected:** update "Current task" in `docs/STATUS.md`.
- **A decision is made or changed:** update `docs/DECISIONS.md`, and this file or the build spec if a rule changes.
- **A task passes verification and CI is green:** merge it, then record it in `docs/STATUS.md`.
- **A worker session's task is merged and recorded:** delete that session. Its record stays in `docs/SESSIONS.md` and the pull request.
- **A milestone exit check passes:** tick it in `docs/MILESTONES.md` with the date.

### Anyone
- **The canvas changes:** re-export its `project/` files into `design/canvas/` and note the canvas version in `design/README.md`. Then compare the canvas with the design rules here (colours and their meanings, borders, type sizes, spacing, navigation) and update the rules in the same commit before the next task starts.
- **A rule changes:** change it here and in `spec/index.html` in the same commit, so they never disagree.
- Move anything superseded into `archive/` with a line in `archive/README.md`; do not delete history.
