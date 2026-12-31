# Commotion

The app was called Caffe until 16 Dec 2026 (D1). The repo, Supabase project and internal keys still carry the old name on purpose; anything a person reads says Commotion. The app id becomes `app.thecommotion` with the sign-in build (D132). The live design sheet says Commotion since 20 Dec 2026.

This is the brief for every Claude Code session on this project, whoever is running it. Read it, then read `docs/STATUS.md` before doing anything else. Everything a session needs is in this repo; nothing depends on one person's machine or account.

## Where things are

| Path | What it is |
|---|---|
| `CLAUDE.md` | This brief: product, rules, architecture, design rules. |
| `docs/STATUS.md` | Where the project is right now and what is next. Read first. |
| `docs/MILESTONES.md` | The 16-milestone plan with exit checks and progress ticks. |
| `docs/BUILD-BRIEFS.md` | What each worker of the new design build gets: boards, files it owns, order. |
| `docs/DECISIONS.md` | Every product decision, confirmed or still a default. |
| `docs/SESSIONS.md` | One entry per working session, newest first. |
| `docs/ACCOUNTS.md` | Set-up of the owner's accounts (Google Play, Apple, the domain) and the list of what the app needs from the owner, with dates. No secrets go in it. |
| `docs/SETUP-KEYS.md` | Click-by-click steps for the sign-in and push keys: Google Cloud, Firebase, Apple. No secrets go in it. |
| `docs/STORE-RELEASE.md` | Releasing on Google Play and the App Store, start to end: builds, testing, review, launch day, updates. |
| `docs/contracts/` | What the server answers, function by function, for the jobs that build on it. |
| `spec/index.html` | The build spec: screen mockups, flows, rules, data model, API, plan. Open it in a browser. |
| `design/BOARDS.md` | Every board on the approved design sheet by number (D64): its file, when it shows, what each tap does, its rules and odd cases, and whether it is safe to build. Find a screen here first. |
| `design/canvas/` | The boards themselves, from the "Caffe map directions" canvas: the source of truth for layout, copy and colour. `<Name>.dc.html` is the screen; `Notes<Page><n>.dc.html` holds the notes of one row, the same words as in `BOARDS.md`. |
| `design/images/` | A picture of every board. |
| `design/source/` | The drawing code for the café icons (`cafes.js`) and the streets (`gen.js`), and the data behind `BOARDS.md`. |
| `design/logo/` | The chosen logo (D137): the icon, the name, the files and the rules for using them. |
| `design/prompts/` | Requests sent to Claude Design for the approved sheet. Older ones, for the old canvas, are in `archive/prompts-old-canvas/`. |
| `archive/` | Superseded material. Do not build from it. |

The design sheet is the app's default spec for screens, flows, copy and behaviour (D72). When it and this file disagree on how something looks, the sheet wins. When they disagree on a rule, this file wins; record the conflict in `docs/DECISIONS.md` and ask the project owner. Where an older board copy in `design/canvas/` says Caffe, the app says Commotion (D1).

Online copies exist but are not needed: the build spec is a private claude.ai artifact on the owner's account, and the design sheet is at https://claude.ai/artifact/PpXCR7DbrSm1WXsY5hvLEY (version `1798683268-8014` on 31 Dec 2026, which is also the copy in `design/`; it holds the launch screens the owner approved on 29 Dec 2026, see `design/README.md` and D151). The old canvas, "Caffe app design", is retired: its last snapshot is in `archive/canvas-2026-12-15/`. A promo video project lives only on the owner's machine and is not part of this repo.

## Launch changes of 26 Dec 2026 (D144 to D150)

The owner changed what the launch holds. Where this section and a rule below disagree, this section wins; each rule is rewritten when its part is built. Details for the builders: `docs/LAUNCH-CHANGES.md`.

- **The test for every feature:** it makes it easier for people to meet, or gives them a reason to come to a café.
- **Out for good:** one-time cards (D145).
- **Hidden at launch, code kept (D146):** the Leaderboard tab with the ranking of people, challenges and season results, and every mention of XP, seasons and challenges, also in notices and on the map (no cyan rings). Four tabs: Home, Explore, Communities, Hangouts. The server keeps counting. Café rankings stay. Everything below about XP, seasons, challenges and the leaderboard describes the kept code.
- **Baristas do not handle event guests (D148):** the counter phone has no event check-in, walk-ins or full events. The host scans people's tickets, at any café. Not built yet.
- **Decided, not built yet:** opening on Explore, every café on the map and the line above it (D147), the community ranking in the Communities tab (D149), "Check in" as its own button and friends at a café (D150).

## The product

Commotion is a mobile app for café culture in Lahore, Pakistan. It is English only, for people of 18 or over, on Android and iPhone from the same code, launched together (D120, D133). Phase 1 has six features.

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
   - Communities hold events at partner cafés. For verified people, the mark of a community with an event tonight always shows over the host café on the map; events later this week show only with the Events filter on (D67, D125).
   - Communities are a main reason people install the app. Treat them as core Phase 1, not an add-on.

Punches and XP come from the same visit but are separate currencies. Never merge them in code, copy or colour.

5. **Hangouts.**
   - Any person can invite a few others to meet, for example "Coffee on Sunday". Hangouts are not communities.
   - Everyone has a page that others can open from a hangout, so people can judge a meeting.
   - Meeting people comes first here; the rules are under Hangouts and Person page below (D98, D130).

6. **Friends.**
   - Two people become friends by scanning a code, share the punches of an order and chat one to one (D128, D129).

### Who uses it

- **Customers:** see cafés on a map, check in, collect punches, redeem rewards, review cafés, follow their season rank and challenges, join communities and go to their events, start and join hangouts, and add friends, share punches and chat with them.
- **Baristas:** use staff mode on the café's shared counter phone (D44).
  - The counter phone is set up once for the café, with a code the owner shows on their own phone: Profile, Manage café, then Counter phone (D120). The code is typed, not scanned: 8 letters and numbers, good once, for 10 minutes, and dead after five wrong tries. At the start of a shift a barista taps their name and enters their 4-digit PIN; the phone locks back to the name list at the end of the shift or after idle time. Every punch records the barista who gave it.
  - Scan the customer's code, set the number of drinks and confirm. That is two taps.
  - Redeem rewards.
  - Undo the last punch within 10 minutes.
  - A barista's PIN unlocks counter jobs only, never owner actions.
- **Café owners:** one role, `owner`, with the same counter jobs plus owner actions: accept or decline event requests, set event perks, reply to and report reviews, and see the café's numbers.
  - From their own phone, signed in with their own Google or Apple account, in a "Manage café" area. No PIN. The team links the account with a one-time link (D120).
  - On the counter phone, with their own PIN.
  - In Phase 1 the Commotion team adds and removes owners and baristas and sets PINs.
- **Community organisers:** approved one by one by the Commotion team. They edit the community page, propose events, set a price and walk-ins, confirm payments, post announcements and share invite links. They never mark attendance. The team links them with a one-time link.
- **The Commotion team:** onboards cafés and communities one by one through an internal admin, and approves verifications. There is no self-serve café sign-up in Phase 1.

### How a customer joins

Everyone signs in with Google or Apple. One line under the buttons says 18 or over, and the terms. After sign-up the app offers verification, with "Not now" (D120, D124). There are two ways in.

**At the café (D131):**
1. A printed QR code on the tables and the counter opens the right store.
2. The customer signs in, and the barista scans them as usual, often when they pay on leaving.

Adding a customer by phone number is switched off.

**From a community:**
1. An organiser shares the community's invite link (WhatsApp, Instagram, or a QR code at an event).
2. The link opens the community in the app, or the store and then the community after install (deferred deep link).
3. The customer signs in and is already a member.

## Rules the code must enforce

### Check-in
- The pass is a TOTP-style code from a per-device secret, with a 30-second window, and works offline.
- Staff scan the customer; customers never scan the café.
- Each code window is accepted once. A repeat scan returns the first result.
- Max drinks per scan: 20 (per-café setting), so one scan covers a group order. A full card turns into a reward and the rest of the drinks go on a new card.
- Group orders: the barista either scans the payer for all the drinks, or scans each friend who has the app for their own drinks. The payer can share the punches with friends afterwards.
- "Check in" is the main action only within 150 m of the café. Elsewhere the main action is "Route", which opens Google Maps with walking directions to the café. The app's own map never draws a route.

### Rewards
- Unused rewards expire after 90 days, with a notice 7 days before.
- Rewards are redeemed at any café of the brand that gave them (D48).
- A card already started keeps its number of slots when the café changes them.
- If a customer saves a reward for later, drinks in the same order punch a new card.

### Friends and shared punches (D128)
- A person shows a QR code that changes every few minutes; the other scans it and they are friends. Without the app, the code leads to the store, and they scan again after installing. Verification is not needed.
- Removing a friend is quiet. Friends lists and counts are private.
- After an order, the payer can share its punches with chosen friends, within 24 hours of the punch and once only. Punches on the new card go first. Punches in a full card can be shared until the reward is collected, with a warning that the reward goes away.
- Only the punch moves; XP and the visit stay with the payer. Every share is recorded.
- A barista's undo still works and takes a shared punch back from the friend. Staff cannot receive shared punches from their own café.

### XP
- 10 XP per drink.
- At most 3 drinks and 2 check-ins per café per day count toward XP.
- +40 XP for a first visit to a new café.
- Each challenge pays its XP once.
- Ties go to whoever reached the total first.
- Customers can hide from public boards. They keep their XP and their place, shown to others as "A Commotion member" with no photo, and their row opens nothing (D108).
- The people board shows the top three, then a list that scrolls: up to 49 people above you and 50 below, opening with your own row in view. A person in the top three is not repeated in the list (D99).
- The season result opens by itself once after a season ends, then stays in Past seasons.

### Ranking
- `score = (C * m + sum(w * r)) / (C + sum(w))`, where `m` is the city average, `C = 10` and `w` halves every 12 months.
- A café is ranked from 5 reviews; before that it shows "New".
- Rank is never paid for.

### Reviews
- One per customer per café, editable.
- Before a first review a person accepts the review terms: the server refuses a first review without it, and a new version of the terms asks everyone again (D110).
- Overall 1 to 5 stars, plus coffee, atmosphere and service, up to 3 tags and up to 600 characters.
- Cafés can reply (up to 300 characters) and report; a report is answered within 3 days. Only the Commotion team removes reviews.
- A customer can report a review, and hide one person's reviews and name for themselves only.
- Deleting an account takes that person's reviews out of the app and out of the café's score. They are erased with the account after 30 days (D121).

### Trust
- Staff cannot earn punches or XP at their own café, receive shared punches from it, or review it.
- Flag patterns such as one barista punching the same few customers, any scan of more than 10 drinks, or bursts of reviews.
- A flag never refuses anything. Flagged too: one barista and one customer on 5 or more of the last 7 days, 5 or more people checked in by one barista in the last 10 minutes of an event, and 3 or more people at an event who work at the same café as one of its organisers. The team dismisses a flag or marks it as dealt with, with a note.
- A café with no owner left keeps its counter phones working for its baristas; the team can sign a phone out.
- The hidden test login, for store review and our own tests, never reaches real people's data or any admin or owner tools (D120).

### Verification (D124)
- Needed once, before joining or starting any event or hangout. Not needed for cards, the map, reviews, friends or friend chat. Nobody gets in, or sees a location, before approval.
- The person gives a profile picture and records a short live video in the app: straight, then left and right in a random order, guided by the phone. The video never comes from the gallery.
- They say if they are a woman, and the reviewer confirms it.
- The team approves, or declines with a reason and another try, on an admin page with the picture and video side by side. The owner does it, 12 to 10 pm every day, and gets a notification for each new one; more reviewers can be added, so that a woman can check women's videos. No ID for now. Keep this step replaceable: a provider takes it over later.
- The video is deleted after the decision. Changing the profile picture needs a new video; until it is approved the old picture stays (default).
- The app counts how many people see the screen, start, finish and tap Not now.

### Communities
- Created by the Commotion team after approving an organiser. One to three organisers or co-hosts each. A signed-in person can ask for a community in the app, one request at a time; the team approves it or declines with a reason within 7 days, and the person can send again, unless the request broke the rules, which the team can undo. Someone who already organises a community asks the team for a second one, not the app. An organiser of one community lands on it when they open the Communities tab; with two or more they land on the tab, theirs on top.
- Customers follow (event pushes) or join (counted as a member). Member lists are hidden; each member can choose to show their name. Hidden is the default; the app asks once per person, at their first Going or Request to join (12.14), and the answer counts for every community until changed.
- The page's About is up to 400 characters, with up to 6 photos.
- Announcements from organisers only, one a day; messages about a changed or cancelled event do not count. No chat in a community; a community can link its WhatsApp group.
- The community board ranks communities each season by verified attendances at their events, never by member count. Ties go to whoever reached the total first.
- The team can hide a community and show it again. Hidden: in no list, search, board or map mark, its page is not available and its organisers cannot run it. Its coming events are cancelled and everybody going is told; members and history are kept.

### Events
- Who sees them (D125):
  - Not verified: no events on Explore or on café pages. The Communities tab and shared links show the name, community, day and neighbourhood, with "Verify to see where". The server never sends the location.
  - Women-only events are seen only by verified women. Anyone else who opens a link sees "This event isn't available to you". Its organisers and the host café's staff still see it (default).
- Only at partner cafés. The organiser proposes; the host café accepts or declines in staff mode within 48 hours, or the request lapses. When a request lapses, the organisers and co-hosts are told.
- Capacity is required, 4 to 60 people. When full, RSVPs join a waitlist that moves up automatically, with a push.
- RSVP is open or needs organiser approval. Events can repeat weekly or monthly.
- Walk-ins are on or off per event, set by the organiser. When on, "Walk in" shows on the café's page while the event is on, from 30 minutes before the start, and the organiser gets a push with the first name and picture. A free event: tap and you are in (D126).
- Attendance counts only from a barista scan at the host café, from 30 minutes before the start to the end. The scan may have 0 drinks. Walk-ins count if walk-ins are on and there is room. Someone who is not verified gets punches as usual but does not count as attending.
- +30 XP per event attended, once per event, at most 2 events a day. Organisers and the host café's staff earn no attendance XP at their own events.
- The café can set an event perk, such as a double punch for attendees. Commotion never sets it.
- Attendance is written in the same transaction as the visit, unique on `(event_id, user_id)`.
- Event status: requested, then confirmed, declined or lapsed (48 hours); confirmed, then cancelled or done. Changing the time or café after confirmation sends a new request to the café. Both are locked in the last 3 hours before the start; cancelling still works.
- RSVP status: going, waitlist (in order of joining), pending (approval events), cancelled. When someone cancels, the first on the waitlist becomes going and gets a push. Anyone can cancel until the start.
- The event page button has seven states: Going, You are going (Cancel), Join waitlist, You are Nth on the waitlist (Leave waitlist), Request to join, Request sent, Event cancelled. "Verify to see where", walk-ins and paid places add states that are not on the sheet. The full flow is in the build spec under Flows.

### Paid events (D127)
- Only approved organisers can set a price. Money goes straight to the organiser by JazzCash, Easypaisa or bank; Commotion never holds it.
- The person pays and uploads a screenshot; the organiser taps "Received" or "Not received". The place stays held while the organiser confirms. Two "Not received" answers stop that person from holding more places.
- Going early gives 24 hours to pay. A place taken from home while the event is on is held for 10 minutes to pay and upload the proof, then goes back.
- Payment details show only to verified people taking a place. The organiser sets a refund rule, shown before paying. If the organiser cancels, they get the list of who paid and must refund.

### Hangouts (D98, D130)
- Any verified person can start a hangout: a title, a day and time, a place and a number of people.
- Verified people ask to join with one tap; the starter accepts or declines each one. Requests show in the order they came in. Ones still waiting when the hangout starts lapse (default).
- The exact place is hidden until the starter accepts you; before that everyone sees only the area and the time. The place can be anywhere, including a home; partner cafés are offered first.
- People see of each other: first name, photo or initials, how long on Commotion and the communities they show. Never a phone number. Tapping a person opens their page.
- A women-only hangout is seen only by verified women, as for events.
- A hangout has a group chat (Chat below). It closes 24 hours after the hangout starts. The starter can remove someone and anyone can leave.
- No swiping through people, no ratings of people, and nothing paid to meet people.
- Defaults: 2 to 8 people, not counting the starter; one open hangout of your own at a time; up to 14 days ahead; a hangout itself gives no XP and no punches (drinks at a partner café are scanned as usual); hangouts never show on the Explore map.

### Chat (D129)
- One to one between friends, and in hangout groups. Nowhere else.
- Text, photos, replies, reactions, sent, delivered and read (with a switch), typing, unread counts, pushes, mute, delete, block and report.
- Removing a friend closes the chat.
- Words are filtered automatically and reported photos are hidden. The team can read reported chats only. Never call it end-to-end encrypted.

### Person page (D98)
- Everyone signed in has a page that other people can open from a hangout: the starter, people going, requests and names in the chat, and nowhere else (default). It helps people judge a meeting. It is not a feed and not a dating profile.
- It shows the full name, up to 6 photos, up to three prompts with answers of up to 80 characters (default), the communities the person shows, XP and rank this season as two chips beside the name, and three facts: on Commotion since, café visits, hangouts. Never age, phone number, punch cards or rewards.
- The full name shows only on the page. Rows and the chat keep first names.
- A person hidden from the leaderboard shows no XP and no rank on their page (default).
- A white tick beside the name means a barista has scanned this person at a partner café or event.
- A person can make their page private; others then see only that it is private.
- Anyone can report a page or a photo, and hide a person for themselves only. Only the Commotion team removes a photo.
- A person can block another: the two then see nothing of each other, and the blocked person is not told. A café's score does not change.
- Before a first hangout, photo or message a person accepts the terms for meeting people (D117). That they are 18 or over is said at sign-in (D120).
- A report about a person, photo, hangout or message is answered within 24 hours. A photo that two different people reported is hidden until the team looks; its owner is not told that.
- The team can remove a photo or an answer, and suspend a person from hangouts, photos and messages. The person reads the reason. Nothing removed is erased until the account is (D114, D121).
- No phone numbers or links in a prompt answer. A private list of words is refused, without saying which word.

### Account and notifications
- Sign-in is with Google or Apple only (D120). The phone code stays in the repo, switched off. An Apple account may hide its email, so an email is never what links or finds a person. Profile has "Add another sign-in".
- Signing in on a new phone stops the old phone's code.
- Deleting an account takes it out of everyone's sight at once. The team can put it back for 30 days; then it is erased for good (D121). Visits stay in a café's totals without a name. For a banned person only, a scrambled sign-in id is kept. The app and the web page say this.
- Pushes are real, on both platforms (D123). Notifications are kept for 30 days. Permission for them is asked for at most twice: the second time after the first full card.
- A screen shows its saved copy at once and refreshes quietly; the first open shows a grey outline. Places left, reward state and verification are never shown from a saved copy as if current (D122).
- Help is answered on WhatsApp, 12 to 8 pm every day, within a day. Until there is a real number the button is hidden in production, and launch needs one. The support email, hello@thecommotion.app, shows nowhere until the owner says it works (D132).

### Server-side only
Every change to punches, rewards, XP or attendance, including shared punches, runs in one database transaction on the server. So do verification decisions and paid places. The app never writes these tables directly.

## Architecture

| Part | Choice |
|---|---|
| App | React Native with Expo, TypeScript. Customer and staff modes in one app. |
| Map | React Native Skia drawing an isometric night scene. Streets, café icons and labels are custom drawing, not map tiles. |
| Backend | Supabase: Postgres with PostGIS, auth, storage. Server logic in Postgres functions and edge functions. |
| Sign-in | Google and Apple through Supabase Auth, on both platforms (D120). The phone code is kept, switched off. |
| App id | `app.thecommotion` on both platforms; test builds add an ending (D132). |
| Push | Expo notifications, on both platforms. |
| Chat | Messages and rules in Postgres, live delivery by Supabase, a ready-made open-source chat screen in our style (D129). |
| Links | On thecommotion.app. App links and universal links with deferred deep linking, for community invites. |
| Admin | A small Next.js web app. |
| Monitoring | Sentry and PostHog. |

Expo changes between SDK versions. Before using an Expo, EAS or React Native API, check the SDK version in `app/package.json` and read the matching docs at `https://docs.expo.dev/versions/v<major>.0.0/` rather than relying on memory. Add packages with `npx expo install`.

### Data model

Tables from D120 to D131 are the plan; `docs/contracts/` has the exact ones once a job writes them.

- `users`, `devices` (TOTP secret, push token)
- `brands` (card slots, reward text, max drinks per scan), `cafes` (location, area, hours, photos, icon building and colour), `cafe_staff` (role `owner` or `barista`, display name, hashed 4-digit PIN kept server-side, optional link to the person's own account)
- `visits`: the verified event, unique on `(user_id, code_window)`; has `event_id`; drinks may be 0 only with an event
- Append-only ledgers:
  - `punch_ledger`, with cached totals in `cards`;
  - `xp_ledger`, unique on `(source, source_id)`, with cached totals in `season_totals`.
- `rewards`, `seasons`, `challenges` (template plus JSON params), `challenge_progress`
- `reviews`, `review_replies`, `cafe_scores`, `flags`
- `communities`, `community_roles`, `community_members`, `invites`, `announcements`
- `events` (price, refund rule, women only, walk-ins), `event_rsvps`, `event_payments`, `event_attendance`, `community_season_totals`
- `verifications` and its counts; private storage for the videos, emptied after each decision
- `friendships`, `punch_shares`
- `hangouts` and their requests; `chats`, `chat_members`, `chat_messages`

## Design rules

Dark only in Phase 1: an isometric night map of quiet streets, where each café is a small lit building in its own colour (D64, D65). The values come from page 2 of the design sheet.

### Colour tokens

| Token | Value | Meaning |
|---|---|---|
| bg | `#090C10` | Screens and the map |
| surface | `#161C22` | Cards, sheets, tab bar |
| surface-inner | `#242C31` | Boxes inside cards, inputs |
| line | `#384048` | Edges and dividers |
| text | `#F3F5F6` | Main text, icons, a chosen chip |
| text-muted | `#8B96A0` | Secondary text |
| pink | `#FF7ABF` | Punch cards, rewards and the timer on the card's code. Nothing else. |
| white | `#DDE3E7` | Cafés, ratings, ranks, reviews. Nothing else. |
| cyan | `#74E4DF` | XP. Not used at launch |
| action | `#962D4F` | Burgundy. The one primary button on a screen (white text), the staff mode band and the logo |
| caution | `#F2B66D` | Closing soon, reward ending, waiting on someone |
| danger | `#FF8F8F` | Errors, and buttons that delete or cancel |

Lamp light, `#C2A038`, is only the warm light on the ground under an open café. Building paints, only on a café's building, never for a meaning, a button or text: brick `#C4583F`, mustard `#C2A038`, olive `#8C9452`, bottle `#3E8060`, denim `#5A7DB5`, cream `#DCCFB4`.

### Café icons (D65)
- Eight buildings: corner shop, kiosk, cottage, pavement café, garden café, roof terrace, round café, coffee van, each in the six paints. Every café has one from the start; the team picks it, and the owner can change it once every 30 days (14.8).
- **Status never touches the building.** It shows on the cup sign, the name label and the ring: pink where you hold a card, white for every other café. There is no third colour at launch.
- Closed dims the whole café and turns its lights off. What is going on is drawn into the scene, never a badge: at most two on one café, the first that are true of: reward ready, event tonight (verified people only, D125), closing soon (30 minutes), busy (10 or more visits in the last hour), top rated (top 3 in the area by score, 5 or more reviews), popular (top 3 in the area by visits in 30 days), new (the first 30 days after it gets its punch card, D155). Visits as on its page. Top rated and popular only in areas with 10 or more cafés.
- **A friend who is there** is the one thing that sits on a café: a white bubble at its door, with their picture or a dark letter, and a second with "+2" for the others.
- The same icon is used everywhere, at any size.

### Logo (D137)
Board 2.5 and `design/logo/README.md` have the versions, sizes and files.
- **Centred logo:** on the opening screen (6.17) and sign-in (6.9, 6.12 to 6.16), its name about two thirds of the screen wide; on a short screen it shrinks first. None on 6.8, 6.10 and 6.11. Between the two it moves up in 400 ms, in-out (default), a cut with reduced motion.
- **Icon alone:** 24px and white beside "Explore cafés" in the top bar (3.13), also at the largest text.
- Use the files as they are, at least one o of clear space around them and nothing behind. Every other cup is a coffee or a punch.

### Punch cards
- Each slot is a coffee cup (D53): full and grey (`text-muted` outline, coffee `#5C6670`, steam at card size) until punched, empty and pink once punched. The next cup to fill is drawn in `text` white with a 2px ring at card size. Slots never name a drink.
- Under every customer card a pink line: "2 more for your reward", or "Reward ready" when full. A card you do not hold yet shows its offer in white.
- Components: `PunchCups` (card size) and `MiniPunchRow` (14px cups).
- **Four codes, four looks (3.8):** the card and the reward in a pink frame, the ticket in a white bubble, the friend code on a photo print. Black on white, never tinted. The wrong one gets an answer that says which to open.

### Communities
- No new accent colour. A community is shown by its own mark inside a 2px white (`text`) ring on `bg`.
- On the map, for verified people only (D125), the mark floats above the host café: at full strength for an event tonight; at 50%, and only with the Events filter on, for one later this week (D67).
- Until a community supplies its mark, show its initials in Lora inside the ring.

### Type
- **Lora 500** for names and headings: screen headline 34/40, café name 30/36, codes and big numbers 24/30, section title 20/26.
- **Atkinson Hyperlegible Next** for everything else: body 16/24, small 14/20, labels 13/18.
- **Extra sizes:** top bar title 18/24, stepper numbers 22/28, map café names 13/18 (they never shrink with distance), tab labels 12/16, the rating under a café's name 20/26 at 600 (the staff scan result stepper is Lora 34/40). People's pages, in Lora: name 46/50, numbers 48/54, answers 24/32.
- Two weights only, 400 and 600; Lora is always 500. Never all capitals or spaced out letters. Text grows with the phone's setting. At the largest, text up to 20px doubles, headings of 24px and more grow by half, and tab labels stay at 12px; nothing is cut off and the screen scrolls.
- Use tabular figures for numbers in columns, codes and timers.

### Shape and space
- **Radii:** cards and sheets 24px, inner boxes 16px, buttons 16px, chips 10px. Small parts: toggles 14, the segment inside a switch 13, icon tiles 12, progress bars and the sheet handle 2 to 4. Photo frames on people's pages have square corners.
- **Borders:** lists are rows with a thin `line` between them, not boxes. Staff cards, inputs and secondary buttons have a 1px `line` border; a sheet over the map has none. A card can take its accent colour as its border, such as reward ready.
- **Spacing:** a 4px grid with a 20px screen gutter, 16px on screens 360px wide or narrower.
- **Tap targets:** at least 48px, and 56px in staff mode.
- **Icons:** a 1.5px outline set, Lucide style.

### Navigation
- **Tabs:** Home, Explore, Communities, Hangouts. The Hangouts icon is two speech bubbles. The active tab is not filled: its icon and label are `text` white, the label at weight 600. Inactive tabs are `text-muted`; never burgundy.
- **Top bar**, on all four tabs: the wallet is the ticket icon beside the bell, with a pink dot while a reward is ready. "+" shows on Communities only, for people who organise none.
- **Home** shows one thing first, as a café on its street, the first that is true: where you are checked in, a friend who is out, your event tonight, a reward that is ready, the nearest café. Below it, as rows: rewards, your event, your cards.
- **Your page** opens from your picture on Home; its gear opens Settings. Keep the ways in to friends, messages, sharing punches, blocked people, the team's code and Manage café.
- **Explore map:** it scrolls up the map only: no sideways pan, pinch, zoom or rotation. One café per row, 96px between rows, every icon 96px, nearest at the front. Cafés step across four columns (three at 360px wide) so names never sit on each other. Only the front café is in focus (dashed ring, filled label), with its details and its place ("1 of 10", the number in the top bar) in a card above the tab bar; the others sit at 50%. Quiet night streets around them, always darker and lower than any café (D68). No route, no "You are here" dot, no street names, no headline. Search and the list sit on the map, top right. With location off, cafés follow in rank order, best first, with names only. Boards 5.12 and 5.13 have the rules and the drawing layers. Keep the layers separate: cars and people come later, between the streets and the buildings.
- **The line above the map (D147):** "3 hangouts near you this week", or "1 hangout near you now". Not verified: it counts events too and ends with "Verify to join". It never names a café, leaves out your own and any women-only one you may not see, and is gone with nothing to count. A tap raises the list, soonest first. "Near you" is your area, or your home area with location off (default). Hangouts are never drawn on the map.
- **Explore filters:** Open now, My cards, and Events for verified people. Cafés left out are not on the map at all; the rest close up in the same order.
- **Staff mode** has no tab bar and a burgundy band showing "Staff mode" and the café name.
- **The café sheet:** tapping the café in focus, or its card, raises the sheet to a peek, about 40% of the screen, with the café still in view above it. Swiping up, or a tap on the name or the handle, opens the full café page; swiping the card up goes straight there.

### Motion (D56)
Board 19.1 lists every interaction with its token, interruption, haptic and reduced-motion version.
- **Principles:** follow the finger one to one (the sheet; the map moves one café per swipe); everything can be interrupted; springs carry the flick speed; a press shows within one frame; café, sheet and full page are one surface; calm, little overshoot, one main thing moving at a time; only position, scale and opacity animate; 60 fps on a mid-range Android phone, never below 30.
- **Durations:** fast 120 ms, standard 240 ms, slow 400 ms, stagger 80 ms.
- **Easing:** out `cubic-bezier(0.2, 0, 0, 1)` for arriving, in-out `(0.4, 0, 0.2, 1)` for moving, in `(0.4, 0, 1, 1)` for leaving, linear for time only (the pass timer).
- **Springs (response, damping ratio):** sheet 0.38 s, 0.9; camera 0.5 s, 1; page 0.36 s, 1; snap (small controls) 0.26 s, 0.92.
- **Press:** scale 0.97 and opacity 0.88 within one frame; 8px of movement cancels it. Flick: 500 px/s moves the sheet one stop. A swipe on the map, once it has moved 12px, moves the map exactly one café however long or fast it is, on the camera spring, the same move as tapping a café further away; a new swipe while it moves goes one café on from where it is heading. Ends stretch (sheet 0.3; map 0.35 up to half a row, following the finger only there, and springing back on release).
- **Set moments:** a punch lands at 240 ms per cup, 80 ms apart.
- **Haptics:** light (sheet to peek, toggle, stepper, banner, pull to refresh), medium (staff Undo), success (punch, reward ready, check-in, redeem, staff Confirm, a good scan at the door), warning (refused scan, wrong PIN or counter code, expired pass). None on scrolling, swiping, panning or ordinary taps.
- **Reduced motion:** cuts and 120 ms fades only; the map cuts from café to café; the pass timer still runs.
- **Never:** confetti, parallax, scroll-triggered animation, cursor effects, or a new accent colour for motion. Staff mode is faster and plainer: no stagger, no overshoot.
- **Accessibility:** every café has a spoken label, for example "Grove Coffee, your card, Sana is here, 4 min walk, open until 6 pm". The map offers Next café and Previous café actions.

### Copy
- **Words that mean one thing:** "Check in" (I'm at this café), "Show my card" (the code the barista scans), "ticket" (the code the host scans), "Start a hangout" (now), "Plan a hangout" (the form), "Post an event" (never "propose"), "Get my free drink" (the reward's code), "area" (never "neighbourhood"), "café", or "a café with a punch card" where it matters (never "partner café").
- **Other words:** punch card, punches, reward, community, event, going, organiser, and XP in the hidden parts. Never "points" or "club" in app copy; a community's own name stays as written.
- **Writing style:** British spelling, sentence case.
- **Formats:** +92 300 1234567, Rs 650, 31 Oct, "Open until 6 pm", "4 min walk".

### Never
- No purple gradients, and no gradients at all except the soft light on the ground under a café.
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

**New design build (D64, D70).** On 17 Dec 2026 the owner approved a redesign of the whole app. Every screen is judged against the new sheet, and no screen built before it counts as done; working server code, the data layer and any code that fits are kept. The order is N1 to N10 in `docs/MILESTONES.md`. The held boards were released the same day (D71): build them as drawn, with the answers in `docs/DECISIONS.md`. Only page 20 (people and cars) is still marked "wait".

**Screens first (D51).** After the loyalty backend, every remaining screen is built in the real app with invented data (S0 to S5 in `docs/MILESTONES.md`) and checked by the owner on their phone through preview updates (D52), before its server work and before costly integrations (WhatsApp and SMS for real numbers, push, invite links, monitoring). Screens read data through the app's data layer, so connecting them later swaps the source, not the screen. Invented data appears only in dev and staging builds, never in production. Server work already built stays connected.

**Build order since 23 Dec 2026 (D119).** Fourteen jobs, in `docs/MILESTONES.md`: speed; sign-in and iPhone; notifications; verification; events; friends, shared punches and chat; hangouts; one-time cards (dropped, D145). Verification, friends, chat and paid events are not on the design sheet: build them from existing parts and rules, and show the owner each new screen in a preview.

**Phase 1 is complete** four weeks after launch, when all five of these hold:
- crash-free sessions above 99.5%;
- median scan-to-done under 5 seconds;
- no open critical bugs;
- every screen on the design sheet and in the build spec is built;
- 8 or more communities each run at least one event a month.

## Decisions

Product decisions live in `docs/DECISIONS.md`. Anything marked "default" there is a working assumption, not a confirmed choice: ask the project owner before building something that depends on it, and record the answer.

## Working with the project owner

- The owner plans on the design sheet. Ideas and discussion come first; write a prompt or build only when asked.
- Their style rules (the "Never" list above) apply to every screen, page and piece of copy.
- All example cafés, communities and people in designs are invented. Never attach made-up ratings to real Lahore businesses, and never commit real customer or café data to this repo.
- **One exception, the test database (D105):** it holds real Lahore cafés and communities by name and place, with invented people, ratings, reviews, visits and events, so the test build feels like the real app. Its limits:
  - test builds and the test database only, never production;
  - never in this repo: the list stays outside it, and the repo holds only the loader;
  - never in anything public, such as store screenshots or the promo video;
  - a "Sample data" mark shows in the app wherever they appear, and no preview update shows real names without it.

## Keeping this repo current

Several sessions and people work from this repo over time, so the record has to stay true and any fresh session must be able to pick up from the repo alone. Since 18 Dec 2026 the work is run by one project manager (PM) session at a time, with no manager and no worker sessions beside it (D96); its helpers run inside it (D134).

### The PM

- **One session.** No worker sessions and no parallel sessions; only helpers inside the PM's own session. Starting any session needs the owner's word.
- **Few steps.** Every step re-reads the whole context, so the number of steps drives the cost. Batch commands, do not read code or pictures yourself, and do not watch CI: check once about five minutes after a push.
- **Helpers.** A job goes to a helper inside the PM's session (the Agent tool) with a short brief: only the relevant files, the owner's words and what done looks like. Opus for server logic and for connecting real data, Sonnet for set-up and scripts; not Fable, because many Fable helpers at once use up the owner's 5-hour limit (D136).
- **How many (D134, changed by D138):** three or four at a time, on jobs that do not depend on each other. Each has its own worktree, and its own files, database functions and migration numbers named in the brief. The one emulator is used in turn, heavy checks on the laptop queue one at a time, and full test runs go to CI. If two jobs in a row fail their checks, stop and report. The PM hands over to a fresh PM when its steps get heavy, without asking again.
- **The owner judges batches on the phone (D102).** Each job ends in one pull request and one preview update (`docs/PREVIEWS.md`). Once the emulator on the owner's laptop is set up, a helper runs the scripted tap-through of every flow after each job and looks at a picture only when a step fails. The owner judges batches of jobs on their phone, not single jobs, for what the emulator cannot show: smoothness, haptics, camera scanning and real codes. Anything they dislike becomes a fix job. The PM merges a single job itself when its checks are green and its tap-through passes (D103); a job with no tap-through needs the owner's word. Never say a screen matches the design from computer pictures alone. Records-only pull requests the PM merges itself on green checks.
- **Measure.** After each job, measure its tokens from the session logs and tell the owner the figure.
- **Replies to the owner:** short and plain, their exact question answered first, ending with the question in the message itself.
- **Hand over** when the PM's own steps pass about 150,000 tokens each: tell the owner, make `docs/STATUS.md` and a `docs/SESSIONS.md` handover entry current, and offer a fresh PM that starts from the repo.
- **A job is briefed, reviewed, accepted or rejected:** update "Current task" in `docs/STATUS.md`.
- **A decision is made or changed:** update `docs/DECISIONS.md`, and this file or the build spec if a rule changes.
- **A job is merged:** record it in `docs/STATUS.md`.
- **A milestone exit check passes:** tick it in `docs/MILESTONES.md` with the date.

### Helpers

- **Branch:** a branch named after the job, for example `n9a-fixes`. Never commit to `main`. Push the branch and open a pull request; never merge it.
- **Work cheaply:** batch the reading, group the edits, run type check, lint and only the relevant tests once at the end, take no screenshots unless something is broken, and check CI once about five minutes after the push.
- **Report** to the PM in under ten lines: what was done, what is left, what blocks you. Details go in the pull request.
- **Record:** in the text of the pull request, what was done, what is left and where it stopped. The PM writes `docs/SESSIONS.md`: an entry on a branch makes every other open pull request clash (D138).
- **Four failures, then stop (D106):** when one tap-through flow or one test has failed four times, stop working on it. Do not weaken or remove the check. Note the flow and step, what the screen showed and what you tried, finish the rest of the job, and say so in the report. The owner looks at it before anyone fixes it.
- **Hands off:** do not edit `docs/STATUS.md`, `docs/MILESTONES.md` or `docs/DECISIONS.md`. If a decision is needed or a doc is wrong, say so in the pull request.

### Anyone
- **The design sheet changes:** copy its changed `project/` files into `design/canvas/` and its data into `design/source/`, run `node design/source/boards.mjs`, refresh `design/images/`, and note the version in `design/README.md`. Then compare the sheet with the design rules here and update the rules in the same commit before the next task starts.
- **A rule changes:** change it here and in `spec/index.html` in the same commit, so they never disagree.
- Move anything superseded into `archive/` with a line in `archive/README.md`; do not delete history.
