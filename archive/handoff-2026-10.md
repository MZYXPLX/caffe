# Caffe: project handoff

Last updated: 6 Oct 2026. This file records everything decided, proposed and still open, so a new session can pick up exactly where the last one stopped. Read it top to bottom before doing anything.

## 0. Where we are right now

- **Current step (29 Oct 2026):** the user chose their own neon isometric aesthetic (section 7) for the whole app and shared a second screen (the expanded cafe sheet, section 10). Claude wrote a full-app prompt in that aesthetic (section 10). Nothing has been built or published by Claude.
- **Superseded:** the 8 proposed changes in section 7.3 were never answered. The full-app prompt keeps the user's aesthetic and vocabulary, and applies only the fixes the user's own rules require (section 10.3).
- **Next step:** review the result. The user ran the full-app prompt in Claude Design, and the result is the Design canvas **"Caffe app design"**: https://claude.ai/artifact/B4hXrP5aoYevBfoXSZATru (29 Oct 2026, shared with anyone who has the link).
  - **Pages:**
    - **Design system:** tokens, components, map kit, hut, tab bar, QR, map scene.
    - **Customer screens:** all 11 sections from the prompt with their states, 39 artboards.
    - **Staff mode:** 6 artboards.
    - **Map guide.**
  - **Not yet done:** Claude has not reviewed the screens' content.
  - **Unidentified:** another artifact, "CafeXP" (https://claude.ai/artifact/TnAQHMAPHqDt6dmQs7coKP), was updated the same day. It has not been opened.
  - **Open:** the assumptions listed in section 10.3 are still unconfirmed.
- **Promo video (30 Oct 2026):** a 24-second vertical promo made with the user's render engine at `C:\Claude Shenanigans\Render Engine`.
  - **The engine:** a deterministic canvas engine that captures frames in headless Chrome and encodes them with ffmpeg. It has spring-only animation, a synthesized soundtrack and a frame-by-frame quality check. The commands are `npm run render -- --scene caffe` and `npm run qa -- --scene caffe`.
  - **Files:** the scene is in `scenes/caffe/` (index.html, scene.js, timeline.js). The output is `out/caffe.mp4`, and the quality report is `out/qa/caffe.html`. The QA result is PASS: all 720 frames score 8 or more out of 10, with a mean of 9.8. Audio is -14 LUFS.
  - **Shots (8 bars at 80 BPM, 3 s each):**
    1. Bars 1 and 2: the map builds, with the title "Lahore's cafés, on one map."
    2. Bar 3: route to Grove Coffee ("4 minutes away.").
    3. Bar 4: the café sheet with "Check in at Grove".
    4. Bar 5: punch card, 6 punches and a bingo row (pink).
    5. Bar 6: ranking, a verified review and "#2 in Gulberg" (cyan).
    6. Bar 7: the Club leaderboard, with your row climbing to #46 (lime).
    7. Bar 8: "Caffe" end card.
  - **Fonts:** Lora (added as `@fontsource/lora`) and Archivo.
- **How the user wants to work:**
  - Ideas and discussion first. Write a prompt only when asked; the user once said "DON'T WRITE A PROMPT YET, GIVE ME DESIGN IDEAS".
  - The user builds designs in Claude Design. Claude's job is to give design ideas, feedback and paste-ready prompts. Do not build or publish designs yourself unless asked; the user stopped that twice.
  - Focus on one screen at a time. The rest of the design will be derived from the home screen.

## 1. The product

- **Name:** Caffe (working name, the user's choice). An earlier working name, "Kaafi", is dropped.
- **Language:** English only. There is no Urdu version, so no Urdu fonts, right-to-left rules or Urdu wordmark.
- **What it is:** a mobile app for cafe culture in Lahore, Pakistan.
- **Launch city:** Lahore.
- **Platform:** phones first. The market is mostly Android, plus iOS, and many users have mid-range Android phones.

### Phase 1 features (decided by the user)

1. **Cafe loyalty.** Every partner cafe has its own separate loyalty program, a stamp card such as "buy 9, get the 10th free". Stamps belong to one cafe and are redeemed only there.
2. **Cafe ranking** based on user reviews. Proposed: only verified visitors can review, and cafes are ranked within their neighbourhood and the city.
3. **User leaderboard** of points earned from coffees or from completing challenges. These points are separate from, but sit alongside, each cafe's loyalty stamps.

### Facts the user confirmed

- All cafes are onboarded one by one by the team in Phase 1 (no self-serve sign-up).
- Users are added by the cafes when the cafe offers them the loyalty program at the counter.

## 2. Product and technical plan (Claude's proposals; mostly not confirmed by the user)

### Core mechanism: one verified visit feeds everything

1. The customer shows a rotating QR code in the app (a 30-second, TOTP-style code, so screenshots go stale and it works without signal).
2. The barista scans it in staff mode on the counter phone, sets the number of drinks and confirms. That is two taps.
3. The server records one verified visit, and that visit:
   - adds stamps to that cafe's card;
   - adds XP to the user's global balance;
   - updates challenge progress;
   - unlocks reviewing that cafe, for 30 days.

Staff scan the customer (not the reverse) so every point is witnessed and no POS integration is needed.

### Customer onboarding flow (derived from the user's answer)

1. Staff enter the customer's mobile number (+92) when offering the card.
2. The customer gets an SMS link and signs in with a one-time code.
3. Their card is already waiting.

### Two currencies, kept apart

- **Stamps** are per cafe and redeemable at that cafe only. Each cafe sets its own rules.
- **XP** is global and is status only. It is never redeemable, so the platform never owes anyone anything.
- **Never call either one "points" in the UI.**
- Claude suggested awarding XP per visit rather than per coffee (with daily caps and a bonus for a first visit to a new cafe), to avoid a "who spends most" leaderboard. **Not confirmed; the user's original wording was "points from coffees".**

### Rankings (proposed)

- Bayesian average with recency weighting.
- Minimum 5 reviews to be ranked; "New" before that.
- One review per person per cafe.
- Sub-ratings for coffee, atmosphere and service.
- Cafes can reply to and report reviews, never delete them.
- Rank is never for sale.

### Leaderboard (proposed)

- Monthly seasons, scoped to the city.
- Show the user's own position and the people around them, not only the top 10.
- Opt-out for privacy.

### Challenges (proposed)

- Built from templates: visit N cafes, visit N neighbourhoods, write N reviews, morning visits, a trail of specific cafes.
- Never conditioned on review sentiment (FTC 2024 review rule) and never reward spending.

### Trust and safety (proposed)

- Staff can't earn at, or review, their own cafe.
- Caps on stamps per scan and on XP-earning visits per day.
- Anomaly flags.
- No live check-in feed; visit history is location data.

### Tech stack (proposed, never confirmed)

- React Native with Expo (one app with customer and staff modes).
- Next.js for an owner dashboard and admin.
- Supabase (Postgres, PostGIS, auth, storage).
- Server-side transactions for all point changes.
- Data model sketch: organizations, cafes, cafe_staff, loyalty_programs, visits, stamp_ledger, xp_ledger, reviews, cafe_scores, challenges, challenge_progress, season_totals. Loyalty belongs to the organisation (brand), not the location.

### Build order (proposed)

| Step | What |
|---|---|
| M0 | Foundations |
| M1 | Loyalty, then a first store release |
| Pilot | With 3 to 5 cafes |
| M2 | Discovery and reviews |
| M3 | XP and challenges |
| M4 | Launch |

Roughly 3 to 4 months for one developer.

### Still unanswered from the planning stage

- Team size and preferred tech stack.
- Whether cafes pay at launch (Claude recommended free for the first cohort).
- Whether only partner cafes are ranked (Claude recommended partner-only).

## 3. User's design rules (apply to everything)

From the user's "no vibe-coded look" rules.

**Never use:**
- purple gradients;
- pill-shaped buttons;
- emoji as icons;
- em dashes in copy;
- over-the-top scroll animations;
- cursor animations;
- fake reviews, testimonials, metrics or customer counters;
- vague hero text;
- AI-slop stock photos;
- AI-slop copy.

**Pre-launch checklist:** custom domain, favicon, "Made with AI" tag removed, privacy policy, terms and conditions.

**Make no mistakes:** double-check typos, placeholder text and consistency.

**Claude's own additions, used in all briefs so far:**
- No real Lahore businesses next to made-up ratings.
- No religious symbols or sacred calligraphy as decoration.
- No pure white screens or pure black text.
- No Inter, Roboto or Space Grotesk.
- No cards with a coloured stripe down one side.

**Copy style:**
- British spelling (neighbourhood, colour), as Pakistani English does.
- Sentence case and digits for numbers.
- No exclamation marks, hype or game slang.
- Use the words: stamps, card, reward, code, XP, challenge.
- Formats: +92 300 1234567, Rs 650, 31 Oct, 2 am, 1.2 km.
- Use real Lahore neighbourhood names: Gulberg III, DHA Phase 5, Model Town, Johar Town, Walled City, Garden Town, Cantt.

**The user's stated feel (from the sketch phase):** "easy on the eyes", earthy colours, handcrafted. Claude has been treating "easy on the eyes" as still wanted.

## 4. Colour (decided: the user's palette)

User's palette, from coolors.co/da2c38-226f54-87c38f-f4f0bb-43291f:

| Name | Hex | Agreed role |
|---|---|---|
| Cherry | #DA2C38 | Stamps and rewards only |
| Leaf | #226F54 | XP, leaderboard; also the staff mode band |
| Pista | #87C38F | XP in the dark theme; greenery |
| Malai | #F4F0BB | Paper (background) by day, text by night |
| Roast | #43291F | Text by day, background by night |

### Meaning system (proposed, used in every brief)

| Thing | Colour | Mark |
|---|---|---|
| Cafe loyalty | Cherry | Stamp |
| City leaderboard | Leaf (pista at night) | Leaf |
| Cafe rank | Plain ink, outlined | Rosette |

- Buttons are ink (Roast fill, Malai text), not colour.
- Danger is a deeper cherry. There is no green success and no amber warning.
- Always pair colour with a mark and a word: cherry and leaf are similar in lightness and a red/green pair, so colour alone is unsafe for colour-blind users.

### Role tokens (contrast-checked by script: 0 failures)

All text pairs reach at least 4.5:1, and marks and control edges at least 3:1, in both themes.

| Token | Light | Dark |
|---|---|---|
| canvas | #F4F0BB | #2A1A14 |
| surface | #FBF8E4 | #43291F |
| surface-raised | #FEFCF0 | #4F3227 |
| surface-sunken | #EAE4A6 | #22140F |
| line | #CFC48F | #6A4D3D |
| line-strong | #8A7A5E | #A08A73 |
| ink | #43291F | #F4F0BB |
| ink-muted | #6B5444 | #CFC6A0 |
| primary | #43291F | #F4F0BB |
| primary-pressed | #2E1C15 | #E2DC9F |
| on-primary | #F4F0BB | #43291F |
| stamp | #DA2C38 | #EE5A62 |
| stamp-text | #B01E2A | #F7868B |
| stamp-soft | #F6D5C4 | #5C2A26 |
| on-stamp | #FFFBF0 | #2A1A14 |
| xp | #226F54 | #87C38F |
| xp-soft | #D7E8C8 | #2C4A34 |
| on-xp | #F4F0BB | #2A1A14 |
| danger | #B01E2A | #F7868B |
| danger-soft | #F6D5C4 | #5C2A26 |
| on-danger | #FFFBF0 | #2A1A14 |
| focus | #43291F | #F4F0BB |
| staff-band | #226F54 | #226F54 |
| on-staff-band | #F4F0BB | #F4F0BB |
| qr-ground | #FFFFFF | #FFFFFF |
| qr-ink | #43291F | #43291F |

The QR code is always dark on white, in both themes, with a quiet zone of 4 modules.

## 5. Design directions explored (history, newest last)

| # | Direction | Status |
|---|---|---|
| 1 | Lahore kashi tilework (cobalt, turquoise, ochre; square tiles) | Dropped when the user supplied their own palette. |
| 2 | Sketchbook / handcrafted (Shantell Sans, wobbly pen-drawn edges, rubber-stamp marks, paper grain) | Dropped for pixel art. |
| 3 | Pixel art (Pixelify Sans, Pixelarticons, 2px art-pixel grid, notched corners, 16-colour sprite palette) | A full design system brief was written. Then the user asked for alternatives. |
| 4 | Seven alternative styles for the home screen | One paste-ready prompt written per style (section 6). |
| 5 | The user's own neon isometric map (section 7) | **Current candidate.** |

### Details of direction 2 (sketchbook)

- Fonts: Shantell Sans (INFM axis 25 to 50, BNCE 0) with Atkinson Hyperlegible Next.
- Hand-drawn edges via uneven radii, for example `255px 25px 225px 25px / 25px 225px 25px 255px`.
- A hard offset shadow of 2px 3px in ink.

### Details of direction 3 (pixel art)

- Pixelify Sans at 16, 24, 32 or 40px only; Atkinson Hyperlegible Next for body text.
- Pixelarticons (MIT licence).
- One art pixel = 2px. One-step notched corners on controls, two-step on cards. Hard 2px drop shadow.
- Sprite palette of 16 colours: Malai, Paper #FBF8E4, Sand #EAE4A6, Straw #CFC48F, Taupe #8A7A5E, Bark #6B5444, Roast, Espresso #2A1A14, Cherry, Cherry deep #B01E2A, Rose #EE5A62, Blush #F6D5C4, Leaf, Pista, Mint #D7E8C8, White.
- Sprites: stamp cup, reward cup, XP leaf, rank rosette, star, selection arrow, impact burst, sparkle, storefront placeholder.
- Motion: frame swaps at 12 fps.
- The tab was labelled "Leaders" because "Leaderboard" doesn't fit at 16px.

### Fonts verified on Google Fonts

- Atkinson Hyperlegible Next
- Shantell Sans (wght, BNCE, INFM)
- Pixelify Sans
- Gabarito
- Familjen Grotesk
- Hanken Grotesk
- Playpen Sans
- Silkscreen
- VT323
- Jersey 10
- Tiny5
- Material Symbols Sharp and Rounded

## 6. Home screen concept 1: the curved road (user's idea)

The user's original concept, refined in conversation:
- An unnamed curved road going off into the distance, with cafes as artistic huts on either side.
- Only **2 huts are interactive at a time** (the near pair, one on each side). **2 more sit on the horizon** as a preview.
- **One scroll = the next 2 cafes.** The far pair comes forward, and a new pair appears on the horizon.
- Tapping a near hut opens a **bubble preview** of that cafe. From there the user can open the cafe's full details.

### Spec used in the seven style prompts

**Layout (portrait, 390 × 844):**
- A thin top bar: search, filter, list toggle.
- Sky in the top third.
- The road curving to the horizon.
- The near pair in the lower half.
- 1 or 2 props per side.
- A counter, for example "Cafes 3 and 4 of 18".
- A tab bar: Cards, Explore, Leaderboard, Profile.

**Behaviour:**
- Swipe up moves forward; swipe down moves back.
- The road curves the other way on each step.

**Bubble contents:**
- name;
- "4.6 (128)";
- "#2 in Gulberg";
- "1.2 km · Open until 2 am";
- "7 of 9 stamps";
- buttons "Open cafe" and "Directions".

**Hut status markers:**
- a cherry flag with "7/9" where the user holds a card;
- a sparkle on the flag when a reward is ready;
- a rosette banner for the top 3;
- a "New" board;
- shutters down when closed.

Huts are built from a shared kit, on equal plots. A bigger hut must never suggest a paid placement.

**Frames to show:**
1. The road at rest.
2. The bubble open.
3. A storyboard of the transition.
4. Night.

**Example cafes (all invented):**
- Near pair: Barsati Coffee Room (left; has a card, 7/9) and Chaubara Roasters (right; top 3).
- Far pair: Sunday Chai House and Kothi Nine Coffee.

**The 7 styles, with fonts:**

| Style | Fonts | Transition |
|---|---|---|
| Pop-up book, with truck-art signs | Young Serif | Huts fold and unfold like a pop-up book |
| Hand-painted gouache storybook | Gloock | Layered parallax |
| Low-poly 3D | Gabarito | Camera moves along the road |
| Toy diorama with tilt-shift | Fredoka | — |
| Flat vector | Familjen Grotesk | — |
| Ink and watercolour sketch | Shantell Sans | Huts draw themselves in |
| Pixel art | Pixelify Sans | 4-frame sprite swap |

All seven use Atkinson Hyperlegible Next for body text.

Claude recommended the pop-up book with truck-art signs.

**Open questions from this concept, never answered:**
- Order of cafes on the road: by distance, rank or neighbourhood?
- Left/right pairing rule.
- Should tapping the horizon pair step forward?

## 7. Home screen concept 2: the user's own mockup (current)

### 7.1 What the mockup shows ("Explore, neon cafe map", iPhone frame)

- **Header:** a cup icon with "Explore cafés" and a bell icon.
- **Headline:** large serif text "Find your kind of coffee.", with the subline "Eastside neighborhood · 3 café clubs nearby".
- **Filter chips:** "Open now" (white, active) and "Loyalty clubs". A locate button sits on the right.
- **Map:**
  - A dark isometric grid map with three cafes as glowing translucent isometric cube huts, each with a cup icon on top. Each hut has its own neon colour: pink "Grove Coffee" (selected, with a dashed ring under it), cyan "Juniper · 7 min", lime "Nightjar · 12 min".
  - A pink dashed walking route runs from a "YOU ARE HERE" dot to Grove Coffee.
- **Bottom sheet (preview):** "Grove Coffee", "4 min walk · Open until 18:00 · 6-punch club", and a pink "Swipe up to get to know this café". It has a handle and a chevron.
- **Tab bar:** Home, Explore (active, orange-red), Wallet, Club.

### 7.2 What works (Claude's review)

- It's a usable map: several cafes at once, with positions that mean something.
- The huts concept survives.
- The route and walk time are the most useful facts for choosing a cafe.
- The bottom sheet is a better preview than a bubble: thumb-reachable, never covers huts, and swipe up opens details.
- Selection is clear.
- The dark night look suits Lahore's late cafe hours.

### 7.3 Changes Claude proposed (awaiting the user's decision)

1. Use the user's palette, not neon: Roast ground, Malai grid lines and labels, Cherry only for stamps.
2. Huts all share one material. Meaning comes from markers (stamp flag "7/9", rosette for top 3, dark windows when closed). Only the selected hut is highlighted.
3. Square off the pill-shaped chips and labels; the user's own rules ban pills.
4. Drop the big headline or shrink it to one line, so the map gets the space.
5. In the sheet, add the rating and rank ("4.6 (128) · #2 in Gulberg"), and show "7 of 9 stamps" instead of "6-punch club".
6. Settle the vocabulary. The mock says punch, club, Loyalty clubs and Wallet; Claude recommends stamps and cards, and avoiding "club", which suggests a paid membership.
7. Use Lahore neighbourhoods instead of "Eastside", British spelling, and 12-hour times ("Open until 6 pm").
8. Tab bar: Home and Explore overlap, and there's no leaderboard. Suggested tabs: Cards, Explore, Leaderboard, Profile, with this map as Explore (or Home).

### 7.4 Open questions for the user

1. Does this map replace the road, or is it a second view? Claude suggested the map as main, with the road possibly later as a "stroll" mode.
2. Is the map real geography or a stylised layout? This matters for whether routes and walk times match real streets.
3. How will it handle 20 or more cafes: zoom, clustering, or nearest 5 to 8 plus "see more"?

## 8. Artifacts and files

- **"Kaafi Design System"** (claude.ai artifact, private, **empty**, never filled): https://claude.ai/artifact/9zvj4BZv31X6dE6b7p5hvg
  - Claude offered to delete it; the user hasn't answered.
  - When Claude Design asked which design system to use, the advice was: use neither, just the palette and fonts in the brief.
- **"Design System"**: a separate, older artifact on the user's account. It is unrelated, and Claude never opened it.
- **Local files** (in the temporary session folder, which may be gone; not needed):
  - `kaafi-design-system/project/tokens.json`: the role tokens above, with sketch-direction type, shapes and strokes.
  - `kaafi-design-system/project/assets/Glyphs/`: stamp, leaf, rosette and scribble SVGs from the sketch direction.

## 9. Prompts already given to the user (not repeated here in full)

1. A full design-system brief, sketch direction ("Kaafi").
2. A full design-system brief, pixel-art direction ("Kaafi", then updated to "Caffe" with Urdu removed). Its sections:
   1. Product
   2. Feeling
   3. Colour
   4. Type
   5. Pixel grid
   6. Sprites
   7. Motion
   8. Words
   9. Accessibility
   10. 13 components
   11. Example content
   12. Never list
   13. Final checks
3. Seven home-screen prompts, one per style (section 6).

**The 13 components** used in the design-system briefs (with the content in section 6 for the road):
- Button
- Badge
- Avatar
- PhoneField (+92)
- CodeField (6 digits)
- StampCard (two rows; columns = (stamps + 1) / 2, rounded up; the last slot is the reward)
- PassCode (QR, 30-second refresh)
- StaffScan (staff band, drinks stepper, "Add 2 stamps")
- CafeCard
- ReviewCard
- Leaderboard
- ChallengeCard
- TabBar

**Example people (invented):** Ayesha Rana, Bilal Ahmed, Hira Javed, Zainab Qureshi, Hamza Butt, Mahnoor Sheikh, Usman Tariq, Fatima Malik, Saad Chaudhry.

**Example leaderboard:**

| Rank | Name | XP |
|---|---|---|
| 1 | Hamza Butt | 2,480 |
| 2 | Mahnoor Sheikh | 2,315 |
| 3 | Usman Tariq | 2,190 |
| 46 | Fatima Malik | 920 |
| 47 | Ayesha Rana (you) | 890 |
| 48 | Saad Chaudhry | 875 |

**Example review:** "The flat white is consistent and the upstairs room stays quiet until about 9. It gets loud after that, so come early if you need to work."

**Example reply:** "Thank you, Zainab. We have added more plug points upstairs this month."

## 10. Whole app in the user's neon aesthetic (current, 29 Oct 2026)

### 10.1 The user's second screen: the expanded cafe sheet

The sheet is pulled up over the map. Top to bottom:
- A grab handle and the hint "Swipe down to return to the map".
- A cafe interior photo, which looks like stock or AI imagery.
- "Grove Coffee" in serif, with a green-teal "OPEN" chip.
- The description "Your cozy corner for slow mornings, single-origin coffee and a really good oat flat white."
- "18 Willow Lane · 4 min walk", with a pink pin icon.
- "Today 07:30–18:00", with a pink clock icon.
- A rules box:
  - in pink: "6 punches = 1 standard drink";
  - then: "Bingo: complete any row of 3 for another free drink. Grove sets its rewards; extras cost more."
- A full-width burnt-orange button, "Check in at Grove", with a scan icon.

The tab bar is unchanged: Home, Explore (active), Wallet, Club.

**New information from the user's screens:**
- The loyalty vocabulary is now punches, punch card, cafe clubs, Wallet and Check in. This replaces "stamps".
- Loyalty can include bingo rows, and each cafe sets its own rewards.

### 10.2 Colours sampled from the screenshots

| Use | Hex |
|---|---|
| Background | #090C10 |
| Surface (cards, sheets) | #161C22 |
| Inner boxes | #242C31 |
| Lines | #384048 |
| Map tiles | #141E26 |
| Pink | #FF7ABF |
| Cyan | #74E4DF |
| Lime | #DAF77F |
| Action (button, active tab) | #BD4B2D, white text 5.0:1 |
| Open chip | #61B8B2 on #29342D |

The muted text in the mockups (#5B646D to #66737D on #161C22) is about 3.5:1, which fails contrast. The prompt lightens it to #8B96A0 (about 5.7:1).

### 10.3 Assumptions and fixes in the full-app prompt (user to confirm)

**Assumptions:**
- **Check in** shows the customer's rotating QR code, which the barista scans, keeping staff verification.
- **Club tab** is the city leaderboard and challenges; a cafe's loyalty programme is its "club" and lives in Wallet.
- **Hut colours mean something:** pink = you hold a card there, lime = counts toward an active challenge, cyan = any other cafe.
- **Profile** is reached from an avatar on Home.

**Fixes the user's own rules require:**
- **Shapes:** pill shapes become rounded rectangles (buttons 16px radius, chips and labels 10px).
- **Photos:** become marked placeholders.
- **Content:** Lahore names replace "Eastside" and "Willow Lane".
- **Writing style:** British spelling, 12-hour times, no em dashes.

**Body font:** Atkinson Hyperlegible Next. Headings stay serif (Lora or the closest match to the screenshots).

**Colour:** the prompt uses the neon colours from the screenshots, not the Coolors palette in section 4.

The full prompt was given to the user in chat on 29 Oct 2026. It is structured as:
1. Product.
2. Aesthetic: colours, glow, type, shape, map rules, icons, motion.
3. Words.
4. Customer screens 1 to 11.
5. Staff screens 12 to 15.
6. Components.
7. Example content.
8. Never.
9. Checks.

It asks for both screenshots to be attached.
