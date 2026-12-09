# Caffe

This file explains the Caffe app to Claude. Read it before working on any part of the project. Put it at the root of the app's repository so Claude Code loads it automatically.

## References

- **Build spec**, with screen mockups, rules, data model, API and plan: https://claude.ai/artifact/DZpRYHnd25kfqv4bAUw89w
- **Design canvas**, the source of truth for screens: "Caffe app design", https://claude.ai/artifact/B4hXrP5aoYevBfoXSZATru
- **Promo video project:** `C:\Claude Shenanigans\Render Engine`, scene `scenes/caffe`.

When this file and the canvas disagree on how something looks, the canvas wins. When they disagree on a rule, this file wins; flag the conflict to the user.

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
- **Baristas:** use staff mode on the café's counter phone.
  - Scan the customer's code, set the number of drinks and confirm. That is two taps.
  - Redeem rewards and add new customers by phone number.
  - Undo the last punch within 10 minutes.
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
- Max drinks per scan: 6 (per-café setting).
- "Check in" is the main action only within 150 m of the café. Elsewhere the main action is "Route".

### Rewards
- Unused rewards expire after 90 days, with a notice 7 days before.
- Rewards are redeemed only at the café that gave them.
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
- Flag patterns such as one barista punching the same few customers, or bursts of reviews.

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
| SMS | A Pakistani SMS gateway or WhatsApp Business API (not decided). |
| Push | Expo notifications. |
| Links | App links and universal links with deferred deep linking, for community invites. |
| Admin | A small Next.js web app. |
| Monitoring | Sentry and PostHog. |

### Data model

- `users`, `devices` (TOTP secret, push token)
- `brands` (card slots, reward text, max drinks per scan), `cafes` (location, area, hours, photos), `cafe_staff`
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
| pink | `#FF7ABF` | Punch cards, rewards, the route to a café. Nothing else. |
| cyan | `#74E4DF` | Cafés, ratings, ranks, reviews. Nothing else. |
| lime | `#DAF77F` | XP, leaderboard, challenges. Nothing else. |
| action | `#BD4B2D` | The one primary button on a screen and the active tab, with white text |
| caution | `#F2B66D` | Closing soon, reward expiring |
| danger | `#FF8F8F` | Errors and destructive actions |
| open | `#61B8B2` on `#29342D` | The "Open" chip |

### Map huts
Pink means you hold a card there, lime means the café counts toward an active challenge, cyan means everything else.

### Communities
- No new accent colour. A community is shown by its own mark inside a 2px white (`text`) ring on `bg`.
- On the map the mark floats above the host café's hut: full brightness when the event is today, 50% when it is later this week.
- Until a community supplies its mark, show its initials in Lora inside the ring.

### Type
- **Lora 500** for headings: screen headline 34/40, café name 30/36, section title 20/26.
- **Atkinson Hyperlegible Next** for everything else: body 16/24, small 14/20, labels 13/18.
- Use tabular figures for numbers in columns, codes and timers.

### Shape and space
- **Radii:** cards and sheets 24px, inner boxes 16px, buttons 16px, chips 10px. Nothing pill-shaped.
- **Borders:** cards have no border, except inputs, secondary buttons, the reward-ready card and your own leaderboard row.
- **Spacing:** a 4px grid with a 20px screen gutter.
- **Tap targets:** at least 48px, and 56px in staff mode.
- **Icons:** a 1.5px outline set, Lucide style.

### Navigation
- **Tabs:** Home, Explore, Communities, Wallet, Leaderboard. Tab labels 12px.
- **Explore filters:** Open now, My cards, Events.
- **Leaderboard switch:** People, Communities, Challenges.
- **Staff mode** has no tab bar and an orange band showing "Staff mode" and the café name.
- **The café sheet** is a short peek, about 40% of the screen, with the map still visible above it. Swiping up opens the full café page.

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

Sixteen milestones, about 25 weeks for one developer. A milestone is done only when its exit check passes. Tick boxes as work lands.

- [ ] **M0 Setup and decisions** (week 1): accounts, repo, Expo app, environments, CI. *Done when the app builds on CI and installs on a test phone.*
- [ ] **M1 Design system in code** (week 2): tokens, fonts, icons, and core components (button, chip, card, sheet, tab bar, mini punch row, hut, community mark, QR, inputs, stepper). *Done when a gallery screen matches the tokens.*
- [ ] **M2 Accounts and cafés** (week 3): phone OTP, profile, device secret, brands, cafés, staff roles, admin to add cafés and staff. *Done when a barista and a customer sign in on two phones.*
- [ ] **M3 Loyalty backend** (weeks 4 to 5): visits, ledgers, cards, rewards, XP, and the scan, visit, redeem, undo and add-customer endpoints, all transactional and idempotent. *Done when tests cover every punch, reward and undo rule.*
- [ ] **M4 Staff mode** (weeks 5 to 6): scanner, scan result with stepper, redeem, add customer, undo with confirmation. *Done when scan to done takes two taps on a mid-range Android phone.*
- [ ] **M5 Customer loyalty** (weeks 6 to 7): sign-in from the SMS link, pass, success, expired code, wallet, card detail, reward ready, pushes. *Done when a counter-added customer redeems a reward end to end.*
- [ ] **M6 Pilot release** (weeks 8 to 11): test tracks, 3 to 5 pilot cafés, analytics, weekly fixes. *Done when pilot cafés scan most orders for two weeks.*
- [ ] **M7 Explore map** (weeks 8 to 10): Skia map, hut states, labels, route, clusters, empty states, peek sheet, café page, list and search. *Done when the map runs at 60 fps with 40 huts on a mid-range phone.*
- [ ] **M8 Reviews and ranking** (weeks 10 to 11): write and edit, all reviews, replies, reports, ranking job. *Done when ranks match a test data set.*
- [ ] **M9 Communities and events** (weeks 12 to 14): communities, organiser roles, follow and join, invite links with deferred deep links, events with capacity, waitlist, approval RSVPs and recurrence, café accept and perks in staff mode, event check-in on the scan, attendance XP, map marks and Events filter, Communities tab, community and event pages, announcements and pushes. *Done when two real communities run events at pilot cafés with every attendance scanned, and a new member joins from an invite link end to end.*
- [ ] **M10 Leaderboard and challenges** (weeks 15 to 16): XP caps, seasons and rollover, people board, community board, challenges (including events attended and communities tried), past seasons, hide from board. *Done when a test season rolls over correctly for people and communities.*
- [ ] **M11 Home and profile** (week 17): Home with next event, first-day Home, notifications, profile, my communities, data export, account deletion. *Done when no Home section is ever empty.*
- [ ] **M12 Admin and trust** (weeks 17 to 18): admin web app, organiser approval, flag queue, review and event moderation, attendance flags. *Done when the team onboards a café or a community in under 30 minutes without a developer.*
- [ ] **M13 Hardening** (weeks 19 to 20): low-end Android performance, accessibility, offline, security review, load test including a 40-person event. *Done when no critical or high issues are open.*
- [ ] **M14 Launch** (week 21): store listings, privacy policy, terms, domain, icons and favicon, no "Made with AI" tags, 20 or more cafés and 8 or more communities signed, first month of events booked. *Done when the app is public on both stores.*
- [ ] **M15 Stabilise** (weeks 22 to 25): launch fixes, metric review, tune XP, event rules and challenges. *Done when the completion targets below are met.*

**Phase 1 is complete** four weeks after launch, when all five of these hold:
- crash-free sessions above 99.5%;
- median scan-to-done under 5 seconds;
- no open critical bugs;
- every screen in the design canvas and the build spec is built;
- 8 or more communities each run at least one event a month.

## Open decisions

Ask the user before assuming otherwise.

| Decision | Default until decided | Needed by |
|---|---|---|
| Map | Stylised isometric map built from real coordinates; walk times from a routing service | M7 |
| XP | 10 XP per drink with the caps above, not per visit | M9 |
| "At the café" radius | 150 m | M5 |
| Café pricing | Free for the first cohort; no billing in Phase 1 | Pilot |
| Bingo rows on punch cards | Removed from Phase 1; possibly a per-café option later | After launch |
| Light theme | Planned, not built | After launch |
| SMS provider | Not chosen | M2 |
| Communities as a fifth tab | Five tabs; the alternative is a Cafés and Communities switch inside Explore | M9 |
| Event attendance XP | +30 per event, at most 2 events a day | M9 |
| Who creates communities | The Caffe team, after approving an organiser | M9 |
| Who creates events | Organisers propose; the host café accepts within 48 hours | M9 |
| Community board measure | Verified attendances, not members | M10 |
| Drinks per scan | The canvas stepper goes to 10; the rule stays 6 per scan (per-café setting) | M4 |
| Paid event tickets | Not in Phase 1 | After launch |

## Working with the user

- They plan in Claude Design. Ideas and discussion come first; write a prompt or build only when asked.
- Their style rules (the "no vibe-coded look" list above) apply to every screen, page and piece of copy.
- All example cafés, communities and people in designs are invented. Never attach made-up ratings to real Lahore businesses.
