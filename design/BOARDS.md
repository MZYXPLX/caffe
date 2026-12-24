# Boards

Every board on the approved design sheet, by number, with its note. Written by `design/source/boards.mjs` from `design/source/sheetdata.json`: do not edit by hand.

- **build**: approved and safe to build. **wait**: later work, not part of this build; do not build it. **guide**: rules, not a screen.
- **proposed**: a board new since 19 Dec 2026 (tagged "New screen" on the sheet). **changed**: an older board changed since then (tagged "Changed"). `docs/MILESTONES.md` says which job builds them. The questions on board 1.4 are defaults: ask the owner before building on one.
- **off**: switched off (tagged "Switched off"). It is not in the app and no live screen leads to it. It keeps its number as a record: do not build it.
- Layout, copy and colours are in `design/canvas/<File>.dc.html`; a picture is in `design/images/<File>.webp`.
- "(Proposed)" lines are built as written and may change.
- Old numbers are the ones used before 17 Dec 2026, in the session log and on `/preview`.

## 1 Start here

- 

### 1.1 How to read this sheet

`StartHere` · guide

### 1.2 The main journeys, screen by screen

`Journeys` · guide

### 1.3 Every screen state, with its number and status

`AllScreens` · guide

### 1.4 Questions and decisions

`OpenQuestions` · guide

### 1.5 Where the build stands

`BuildStatus` · guide

## 2 Colour, type and copy

The few values every screen is built from. If a colour, size or word is not on this page, it does not belong in the app.

Who uses it: Anyone who designs or builds a screen.

- Pink is punch cards and rewards, cyan is XP and challenges, white is cafés and ratings. No other accent colours.
- One burgundy button on a screen at most.
- Never show meaning by colour alone. There is always a word, a number or a shape too.

### 2.1 Colour

`TokenColour` · changed

### 2.2 Type

`TokenType` · guide

### 2.3 Space, corners and edges

`TokenShape` · guide

### 2.4 Words and formats

`TokenCopy` · changed

### 2.5 Logo

`TokenLogo` · proposed

## 3 Shared parts

Pieces that appear on many screens. Change one here and it changes everywhere.

Who uses it: Builders. Each part is one component in the app.

- Build each part once and reuse it.
- Every part has a normal, pressed, focused and off state where it can be tapped.
- Tap areas are at least 48 px, and 56 px on the counter phone.

### 3.1 Buttons, chips, fields, rows and cards

`Components` · changed

### 3.2 Tab bar

`TabBar` · changed

- Rules:
  - Hangouts took the place of the Wallet tab on 19 December 2026. The wallet is now the ticket in the top bar, see 3.13.
  - The Hangouts icon is two speech bubbles. The owner picked it on 19 December 2026; the three options are kept on 3.12.
  - Every screen that draws the tab bar shows the new one. Only the screens whose own layout changed are tagged Changed.

### 3.3 Leaderboard switch

`LeaderboardSwitch` · build

- When: Switches between People, Communities and Challenges. Swaps the content in place, with no page movement.

### 3.4 Punch card cups, card size

`PunchCups` · build

- When: One cup per slot, 6 to 12. Full and grey until punched, empty and pink once punched. The next cup is white with a ring. Cups never name a drink.

### 3.5 Punch card cups, small row

`MiniPunchRow` · build

- When: The same card at 14 px cups, for lists. The pink words after it carry the same meaning for anyone who cannot see the cups well.

### 3.6 Community mark

`CommunityMark` · build

- When: A community is its own mark inside a white ring. Until it sends one, its initials show in Lora.

### 3.7 Event button

`EventAction` · build

- When: One place that holds all seven states of joining an event. See 12.7 The seven states of the event button for each state.

### 3.8 Check-in code

`QR` · build

- When: Black on white so any camera reads it. Never tinted, never with a logo in the middle.

### 3.9 Café icon

`CafeIcon` · build

- When: The café as it looks on the map, used in lists, cards and headers at any size. It takes the café, its building, its colour and its status.

### 3.10 Street behind the top of a screen

`BlockTop` · build

- When: A faded piece of the map behind the header. It scrolls away with the page and never sits behind body text.

### 3.11 Map behind the café sheet

`SheetMap` · changed

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar.

### 3.12 Hangouts tab icon: speech bubbles picked

`TabIconOptions` · proposed

- Rules:
  - Build A only.

### 3.13 Top bar: ticket and bell

`TopBar` · proposed

- What changed: Changed 24 December 2026: the Commotion mark takes the place of the folded map beside "Explore cafés".
- On it:
  - Ticket: Lucide "ticket" style, 22 px in a 48 px tap target, in white like the bell
  - Reward ready: a small pink dot on the ticket
  - The bell, as before
- Taps:
  - Ticket: 10.1 All punch cards, opened as a page
  - Bell: 7.8 Notifications
- Rules:
  - No screen has more than three icons on the right. On the Explore map the list button is not in the bar: it sits on the map, top right, so the bar holds only the ticket and the bell.
  - It shows on Home, the map and the list in Explore, Communities, Hangouts and the three Leaderboard views, and on their offline and loading versions.
  - Spoken label: "Wallet", or "Wallet, reward ready".
  - Pink already means cards and rewards, so the dot needs no new rule.
  - On the other boards the dot is drawn only on Home, 7.1. In the app it shows on every one of these screens while a reward is ready.
  - (Proposed) At the largest text the title grows to 150%. The mark beside it stays, and the icons on the right keep their 48 px each.
- Odd cases:
  - A title still too long, such as on a small phone in another language later: it ends in three dots. The icons never shrink or hide.

## 4 Café icons

How a café looks on the map: eight buildings, six colours, and what is added to the building when something is going on.

Who uses it: The Commotion team picks a building and colour when a café is added. The owner can change both later, see 14.8.

- The building carries the café's own colour. The cup sign, the name label and the ring carry the meaning: pink where you hold a card, cyan where the café counts toward your challenge, white for the rest.
- A café always has a colour, from the day it is added.
- What is going on is drawn into the scene, never stuck on as a badge.
- Two additions at most on one café.

### 4.1 Eight buildings in six colours

`CafeColours` · build

- When: All 48 looks. Two cafés next to each other should not share both building and colour, so the team picks a free pair when adding a café. Two cafés on one street may look the same. The team avoids it when adding a café, but an owner can pick any pair.

### 4.2 Your card, other cafés, challenge, focus, closed

`CafeStatus` · build

- When: Status changes only the cup sign, label and ring. The building keeps its colour. Closed dims the whole café and turns its lights off.

### 4.3 Every addition, on the eight buildings

`IconMods` · build

- When: When more than two are true, the first two on this list win: reward ready, event tonight, closing soon, busy now, top rated, popular, new. Busy: 10 check-ins or more in the last hour. Popular: top 3 in the neighbourhood by check-ins this month. Top rated: top 3 in the neighbourhood by score, with at least 5 reviews. New: the first 30 days. Popular and top rated show only where there are 10 or more cafés.

### 4.4 On the map, near the front

`IconModsScene` · changed

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar.

### 4.5 On the map, further up

`IconModsSceneUp` · changed

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar.

## 5 Explore map

The first thing most people see. It answers one question: which café is near me, and is it worth going now?

Who uses it: Customers.

- The map scrolls up only. No sideways pan, pinch, zoom or turning.
- One café per row, nearest at the front. Every café icon is 96 px, whatever its distance.
- Only the café at the front is in focus: ring, filled label and the card.
- An event tonight shows its community's mark at full strength, with no filter on. Events later this week show only with Events on, at half strength.
- Streets and buildings stay darker and lower than any café.

### 5.1 Map: nearest café in focus

`LitBlock` · changed · old number L1

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar.
- When: You open Explore with location on.
- On it:
  - Top bar with the neighbourhood and how many cafés are near
  - Filters: Open now, My cards, Events
  - The nearest café at the front, with its ring and name
  - Further cafés behind it at 50%, with walk times
  - A card for the café in focus: walk time, hours, its place in the order
  - Margin Notes' mark over Juniper, because its event is tonight
- Taps:
  - The café in focus, or its card: 5.3 Map: café sheet at peek
  - Any other café: comes to the front, see 5.2
  - Swipe the card up: 8.6 Full café page
  - List icon: 8.7 Ranked list
  - A filter: 5.4, 5.5 or 5.6
  - Locate button: back to the nearest café
- Rules:
  - Order is by walking time, worked out from your location.
  - One swipe moves one café. A fast flick can pass three.
- Odd cases:
  - (Proposed) Fewer than 4 cafés near you: the map still shows them, then simply ends.
  - Screen reader: each café says its name, your card, walk time and hours. Next café and Previous café are actions.
- For the builder: the street is one drawing that moves with the cafés. Keep it in layers (ground, streets, buildings, cafés, labels) so cars and people can be added between streets and buildings later. See 5.13.

### 5.2 Map: another café brought to the front

`LitBlockSelected` · changed · old number L2

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar.
- When: You scrolled up, or tapped a café further away.
- On it:
  - Lantern at the front with a pink border on its card
  - Reward ready in pink
  - The sparkle over its sign, because a reward is waiting
  - Grove Coffee has moved off the bottom
- Taps:
  - The card: 5.3 Map: café sheet at peek
  - Drag up: back toward the nearest café
- Rules:
  - The card's accent is pink when you hold a card there, and white when you do not.
- Odd cases:
  - Past the first or last café the map stretches a little and springs back.

### 5.3 Map: café sheet at peek

`LitBlockSheet` · changed · old number L3

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar.
- When: You tapped the café in focus or its card.
- On it:
  - The sheet over about 40% of the screen
  - Name, Open, rating and rank, hours, your card
  - The café itself, still in view above the sheet
  - One burgundy button: Route or Check in
- Taps:
  - Swipe up: 8.6 Full café page
  - Route in Google Maps: opens Google Maps with walking directions
  - Tap the map or swipe down: 5.1 Map: nearest café in focus
- Rules:
  - Within 150 m of the café the button is Check in. Further away it is Route.
  - Commotion never draws a route itself.
- Odd cases:
  - Google Maps is not installed: the route opens in the browser.
- For the builder: All versions of this sheet (closing soon, closed, new, you are here) are on page 8.

### 5.4 My cards on

`LitBlockMyCards` · changed · old number L4

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar.
- When: You turned on My cards.
- On it:
  - Only cafés where you hold a punch card
  - The count in the top bar changes to match
- Taps:
  - My cards again: 5.1 Map: nearest café in focus
- Rules:
  - Cafés a filter leaves out are not on the map at all. The rest close up in the same order.
  - Filters can be on together.
- Odd cases:
  - (Proposed) No cards yet: the card at the bottom says so and links to 10.2.

### 5.5 Open now on, nothing open

`LitBlockNothingOpen` · changed · old number L5

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar.
- When: Open now is on and every café nearby has closed.
- On it:
  - The streets with no cafés lit
  - What opens first, and when
  - A button to show closed cafés
- Taps:
  - Show closed cafés too: turns Open now off, see 5.1
- Rules:
  - Nearby means a 20 min walk.
- Odd cases:
  - In Ramadan many cafés open after sunset. Hours come from the café, so this screen follows them.

### 5.6 Events on: one event in focus

`LitBlockEvents` · changed · old number L6

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar.
- When: You turned on Events.
- On it:
  - Cafés that host an event in the next 7 days
  - Each community's mark over its host café: bright for tonight, half strength for later
  - A card for the event: community, time, places, host café
  - The Going button
- Taps:
  - The card: 12.6 Event page
  - Going: you are going, the button changes in place
- Rules:
  - Seven days ahead, counted from today.
- Odd cases:
  - Event is full: the button says Join waitlist. All seven button states are in 12.7.

### 5.7 Events on: one café hosts several

`LitBlockEventsThree` · changed · old number New

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar.
- When: The café in focus has two or more events this week.
- On it:
  - Two marks over the café, then a +1 for the rest
  - A list of its events, soonest first
  - How many are going to each
- Taps:
  - Any event: 12.6 Event page
- Rules:
  - (Proposed) Two marks at most over a café. The soonest two win.
- Odd cases:
  - (Proposed) More than four events: the list scrolls inside the card.

### 5.8 Events on: nothing this week

`LitBlockEventsNone` · changed · old number New

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar.
- When: Events is on and no café nearby hosts one in the next 7 days.
- On it:
  - The streets with no cafés lit
  - A short line that says so
  - A way on to the Communities tab
- Taps:
  - See communities: 12.1 Communities tab
- Rules:
  - Never show an empty map without a reason and a next step.

### 5.9 Location off

`LitBlockLocationOff` · changed · old number L7

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar.
- When: You said not now to location, or turned it off.
- On it:
  - A line that says location is off, with Turn on
  - Best ranked café at the front
  - Names only, no walk times
- Taps:
  - Turn on: 18.1 Ask for location
- Rules:
  - (Proposed) The order is rank in your home neighbourhood.
  - Check in still works: the code does not need location.
- Odd cases:
  - The phone blocks location for Commotion: Turn on opens 18.2.
- For the builder: Home neighbourhood is set in Profile. Without one, the order is Lahore's rank.

### 5.10 At 360 px wide

`LitBlockNarrow` · changed · old number L8

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar.
- When: The phone is 360 px wide or narrower.
- On it:
  - The same map with three columns of cafés in place of four
  - A 16 px edge in place of 20 px
- Taps:
  - Everything: works as in 5.1
- Rules:
  - Café icons stay 96 px. Only the number of columns changes.

### 5.11 At 360 px with the largest text

`LitBlockLargeText` · changed · old number L9

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar.
- When: The phone's text size is at its largest.
- On it:
  - Labels and card text grow with the setting
  - Lines wrap, nothing is cut off
- Taps:
  - Everything: works as in 5.1
- Rules:
  - Text up to 200% must fit at 360 px. Shorten the map, never the text.
- Odd cases:
  - (Proposed) Two labels would touch: the one further away hides first.

### 5.12 Map rules: order, focus, labels

`MapRules` · guide

### 5.13 Map layers, and room for cars and people

`MapLanes` · guide

## 6 Sign in

Two ways in: on your own, at the first thing that needs an account, or from a community's invite link.

Who uses it: New customers, and anyone on a new phone.

- Sign in with Google or Apple. No phone number, no code and no password.
- The whole app is for people who are 18 or over. Signing in is the consent: there is no tick box.
- Nothing is asked for that is not needed. Location and notifications are asked for later, when they help (page 18).
- Boards 6.1 to 6.7 are switched off since 23 Dec 2026. They keep their numbers and sit at the end of the page. A new customer at the counter scans the café's printed code, signs in, and the barista scans them as usual.

### 6.17 Opening screen

`OpeningScreen` · proposed

- When: You opened the app. It is the first thing you see, before anything else.
- On it:
  - The night background
  - The Commotion logo in the middle, from the file splash-icon.png, used as it is: the icon above the name
  - Nothing else: no words, no spinner, no buttons
- Taps:
  - Nothing to tap: ~it goes on by itself: to 7.1 Home if you are signed in, 5.1 Map if you are not, or 6.9 Sign in when what you opened needs an account
- Rules:
  - The name is about two thirds of the screen wide. Go by the name, not by the edges of the picture, which has empty space around it.
  - It stays only as long as the app needs to start. Nobody waits for the logo.
  - On this sheet a tap goes on to 6.9. In the app there is nothing to tap.
- Odd cases:
  - Newer Android phones show the icon alone first, then this screen. See the blue note.
  - 360 px wide: the logo gets smaller with the screen, the name stays at two thirds.
- For the builder: the logo moves from the middle up to its place on sign-in when the app goes on to 6.9. It is the same size on both, so only its place changes: about 73 px up on a 390 by 844 screen. My suggestion: slow, 400 ms, in-out (19.1), and the title and buttons fade in after it. With reduced motion it cuts. Newer Android shows the icon alone first: its own opening screen only shows what fits in a circle of 192 dp, and the full logo does not. This screen follows it.

### 6.9 Sign in

`SignInPlain` · changed · old number New

- What changed: Changed 23 December 2026: sign in with Google or Apple. No phone number and no code. Changed 24 December 2026: the centred logo, with the title just above the buttons.
- When: You tapped something that needs an account, such as Check in or Join. It is the one screen for every way in except an invite link.
- On it:
  - Back arrow
  - The Commotion logo, centred, from the file splash-icon.png, used as it is: the icon above the name. The name is two thirds of the screen wide, the same size as on 6.17
  - A title that names what you tapped, centred, just above the buttons
  - Continue with Apple, then Continue with Google: same size, each in its own company's style for a dark background
  - One line, centred: 18 or over, the Terms and the Privacy policy
- Taps:
  - Continue with Apple, Continue with Google: 6.12 the company's own sheet, then 6.10 Your name if a name is needed, then on with what you tapped
  - Terms, Privacy policy: opens the page
  - Back: 5.1 Map: nearest café in focus, where you were
- Rules:
  - The logo gets smaller first, so the two buttons never leave the screen: 6.15 and 6.16.
  - Coming from 6.17, the logo moves up from the middle to its place here.
  - Both buttons show on iPhone and on Android.
  - Signing in is the consent. There is no tick box.
  - These two are the only buttons on the sheet that are not in our style. 6.8 and 7.6 use them too. This screen has no burgundy button.
  - No phone field, no email, no password and no "Lost this number?".
  - No café or community is named, because none sent you.
  - After signing in you go on with what you tapped.
  - Opened on your own, the app still starts on the map. Signing in is asked for at the first thing that needs it.
  - After a first sign-in the app offers verification, with "Not now". Those screens are not on the sheet yet.
- Odd cases:
  - (Proposed) From Join the title is "Sign in to join". From Going it is "Sign in to say you are going".
  - (Proposed) After a tap: 6.13 Sign in: working.
  - (Proposed) You closed Google's or Apple's sheet: back on this screen, and nothing is said.
  - (Proposed) No internet, or it failed: 6.14 Sign in: it failed.
  - A newer version of the terms since you last accepted: 6.11 The terms.
  - 360 px wide: 6.15. Largest text: 6.16.

### 6.12 Google's or Apple's own sheet

`SignInSheet` · proposed

- What changed: Changed 24 December 2026: the centred logo, with the title just above the buttons.
- When: You tapped Continue with Apple or Continue with Google on 6.9 or 6.8.
- On it:
  - (Proposed) A plain placeholder where the company's sheet opens over the app
  - The sign-in screen behind it, dimmed, with its buttons off
- Taps:
  - Signed in: 6.10 Your name if a name is needed, then on with what you tapped
  - Closed it: 6.9 Sign in, and nothing is said
- Rules:
  - The sheet belongs to Google or Apple. The app does not draw it or change it, so the board does not copy it.
  - The two buttons on the placeholder are only for tapping through the sheet. They are not in the app.

### 6.13 Sign in: working

`SignInWorking` · proposed

- What changed: Changed 24 December 2026: the centred logo, with the title just above the buttons.
- When: You tapped one of the two buttons and the app is waiting for Google or Apple.
- On it:
  - (Proposed) Both buttons are off
  - (Proposed) The one you tapped shows that it is working, in place of its logo
  - The other one is dimmed
- Rules:
  - Nothing else on the screen changes. Back still works.
  - The press shows within one frame, as everywhere (19.1).
- Odd cases:
  - (Proposed) It takes more than 20 seconds: it counts as failed, 6.14.

### 6.14 Sign in: it failed

`SignInFailed` · proposed

- What changed: Changed 24 December 2026: the centred logo, with the title just above the buttons.
- When: There was no internet, or Google or Apple could not sign you in.
- On it:
  - (Proposed) One line under the buttons, in the error colour: "That did not work. Check your internet and try again."
  - Both buttons are on again
- Taps:
  - Continue with Apple, Continue with Google: tries again: 6.13, then 6.12
- Rules:
  - The line goes when you tap a button again.
  - Closing the company's sheet yourself is not a failure: nothing is said.

### 6.15 Sign in at 360 px wide

`SignInNarrow` · proposed

- What changed: Changed 24 December 2026: the centred logo, with the title just above the buttons.
- When: The phone is 360 px wide.
- On it:
  - The 16 px gutter
  - The logo a little smaller, so the name is still two thirds of the screen wide
  - Everything else as on 6.9
- Rules:
  - The words on the two buttons stay on one line.

### 6.16 Sign in at 360 px with the largest text

`SignInLargeText` · proposed

- What changed: Changed 24 December 2026: the centred logo, with the title just above the buttons.
- When: The phone is 360 px wide and its text size is at its largest.
- On it:
  - Text at 200%
  - The two buttons grow taller with their words
  - The logo smaller than on 6.15, so that the words and both buttons fit
  - No street drawing at the top, so that nothing sits behind the logo
- Rules:
  - The logo gives way first: it shrinks before anything leaves the screen.
  - Lines wrap, nothing is cut off. The screen scrolls if it has to.
  - (Proposed) The words on a button may wrap to two lines.

### 6.8 Invite link

`SignInInvite` · changed · old number C9a

- What changed: Changed 23 December 2026: sign in with Google or Apple. No phone number and no code. Changed 24 December 2026: both buttons open 6.12, as on 6.9.
- When: An organiser shared a link or a QR code and you opened it.
- On it:
  - The community's mark and name
  - Continue with Apple and Continue with Google, as on 6.9
  - The line under them, as on 6.9
- Taps:
  - Continue with Apple, Continue with Google: 6.12 the company's own sheet, then 6.10 Your name if a name is needed, then 12.5 Community page: from an invite
  - Terms, Privacy policy: opens the page
- Rules:
  - The link still opens this community after a trip to the app store.
  - You are a member as soon as you are signed in.
- Odd cases:
  - (Proposed) Already signed in: the link goes straight to the community page.
  - (Proposed) The link was cancelled: it opens the community page with Join.
  - Working and failed: as on 6.13 and 6.14.

### 6.10 Your name

`SignInName` · changed · old number New

- What changed: Changed 23 December 2026: it shows only when Google or Apple gave no name.
- When: You signed in and neither Google nor Apple gave a name. An Apple account can hide its email and gives the name only once.
- On it:
  - One field
  - Who sees your name
  - Where to change it
- Taps:
  - Continue: 12.5 Community page: from an invite, or on with what you tapped
- Rules:
  - Asked once. People who come back never see it.
  - No photo, email or birthday is asked for.
- Odd cases:
  - (Proposed) Up to 40 characters, in any alphabet.
  - (Proposed) Closed the app here: it asks again next time, before anything else.
  - Empty: Continue is off.

### 6.11 The terms

`SignInTerms` · proposed

- When: A newer version of the terms came since you last accepted.
- On it:
  - A title
  - "Read them, then accept to go on. Commotion is for people who are 18 or over."
  - Links to the Terms and the Privacy policy
  - One button to accept
- Taps:
  - Accept and go on: on with what you were doing
  - Terms, Privacy policy: opens the page
  - Back: signs you out, to 6.9 Sign in
- Rules:
  - It shows before anything else, once for each new version.
  - (Proposed) The layout is made from parts the sheet already has: the title and line of 6.9, one card with two rows, and the burgundy button.
- Odd cases:
  - (Proposed) No internet: the button stays, and a line says it could not be saved.

### 6.1 Landing from the café's link

`SignInLanding` · off · old number 1a

- What changed: Switched off, 23 Dec 2026. Sign-in is with Google or Apple (6.9). The phone code stays in the app, switched off, and no live screen leads here.
- When: A barista added your number and you opened the link in the message.
- On it:
  - Grove Coffee on its street
  - What is waiting: a punch card with its first punch
  - Continue with my number
  - Terms and Privacy policy
- Taps:
  - Continue with my number: 6.2 Phone number
  - Terms or Privacy policy: opens the page
- Rules:
  - The café named here is the one that added you.
- Odd cases:
  - Opened without a link: the app starts on the map. Signing in is asked for at the first thing that needs it, such as Check in or Join.

### 6.2 Phone number

`SignInPhone` · off · old number 1b

- What changed: Switched off, 23 Dec 2026. Sign-in is with Google or Apple (6.9). The phone code stays in the app, switched off, and no live screen leads here.
- When: You tapped Continue.
- On it:
  - One field with +92 already there
  - A hint: 10 digits, starting with 3
  - Send code
- Taps:
  - Send code: 6.4 Enter the code
  - Lost this number?: 7.10 Help
  - Back: 6.1 Landing from the café's link
- Rules:
  - Accepts 0300, 300 and +92 300, and saves them all the same way.
- Odd cases:
  - Not a Pakistani mobile number: the field turns red and says what to type.
  - (Proposed) A different number from the one the barista added: you still sign in, but that punch stays with the other number.

### 6.3 Phone number: asked too soon

`SignInPhoneTooSoon` · off · old number 1b

- What changed: Switched off, 23 Dec 2026. Sign-in is with Google or Apple (6.9). The phone code stays in the app, switched off, and no live screen leads here.
- When: You asked for a code, went back and asked again at once.
- On it:
  - Send code is off
  - A countdown to the next code
- Taps:
  - Back: 6.1 Landing from the café's link
- Rules:
  - The wait protects people from being spammed with codes.

### 6.4 Enter the code

`SignInCode` · off · old number 1c

- What changed: Switched off, 23 Dec 2026. Sign-in is with Google or Apple (6.9). The phone code stays in the app, switched off, and no live screen leads here.
- When: The code is on its way.
- On it:
  - Six boxes
  - The number it went to, with Change number
  - A countdown to the next code
- Taps:
  - Verify and sign in: SignInName the first time, then SignInWelcome
  - Change number: 6.2 Phone number
- Rules:
  - The code fills in by itself when the phone allows it.
  - After the last digit it checks at once.
- Odd cases:
  - Wrong code: the boxes turn red and say so, and the digits stay so you can fix one.
  - No internet: the code stays, and Verify becomes Try again.

### 6.5 Enter the code: ask for a new one

`SignInCodeReady` · off · old number 1c

- What changed: Switched off, 23 Dec 2026. Sign-in is with Google or Apple (6.9). The phone code stays in the app, switched off, and no live screen leads here.
- When: The countdown is over and no code was entered.
- On it:
  - Send a new code is now on
- Taps:
  - Send a new code: 6.4 Enter the code
- Rules:
  - A new code cancels the old one.
- Odd cases:
  - (Proposed) The second code goes by SMS if WhatsApp did not deliver the first.

### 6.6 Enter the code: asked too soon

`SignInCodeTooSoon` · off · old number 1c

- What changed: Switched off, 23 Dec 2026. Sign-in is with Google or Apple (6.9). The phone code stays in the app, switched off, and no live screen leads here.
- When: You asked for several codes in a short time.
- On it:
  - A line that says when you can ask again
- Taps:
  - Change number: 6.2 Phone number

### 6.7 Your card is ready

`SignInWelcome` · off · old number 1d

- What changed: Switched off, 23 Dec 2026. Sign-in is with Google or Apple (6.9). The phone code stays in the app, switched off, and no live screen leads here.
- When: First sign-in with a number a barista added.
- On it:
  - The punch card with its first punch
  - What fills it and what you get
  - XP from the same visit, in cyan, kept apart from the punch
- Taps:
  - Open my card: 10.3 One punch card
  - Explore cafés nearby: 5.1 Map: nearest café in focus
- Rules:
  - Shown once. After that the app opens on Home.
- Odd cases:
  - (Proposed) Two cafés added you before you signed in: both cards show, newest first.

## 7 Home, profile and notifications

Home is what matters today: the café you are in, a reward that is ready, your next event. Profile holds settings. Notifications keep what was sent.

Who uses it: Every signed-in customer. Café owners see one more section in Profile.

- Home shows only what is true now. A section with nothing in it is left out, not shown empty.
- Pushes are useful or not sent. No adverts.
- Everyone signed in has a page that other people can open from a hangout: 7.12. It helps people judge a meeting. It is not a feed and not a dating profile.
- A page shows the full name, up to 6 photos, up to three prompts, the communities a person shows, XP and rank this season as two chips beside the name, and three facts. Never age, phone number, cards or rewards.
- A white tick beside the name means a barista has scanned this person at a partner café or event.

### 7.1 Home

`Home` · changed · old number 2

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13.
- When: You open the app and you already have cards.
- On it:
  - Greeting, neighbourhood and date
  - The café you are at, with Check in
  - Rewards ready
  - Your next event
  - Your cards
  - A challenge in progress
  - Your place on the leaderboard
- Taps:
  - Check in at Grove: 9.1 Your code
  - Reward ready: 10.1 All punch cards
  - Next event: 12.6 Event page
  - All cards: 10.1 All punch cards
  - A card: 10.3 One punch card
  - Challenges: 11.3 Challenges
  - Leaderboard: 11.1 Leaderboard: people
  - Bell: 7.8 Notifications
  - Your initials: 7.3 Profile and settings
  - Ticket: 10.1 All punch cards. The pink dot means a reward is ready.
- Rules:
  - Check in shows only within 150 m of a partner café. Otherwise the top card is the nearest café with Route.
- Odd cases:
  - (Proposed) Two cafés within 150 m: the one where you hold a card, then the nearest.
  - (Proposed) Evening starts at 5 pm, afternoon at 12.
- Open question for the owner: should Home show your next hangout? I suggest one row, only when you have one. Not drawn yet.

### 7.2 Home: first day

`HomeFirstDay` · changed · old number 2b

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13.
- When: You have one card and no season rank yet.
- On it:
  - The café of your first card
  - How far the first reward is
  - One easy challenge to start
  - What gets you on the leaderboard
- Taps:
  - Check in at Grove: 9.1 Your code
  - Grove Coffee: 10.3 One punch card
  - Start: 11.4 One challenge
  - Leaderboard line: 11.1 Leaderboard: people
- Rules:
  - Changes to 7.1 after your second visit.
- Odd cases:
  - (Proposed) Joined from a community with no card: the top card is the community's next event.

### 7.3 Profile and settings

`Profile` · changed · old number 11

- What changed: Changed 19 December 2026: a row for your page, 7.22. Changed 23 December 2026: a row to add another sign-in. Changed 24 December 2026: no mobile number, a row to make this a café's counter phone, and what deleting does after 30 days.
- When: You tapped your initials on Home.
- On it:
  - Name, photo, home neighbourhood
  - Hide me from the leaderboard
  - Which notifications you get
  - Help
  - Export, terms, delete, sign out
  - Your page: what people see before they meet you
  - Add another sign-in, under Your data
  - Make this a café's counter phone, under For cafés
- Taps:
  - Back: 7.1 Home
  - Help: 7.10 Help
  - Export my data: sends a file to your phone
  - Delete my data and account: 7.5 Delete account: what goes
  - Sign out: 7.11 Sign out: are you sure
  - Your page: 7.22 Your page, as others see it
  - Add another sign-in: 6.12 Google's or Apple's own sheet, for the one you have not used
  - Make this a café's counter phone: 15.1 Set up this phone
- Rules:
  - No phone number and no email show here. You sign in with Google or Apple.
  - Add another sign-in: a person who signed in with Google can add Apple, and the other way round. Both then open the same account.
  - Hidden people keep earning XP and show as "A Commotion member".
  - No alert for cards nearby. The app uses your location only while it is open.
  - "Hide me from the leaderboard" also takes XP and rank off your page. It does not hide the page: that is set on 7.23.
- Odd cases:
  - (Proposed) Notifications off for the whole phone: the switches are grey and a line opens phone settings.

### 7.4 Profile: café owner

`ProfileOwner` · changed · old number 11b

- What changed: Changed 25 December 2026: the counter phone is under Manage café, 14.1. It has no row of its own here.
- When: Your account is linked as the owner of a café. You are signed in with your own Google or Apple account.
- On it:
  - Everything in 7.3
  - Your café: Manage Grove Coffee
- Taps:
  - Manage Grove Coffee: 14.1 Manage café
- Rules:
  - No PIN on your own phone: you are signed in with your own Google or Apple account.
  - The Commotion team links your account with a one-time link.
- Odd cases:
  - (Proposed) You own two cafés: one row for each.
  - A café that is not open yet has only its counter phone to set up: the row says Counter phone for Grove Coffee and opens 14.10.

### 7.5 Delete account: what goes

`DeleteAccount` · changed · old number New

- What changed: Changed 24 December 2026: no mobile number, and the account is hidden at once and erased after 30 days.
- When: You tapped Delete my data and account.
- On it:
  - A plain list of what you lose, with your real numbers
  - A tick that you understand
  - Delete, off until the tick is on
  - Keep my account
- Taps:
  - Delete my account: 7.6 Delete account: sign in again
  - Keep my account: 7.3 Profile and settings
- Rules:
  - Delete is outlined red, never filled, so it is never the loudest thing.
  - Your reviews are deleted too.
  - Hidden at once, erased for good after 30 days. For those 30 days the Commotion team can bring the account back.
- Odd cases:
  - (Proposed) You are the only owner of a café or the only organiser of a community: Delete is off, with a line to message the Commotion team first.
  - (Proposed) You are going to an event: your place goes to the waitlist.

### 7.6 Delete account: sign in again

`DeleteAccountCode` · changed · old number New

- What changed: Changed 24 December 2026: you sign in with Google or Apple again. No code.
- When: You ticked the box and tapped Delete.
- On it:
  - One sentence that says what to do
  - Continue with Google, or Continue with Apple: the one you sign in with
  - Delete, off until you have signed in again
  - Keep my account
- Taps:
  - Continue with Google: 6.12 Google's or Apple's own sheet, then back here with "Thanks, it is you." and Delete on
  - Delete my account: 7.7 Delete account: done
  - Keep my account: 7.3 Profile and settings
- Rules:
  - Signing in again proves it is you, in case someone else has your phone open. It is asked every time, however recent the last one was.
  - Only the sign-in you use is shown. With both on the account it is Apple, so that the link with Apple can end too.
  - No phone number, no code and no countdown.
- Odd cases:
  - No internet, or it failed: 7.33 Delete account: sign-in failed.
  - (Proposed) You closed Google's or Apple's sheet: back here, and nothing is said.

### 7.7 Delete account: done

`DeleteAccountDone` · changed · old number New

- What changed: Changed 24 December 2026: hidden now, erased after 30 days. No phone number.
- When: You signed in again on 7.6 and tapped Delete.
- On it:
  - What happened, and what happens after 30 days
  - That you can come back, from zero
- Taps:
  - Close: 5.1 Map: nearest café in focus
- Rules:
  - Signed out at once on every phone.
  - For 30 days the Commotion team can bring the account back. After that it is gone for good.

### 7.33 Delete account: sign-in failed

`DeleteAccountFailed` · proposed

- When: You tapped Continue on 7.6 and there was no internet, or Google or Apple could not sign you in.
- On it:
  - One line under the button, in the error colour: "That did not work. Nothing was deleted. Check your internet and try again."
  - The button is on again, and Delete stays off
- Taps:
  - Continue with Google: tries again, as on 7.6
  - Keep my account: 7.3 Profile and settings
- Rules:
  - Nothing is deleted until you have signed in again and tapped Delete.
- Odd cases:
  - (Proposed) You signed in with a different account: nothing is deleted, you are signed out, and a line says why.

### 7.8 Notifications

`Notifications` · changed · old number 10

- What changed: Changed 19 Dec: hangout rows added.
- When: You tapped the bell.
- On it:
  - Today, then This week
  - Each with its icon, what happened and when
  - A white dot on the ones you have not read
- Taps:
  - Any row: the screen it is about
  - Mark all as read: clears the dots
  - A hangout row: 21.11 Requests, 21.9 the hangout, or 21.14 Chat
- Rules:
  - The icon takes the colour of its subject: pink for cards, cyan for XP, white for the rest.
  - Kept for 30 days.
  - Chat messages are grouped: one row per hangout, however many messages.
- Odd cases:
  - (Proposed) Nothing yet: "Nothing new. Punches, rewards and events show up here."

### 7.9 Every push Commotion sends

`PushList` · changed

### 7.10 Help

`HelpPage` · changed · old number New

- What changed: Changed 24 December 2026: the answers are about Google and Apple. No phone number and no code.
- When: You tapped Help in Profile.
- On it:
  - Four common questions, one open at a time
  - A way to message the Commotion team
- Taps:
  - A question: opens, and closes the one before
  - Message the Commotion team: WhatsApp
  - Back: 7.3 Profile and settings
- Rules:
  - Works signed out too.
  - The team never asks for a password.
  - Signing in on a new phone stops the code on the old one. One person answers on WhatsApp, 12 to 8 pm every day, within a day. No number yet: the button stays hidden in the real app until there is one.
- Odd cases:
  - (Proposed) WhatsApp is not on the phone: it opens a text message instead.

### 7.11 Sign out: are you sure

`SignOut` · changed · old number New

- What changed: Changed 24 December 2026: your cards are kept with your account, not under a number.
- When: You tapped Sign out.
- On it:
  - That your cards are kept with your account
  - Sign out and Stay
- Taps:
  - Sign out: 5.1 Map: nearest café in focus
  - Stay signed in: 7.3 Profile and settings
- Rules:
  - Nothing is deleted. The code on this phone stops working.
- Odd cases:
  - Punches a barista adds while you are signed out still land on your card.

### 7.12 Person page

`PersonPage` · proposed

- When: (Proposed) You tap a person in a hangout: the starter, someone going, a request, or a name in the chat.
- On it:
  - Main photo, about 4 wide to 5 tall, with the full name over its lower part on a flat dark band
  - The tick straight after the name, when a barista has scanned this person
  - Home neighbourhood with a small pin
  - A prompt and the answer, in their own words
  - The shared line, only when you are both in a community and both show your name there
  - Communities they show, each with its mark
  - XP this season and season rank on the right of the name band, under the photo and below the neighbourhood: two chips with cyan text
  - Three facts: on Commotion since, café visits, hangouts
  - (Proposed) Up to five more photos, with up to two more prompts between them
- Taps:
  - Back: Where you came from
  - Menu: 7.17 Person page: menu
  - The tick: 7.16 Person page: the tick, tapped
  - A community: 12.3 Community page
- Rules:
  - Everyone signed in has a page. It starts with the name and initials.
  - The full name shows here and nowhere else. Rows and the chat keep first names.
  - Never on the page: age, phone number, punch cards or rewards.
  - XP and rank are this season's, for the person's city, the same figures as on 11.1. The owner asked for them on 20 December 2026.
  - A person who turned on "Hide me from the leaderboard" in 7.3 shows no XP and no rank here. The two chips are left out.
  - XP is still status only. Nothing on the page can be bought.
  - No follow, like, message or rating, and no count of friends, followers or views.
  - (Proposed) No line for where a person studies or works.
  - (Proposed) A person can be tapped only in hangouts for now. Leaderboard rows and review names stay as they are.
  - Café visits counts barista scans at partner cafés and events.
  - (Proposed) Hangouts counts the hangouts this person was going to when they started.
  - It is a way to judge a meeting. It is not a feed and not a dating profile.
  - The band is flat, with no gradient, so the name always passes 4.5 to 1.
  - The XP and rank chips follow the sheet: 10 px corners, cyan text for XP, on surface-inner. They cannot be tapped.
- Odd cases:
  - A name longer than two lines on the band: the band grows upward over the photo. The name is never cut.
  - No neighbourhood set: the pin line is left out.
  - A reported main photo is removed: the next photo takes its place.
  - You hid this person, or they hid you: the page does not open.
  - No XP yet this season: "0 XP" and "Not ranked yet".
- Open question for the owner: three choices here are mine. A person can be tapped only in hangouts, there is no line for study or work, and Hangouts counts the ones they were going to. OK?

### 7.13 Person page: little added

`PersonPageSparse` · proposed

- When: The person has added one photo and nothing else.
- On it:
  - One photo with the name and neighbourhood
  - XP and rank on the card
  - The three facts
  - No tick, no prompt and no communities
- Taps:
  - Back: Where you came from
  - Menu: 7.17 Person page: menu
- Rules:
  - A part with nothing in it is left out, not shown empty.
  - Without a scan there is no tick and nothing in its place.

### 7.14 Person page: no photo

`PersonPageNoPhoto` · proposed

- When: The person has no photo yet.
- On it:
  - The initials in Lora on a surface card, in the same shape as a photo
  - Everything else as on 7.12
- Taps:
  - Back: Where you came from
  - Menu: 7.17 Person page: menu
  - The tick: 7.16 Person page: the tick, tapped
- Rules:
  - Initials stand in for the main photo, as they do for a community without a mark.
  - A person can still have prompts and the tick without a photo.

### 7.15 Person page: from Requests

`PersonPageRequest` · proposed

- When: You started a hangout and tap a person on 21.11 or 21.12.
- On it:
  - The page as on 7.12
  - Their note, if they wrote one
  - Accept and Decline at the bottom
- Taps:
  - Accept: 21.11 Requests. The person is going, gets a push with the place and joins the chat.
  - Decline: 21.11 Requests. They get a plain, kind push with no reason.
  - Back: 21.11 Requests. Nothing is decided.
  - Menu: 7.17 Person page: menu
- Rules:
  - The two buttons stay at the bottom of the screen while the page scrolls.
  - Accept is the one burgundy button on the screen.
  - These are the only buttons a person page ever has, apart from its menu.
- Odd cases:
  - Your hangout is full: Accept is grey, as on 21.12.
  - The person withdrew while you were reading: the buttons go and a line says "Omar withdrew the request".

### 7.16 Person page: the tick, tapped

`PersonPageTick` · proposed

- When: You tap the tick beside a name.
- On it:
  - One line under the name: "A barista has scanned Bilal at a partner café"
- Taps:
  - The tick again, or anywhere else: The line goes
- Rules:
  - The tick is white, in the 1.5 px outline style. It is not a new colour.
  - A person gets it after one barista scan at a partner café or at an event.
  - It cannot be bought or asked for.
  - Spoken label: "Scanned at a café".
  - Staff get the tick like anyone else, from a scan at a café that is not their own.
- Odd cases:
  - (Proposed) The line goes by itself after 4 seconds.

### 7.17 Person page: menu

`PersonMenu` · proposed

- When: You tap the menu at the top right of a person page.
- On it:
  - Report
  - Hide this person
  - Close
- Taps:
  - Report: 7.20 Report a person or a photo
  - Hide this person: Hides them at once and goes back to where you were
  - Close: Back to the page
- Rules:
  - Hiding a person hides their page from you and your page from them, along with what 8.13 already hides.
  - Hiding is for you only. The person is never told.
  - The top bar of a person page has no ticket and no bell. It is a page, not a tab.
- Odd cases:
  - You are in a hangout together: you both stay in it, and the chat hides their messages from you.

### 7.18 Person page: private

`PersonPagePrivate` · proposed

- When: (Proposed) The person set their page to "Only people in your hangouts" and you are not one of them.
- On it:
  - Name and initials
  - One line: "This page is private"
- Taps:
  - Back: Where you came from
- Rules:
  - "People in your hangouts" means people going to the same hangout, people who asked to join yours, and the starter of one you asked to join.
  - No photo, prompt, community or fact shows, and no XP or rank.
  - There is no menu here: there is nothing on the page to report.
- Odd cases:
  - You ask to join their hangout: the page opens from then on.

### 7.19 Person page: left Commotion

`PersonPageLeft` · proposed

- When: You tap a person who has deleted their account, for example in an old chat.
- On it:
  - One line: "This person has left Commotion"
- Taps:
  - Back: Where you came from
- Rules:
  - Nothing else shows: no name, no photo, no menu.
  - Deleting an account deletes the page, its photos and its prompts.

### 7.20 Report a person or a photo

`PersonReport` · proposed

- When: You tap Report in the menu of a person page.
- On it:
  - What you are reporting: this person, or a photo
  - For a photo: which one
  - Five reasons
  - An optional note for the Commotion team
  - Send report
- Taps:
  - Send report: 7.21 Report sent
  - Close: 7.12 Person page
- Rules:
  - Works the same as 8.12 and 21.19. Only the Commotion team removes things.
  - Any photo can be reported.
  - When the team removes a photo, the person gets a push with the reason: 7.9.
  - The person reported is never told who reported them.
  - (Proposed) A report that says someone feels unsafe goes to the top of the team's list.
- Odd cases:
  - This person is picked: the row of photos is hidden.
  - No internet: "Could not send. Try again".

### 7.21 Report sent

`PersonReportSent` · proposed

- When: You sent a report from 7.20.
- On it:
  - Thanks, and when the team will look
  - Done
  - Hide everything from Omar
- Taps:
  - Done: Back to where you were before the person page
  - Hide everything from Omar: Hides the person, as in the menu on 7.17
- Rules:
  - The same as 8.13 and 21.20.
  - The team answers a report within 3 days.

### 7.22 Your page, as others see it

`ProfilePage` · proposed

- When: You tap "Your page" on 7.3 Profile and settings.
- On it:
  - Done and Edit in the top bar
  - One quiet line: the shared line depends on who is looking
  - Your page exactly as on 7.12
- Taps:
  - Done: 7.3 Profile and settings
  - Edit: 7.23 Edit your page
  - A community: 12.3 Community page
- Rules:
  - There is no menu here: you cannot report or hide yourself.
  - The shared line is not drawn on your own page, because it changes with the person looking.
  - "Hide me from the leaderboard" in 7.3 does not hide this page. It takes XP and rank off it.
- Odd cases:
  - Nothing added yet: 7.27.

### 7.23 Edit your page

`ProfilePageEdit` · proposed

- When: You tap Edit on 7.22.
- On it:
  - Photos: add, remove, and drag to reorder. The first is marked as the main photo
  - Prompts: add, change, remove
  - Home neighbourhood, with a link to where it is set
  - Communities, each with a link to its settings
  - (Proposed) Who can see your page
- Taps:
  - Add: 7.26 Add a photo
  - The cross on a photo: Removes it at once, with Undo for 5 seconds
  - A prompt: 7.25 Write your answer
  - Add a prompt: 7.24 Pick a prompt
  - Home neighbourhood: 7.3 Profile and settings
  - A community: 12.9 Your settings for one community
  - Back: 7.22 Your page. Changes are already saved.
- Rules:
  - Up to 6 photos. The first is the main photo.
  - (Proposed) Up to three prompts.
  - The neighbourhood is the one already kept in 7.3. It is never an address.
  - Showing your name in a community is decided in 12.9, not here.
  - (Proposed) Who can see your page: everyone on Commotion, or only people in your hangouts. Everyone is the default.
  - Each change saves by itself. There is no Save button.
- Odd cases:
  - Six photos: the Add tile goes.
  - Three prompts: "Add a prompt" goes.
  - No community shows your name: the list says "No community shows your name yet".
  - No internet: changes wait and a line says "Not saved yet".
- Open question for the owner: who can see your page is everyone, with a switch for only people in your hangouts. OK?

### 7.24 Pick a prompt

`ProfilePrompt` · proposed

- When: You tap "Add a prompt" on 7.23.
- On it:
  - The fixed list of prompts
  - The ones you already answered, greyed and marked Answered
- Taps:
  - A prompt: 7.25 Write your answer
  - Close: 7.23 Edit your page
- Rules:
  - (Proposed) People pick from this list. They cannot write their own prompt.
  - The prompts are about coffee and meeting up, never romance.
  - (Proposed) The starting list is on this board. The Commotion team can change it.
- Open question for the owner: up to three prompts of 80 characters, from this list of seven. OK?

### 7.25 Write your answer

`ProfileAnswer` · proposed

- When: You pick a prompt on 7.24, or tap one you already answered on 7.23.
- On it:
  - The prompt as the label
  - Your answer, up to 80 characters, with a count
  - Save
  - Remove this prompt, only when it is already on your page
- Taps:
  - Save: 7.23 Edit your page
  - Remove this prompt: 7.23 Edit your page, with Undo for 5 seconds
  - Back: 7.24 Pick a prompt, or 7.23 if you came from there
- Rules:
  - (Proposed) Up to 80 characters.
  - Save stays grey until something is written.
  - (Proposed) A phone number or a link is refused: "Leave out phone numbers and links".
- Odd cases:
  - At 80 characters the count turns caution and typing stops.
  - An answer can be reported with the person, on 7.20.

### 7.26 Add a photo

`ProfilePhoto` · proposed

- When: You tap Add on 7.23, or "Add a photo" on 7.27 or 7.28, and pick a photo in the phone's own picker.
- On it:
  - The photo inside a frame of the card shape, 4 wide to 5 tall
  - The line: "Your own photos only. The first should show your face."
  - Use this photo
  - Pick another
- Taps:
  - Use this photo: 7.23 Edit your page, with the photo added last
  - Pick another: The phone's own picker
  - Close: 7.23 Edit your page. Nothing is added.
- Rules:
  - The app uses the phone's own picker, so it never asks for the whole photo library.
  - Your own photos only.
  - (Proposed) The first photo should show your face, so people can recognise you when they meet.
  - Pinching works inside the frame only.
- Odd cases:
  - The photo is too small to fill the frame: "Pick a larger photo".
  - Upload fails: the tile on 7.23 shows "Could not add. Try again".
- Open question for the owner: the first photo should show your face. The app says so and does not check. OK?

### 7.27 Your page: nothing added yet

`ProfilePageEmpty` · proposed

- When: You open your page and have added nothing to it.
- On it:
  - Your name and initials
  - Three things to do: add a photo, answer a prompt, show a community
  - XP and rank on the card
  - The three facts
- Taps:
  - Add a photo: 7.26 Add a photo
  - Answer a prompt: 7.24 Pick a prompt
  - Show a community: 12.9 Your settings for one community
  - Edit: 7.23 Edit your page
  - Done: 7.3 Profile and settings
- Rules:
  - The three rows show only on your own page. Other people see the name, the initials, XP and rank, and the three facts.
  - Each row goes once it is done.
- Odd cases:
  - You are in no community: "Show a community" opens 12.1 Communities tab.

### 7.28 Add a photo: asked once

`ProfilePhotoNudge` · proposed

- When: (Proposed) The first time you start a hangout or ask to join one, and your page has no photo.
- On it:
  - Why a photo helps
  - Add a photo
  - Not now
- Taps:
  - Add a photo: 7.26 Add a photo, then back to what you were doing
  - Not now: Back to what you were doing
- Rules:
  - (Proposed) It shows once per person and never again, whichever button is tapped.
  - A photo is never required to start or join a hangout.
- Open question for the owner: this nudge shows once, at the first hangout with no photo. OK?

### 7.29 Person page: loading

`PersonPageLoading` · proposed

- When: A person page is opening and its content has not arrived.
- On it:
  - Grey blocks in the shape of the photo, a prompt and the facts
- Taps:
  - Back: Where you came from
- Rules:
  - The same as 18.7: blocks in the shape of what is coming, no spinner.
  - After 10 seconds without an answer it becomes 18.9.

### 7.30 Person page: no internet

`PersonPageOffline` · proposed

- When: You tap a person with no internet.
- On it:
  - "You are offline"
  - Try again
- Taps:
  - Try again: 7.12 Person page, once there is a connection
  - Back: Where you came from
- Rules:
  - The same as 18.6. A person page is never saved on the phone.
  - Your own page still shows from the last time, with the offline banner from 18.4.

### 7.31 Person page at 360 px wide

`PersonPageNarrow` · proposed

- When: The phone is 360 px wide or narrower.
- On it:
  - The gutter drops to 16 px
  - Photos keep their shape and get a little smaller
- Rules:
  - The name wraps to two lines before anything is cut.

### 7.32 Person page at 360 px with the largest text

`PersonPageLargeText` · proposed

- When: The phone is 360 px wide and its text size is at its largest.
- On it:
  - Text at 200%
  - The band grows upward over the photo to hold the name, and the photo card grows taller so the photo still shows above it
  - The two chips drop under the neighbourhood
  - In the facts, a value drops under its label when the two do not fit on one line
- Rules:
  - Lines wrap, nothing is cut off. The page scrolls further.
  - The tick grows with the name and stays straight after it.

## 8 Café

Everything about one café: the quick sheet from the map, the full page, the ranked list, search and reviews.

Who uses it: Customers.

- A café is ranked from 5 reviews. Until then it shows New.
- Only people with a verified visit in the last 30 days can review.
- Rank is never paid for.
- No stock photos. A marked box stands in until the café sends its own.

### 8.1 Sheet: open

`CafeSheet` · build · old number 4a

- When: You tapped a café and it is open.
- On it:
  - Open chip, rating, rank and walk time
  - Today's hours
  - Your card and how far the reward is
  - Route
- Taps:
  - Name or swipe up: 8.6 Full café page
  - Route in Google Maps: Google Maps, walking
  - Tap the map: 5.1 Map: nearest café in focus
- Rules:
  - Same surface as the full page: it grows, it is not a new screen.
- Odd cases:
  - (Proposed) No card here yet: the card part shows what the café's card gives, in pink.

### 8.2 Sheet: closing soon

`CafeSheetClosingSoon` · build · old number 4b

- When: The café closes in 30 minutes or less.
- On it:
  - Closing soon in amber
  - How many minutes are left
- Taps:
  - Route in Google Maps: Google Maps, walking
- Rules:
  - Amber is only for things running out.
- Odd cases:
  - (Proposed) The walk is longer than the time left: the line adds "you may not make it".

### 8.3 Sheet: closed

`CafeSheetClosed` · build · old number 4c

- When: The café is closed now.
- On it:
  - Closed in grey, and when it opens next
  - The café dimmed, with its lights off
  - Route, for when it opens
- Taps:
  - Route in Google Maps: Google Maps, walking
  - Name or swipe up: 8.6 Full café page
- Rules:
  - Closed is not an error, so it is never red.
  - You are standing at a closed café: the button is off and says "Check in opens at 7:30 am".
- Odd cases:
  - (Proposed) Closed for good: the café leaves the map. Your card stays in the wallet until its rewards run out.

### 8.4 Sheet: new café

`CafeSheetNew` · build · old number 4d

- When: The café has fewer than 5 reviews.
- On it:
  - New, in place of a score
  - Not ranked yet
- Taps:
  - Route in Google Maps: Google Maps, walking
- Rules:
  - Never show an average from fewer than 5 reviews.

### 8.5 Sheet: you are here

`CafeSheetHere` · build · old number 4f

- When: You are within 150 m and the café is open.
- On it:
  - You are at Grove Coffee
  - Check in is the main button
- Taps:
  - Check in at Grove: 9.1 Your code
- Rules:
  - This is the only time Check in is the main button.
- Odd cases:
  - (Proposed) Location is off: Check in is in the wallet instead, on every card.

### 8.6 Full café page

`CafePage` · build · old number 4e

- When: You swiped the sheet up, or tapped a café in a list.
- On it:
  - Name, rank and Open
  - Address, hours and phone
  - Photos from the café
  - Its punch card and yours
  - Rating, with coffee, atmosphere and service
  - Two reviews, with the café's reply
- Taps:
  - Open my card: 10.3 One punch card
  - See all 128 reviews: 8.10 All reviews
  - Call Grove: the phone's dialler
  - Back: 8.1 Sheet: open
- Rules:
  - Photos carry "Supplied by Grove".
- Odd cases:
  - (Proposed) No photos: the part is left out.
  - New café: rating shows New and the review part invites the first review.

### 8.7 Ranked list

`ExploreList` · changed · old number 5a

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar.
- When: You switched the map to List.
- On it:
  - Cafés by rank in your neighbourhood
  - Score, walk time, hours and your card
  - The same filters as the map
- Taps:
  - Map: 5.1 Map: nearest café in focus
  - A café: 8.6 Full café page
  - Search: 8.8 Search results
  - Change: pick another neighbourhood
- Rules:
  - Rank order, not distance. The map is for distance.
- Odd cases:
  - (Proposed) Fewer than 5 ranked cafés: the list goes on with New cafés under a line.

### 8.8 Search results

`SearchResults` · build · old number 5b

- When: You typed in the search field.
- On it:
  - Neighbourhoods first, then cafés
  - The letters you typed in bold
- Taps:
  - A café: 8.6 Full café page
  - A neighbourhood: 8.7 Ranked list
  - Cancel: 8.7 Ranked list
- Rules:
  - (Proposed) Searches from the second letter, and forgives small spelling slips.
- Odd cases:
  - (Proposed) No internet: "Search needs the internet", with the last list still under it.

### 8.9 Search: nothing found

`SearchEmpty` · build · old number 5c

- When: Nothing matches.
- On it:
  - What you typed
  - Two things to try
  - Why a café may be missing
- Taps:
  - Clear search: 8.7 Ranked list
- Rules:
  - Say what to do next, not only that it failed.

### 8.10 All reviews

`Reviews` · build · old number 6a

- When: You tapped See all reviews.
- On it:
  - Score, count and how the stars spread
  - Sort: most recent, highest, lowest, with replies
  - Each review with its verified visit date
  - The café's reply under it
  - Report, under each one
- Taps:
  - Write a review: 8.11 Write a review
  - Report: 8.12 Report a review
  - Back: 8.6 Full café page
- Rules:
  - One review per person per café. Writing again edits it.
  - Your own review comes first.
- Odd cases:
  - (Proposed) No visit in the last 30 days: the button is locked and says "Check in to review".

### 8.11 Write a review

`WriteReview` · build · old number 6b

- When: You have a verified visit in the last 30 days.
- On it:
  - Overall stars, then coffee, atmosphere and service
  - Up to 3 tags
  - Up to 600 characters
  - Who can see it
- Taps:
  - Post review: 8.10 All reviews
  - Close: Reviews, after asking if you typed something
- Rules:
  - Only overall stars are required.
  - Staff cannot review their own café.
- Odd cases:
  - (Proposed) No internet: your text stays on the phone until it can post.

### 8.12 Report a review

`ReportContent` · build · old number New

- When: You tapped Report under a review.
- On it:
  - Five reasons, one picked
  - A line to add more
  - Send report
- Taps:
  - Send report: 8.13 Report sent
  - Close: 8.10 All reviews
- Rules:
  - The writer is never told who reported.
  - Only the Commotion team removes a review.
- Odd cases:
  - (Proposed) Your own review has Edit in place of Report.
  - (Proposed) Not signed in: it asks you to sign in first.
- For the builder: The app stores expect a way to report what people post, and to hide a person. This screen and the next one cover both.

### 8.13 Report sent

`ReportThanks` · build · old number New

- When: The report went out.
- On it:
  - What happens next
  - That you no longer see it
  - Hide everything from this person
- Taps:
  - Back to reviews: Reviews, without that review
  - Hide everything from Hira Javed: hides their reviews and their name for you
- Rules:
  - Hiding is only for you. The review stays for others until the team decides.
  - The score does not change when you hide a review.
  - You can hide one person's reviews and name for good, only for yourself.
- Odd cases:
  - (Proposed) After 12.11 Report a community or event it says "We have hidden Margin Notes from you", and the second button is gone.
  - (Proposed) Changed your mind: message the team from 7.10 Help.

## 9 Check in

The moment at the counter. You show a code, the barista scans it, punches and XP land.

Who uses it: Customers, with a barista on the other side (page 16).

- Staff scan the customer. Customers never scan the café.
- The code changes every 30 seconds, works once and works with no internet.
- One drink is one punch. A punch and XP come from the same visit but are never mixed.

### 9.1 Your code

`CheckInPass` · build · old number 7a

- When: You tapped Check in.
- On it:
  - The code
  - Time left on it, in pink
  - Your name, so the barista can greet you
  - What a drink adds
- Taps:
  - The barista scans it: 9.3 Punches added
  - Done or Close: back to where you were
- Rules:
  - Brightness goes up while it shows.
  - The timer still runs when the phone asks for less motion.
- Odd cases:
  - You pay for friends: the barista sets the number of drinks, up to 20.
  - (Proposed) The phone's clock is wrong: the barista sees 16.5 A code that cannot be used, code out of date, and the line says to check the time setting.
- For the builder: The button says Done because the screen closes itself when the scan lands. It is there for when it does not.

### 9.2 Code ran out

`CheckInExpired` · build · old number 7c

- When: You came back to the app, or unlocked the phone, after the code had run out.
- On it:
  - The code dimmed
  - Show a new code
- Taps:
  - Show a new code: 9.1 Your code
- Rules:
  - Nothing was added. The screen says so.
- Odd cases:
  - While the screen stays open the code renews by itself, so this shows only after a break.

### 9.3 Punches added

`CheckInSuccess` · build · old number 7b

- When: The barista confirmed.
- On it:
  - How many punches and where
  - Who confirmed and when
  - The card filling up, cup by cup
  - XP counting up, in cyan
- Taps:
  - See my reward: 10.4 Reward ready
  - Done: 7.1 Home
- Rules:
  - Cups land 80 ms apart. XP counts for 400 ms. No confetti.
- Odd cases:
  - More than 3 drinks in a day: punches all count, XP stops at 3, and the line says so.
  - The card filled halfway: the rest starts a new card.

### 9.4 Checked in at an event

`CheckInEvent` · build · old number C5

- When: You were scanned at the host café during an event.
- On it:
  - The event you are checked in to
  - Punches, doubled if the café gives that
  - XP for the event and for drinks, shown apart
- Taps:
  - See my Juniper card: 10.3 One punch card
  - Back to the event: 12.6 Event page
- Rules:
  - +30 XP once per event, two events a day at most.
  - A scan with no drinks still counts as being there.
- Odd cases:
  - You are the organiser or work there: no event XP, and the line says why.

## 10 Wallet and rewards

Your punch cards, one per café brand, and the rewards they turn into.

Who uses it: Customers.

- Punches belong to one café brand. A chain shares one card between its locations.
- A reward lasts 90 days, with a notice 7 days before it ends.
- The line under a card always says how close the reward is.
- The wallet is not a tab. It opens from the ticket in the top bar, as a page with a back arrow: 3.13.

### 10.1 All punch cards

`Wallet` · changed · old number 8a

- What changed: Changed 19 Dec: opens as a page, with a back arrow, the title Wallet and no tab bar.
- When: You tapped the ticket in the top bar of any tab.
- On it:
  - One card per café, rewards first
  - Cups filled and cups left
  - A line to the leaderboard, so nobody looks for XP here
- Taps:
  - A card: 10.3 One punch card
  - A full card: 10.4 Reward ready
  - Leaderboard: 11.1 Leaderboard: people
  - Back: The screen you came from
- Rules:
  - (Proposed) Order: reward ready, closest to a reward, most recent.
- Odd cases:
  - A reward ends within 7 days: the card gets an amber line with the date.

### 10.2 No cards yet

`WalletEmpty` · changed · old number New

- What changed: Changed 19 Dec: opens as a page, with a back arrow, the title Wallet and no tab bar.
- When: You joined from a community and have not had a drink at a partner café.
- On it:
  - What a card is, with six empty cups
  - Three steps to the first punch
  - Find a café
- Taps:
  - Find a café: 5.1 Map: nearest café in focus
  - Back: The screen you came from
- Rules:
  - No fake card and no sample café.
- Odd cases:
  - Goes away for good after the first punch.

### 10.3 One punch card

`CardDetail` · changed · old number 8b

- What changed: Changed 24 December 2026: the first punch is an ordinary one, with the name of the barista who gave it.
- When: You tapped a card.
- On it:
  - The card at full size
  - The café's rules in its own words
  - Rewards ready
  - Every punch, with date and barista
- Taps:
  - Route to Grove: Google Maps, walking
  - Back: 10.1 All punch cards
- Rules:
  - (Proposed) A taken-back punch stays in the list, crossed through with the reason.
  - A card you have started keeps its old number of cups.
- Odd cases:
  - (Proposed) The café changed its card: your current card finishes on the old rules.
- Open question for the owner: 10.3 and 10.4 still draw the tab bar, and no tab is lit now. Take it off them too, like 10.1 and 10.2?

### 10.4 Reward ready

`RewardReady` · build · old number 8c

- When: A card is full.
- On it:
  - The full card with a pink edge
  - What you get, and what counts as a standard drink
  - Redeem
- Taps:
  - Redeem standard drink: 10.5 Redeem
  - Back: 10.1 All punch cards
- Rules:
  - You can keep it for later. New drinks then punch a new card.
- Odd cases:
  - (Proposed) Two rewards at one café: the one that ends first is used first.

### 10.5 Redeem

`Redeem` · build · old number 8d

- When: You tapped Redeem at the counter.
- On it:
  - A code for the barista
  - 4 digits to read out if the camera fails
  - Not now
- Taps:
  - The barista scans it: the reward is used
  - Not now, keep my reward: 10.4 Reward ready
- Rules:
  - Only the barista's scan uses the reward. Opening this screen does not.
- Odd cases:
  - (Proposed) You are not at the café: it still opens, and says which café it works at.
  - (Proposed) The café is closed: the button in 10.4 Reward ready is off.

## 11 Leaderboard and challenges

A monthly season for the city. It is about standing, not spending.

Who uses it: Customers.

- XP is cyan. It is never spent and never mixed with punches.
- 10 XP a drink, +40 XP for a café you have not been to, +30 XP an event.
- At most 3 drinks and 2 check-ins per café per day count.
- On a tie, whoever got there first is ahead.

### 11.1 Leaderboard: people

`Club` · changed · old number 9a

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13.
- When: You opened the Leaderboard tab.
- On it:
  - The top three
  - A line saying how many people are above and below you, then a list that scrolls
  - Your own row with a cyan edge
  - Days left
- Taps:
  - Past seasons: 11.5 Past seasons
  - Communities or Challenges: the switch changes the list
  - Bell: 7.8 Notifications
- Rules:
  - You always see yourself, wherever you are. The list opens with your row in view.
  - The list scrolls and holds up to 49 people above you and 50 below.
  - The top three stay above the list. A person in the top three is not repeated in it.
- Odd cases:
  - (Proposed) No XP yet: your row says "Check in once to join".
  - You are hidden: others see "A Commotion member", you still see yourself.

### 11.2 Leaderboard: communities

`LeaderboardCommunities` · changed · old number 9e

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13.
- When: You switched to Communities.
- On it:
  - Communities by verified attendance this season
  - How many events and where
- Taps:
  - A community: 12.3 Community page
- Rules:
  - Ranked by people scanned at events, never by member count.
- Odd cases:
  - (Proposed) First days of a season: no ranks yet, only names.

### 11.3 Challenges

`Challenges` · changed · old number 9b

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13.
- When: You switched to Challenges.
- On it:
  - Each challenge with its XP and how far you are
  - Finished ones at the end
- Taps:
  - A challenge: 11.4 One challenge
- Rules:
  - Each pays once.
  - Cafés that count have a small diamond on the map.
- Odd cases:
  - (Proposed) A season ends with one half done: it closes and the next starts from zero.

### 11.4 One challenge

`ChallengeDetail` · build · old number 9c

- When: You tapped a challenge.
- On it:
  - Progress, step by step
  - Where each step was earned
  - Cafés that still count
- Taps:
  - Show these cafés on the map: 5.1 Map: nearest café in focus
  - A café: LitBlock, with that café at the front
- Odd cases:
  - (Proposed) No café left nearby that counts: the list shows the nearest in other neighbourhoods.

### 11.5 Past seasons

`PastSeasons` · changed · old number 9d

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13.
- When: You tapped Past seasons.
- On it:
  - Your best rank and how many seasons
  - One row per season
- Taps:
  - A month: 11.6 The season is over
  - Leaderboard: 11.1 Leaderboard: people
  - Challenges: 11.3 Challenges
- Rules:
  - A season is one calendar month. XP starts again at 0.
- Odd cases:
  - Your first season: one line that says this one moves here when it ends.

### 11.6 The season is over

`SeasonResult` · build · old number New

- When: The first time you open Commotion after a month ends, or you tap a month in 11.5.
- On it:
  - Your place and XP, in cyan
  - Better or worse than last month
  - What you did: cafés, challenges, events
  - The top three
- Taps:
  - See the November season: 11.1 Leaderboard: people
  - Close: where you were going
- Rules:
  - Shown once by itself. After that it lives in 11.5.
  - No prize: XP is standing only.
  - The number counts up in 400 ms. No confetti.
  - It opens by itself once.
- Odd cases:
  - (Proposed) No XP last month: it does not show.
  - (Proposed) A lower place than last month: "12 places down on September", in white, never red.
  - You are hidden from the leaderboard: you still see your own result.

## 12 Communities and events

Book circles, run crews, game nights. People come to Commotion for these, so they get a tab of their own.

Who uses it: Customers. What organisers see is on page 13.

- Following means event alerts. Joining means you count as a member.
- Member lists are hidden. Each person can choose to show their name.
- Events are only at partner cafés, for 4 to 60 people.
- Being there counts only when a barista scans you.
- No chat in a community. A community can link its WhatsApp group. The only chat in the app is inside a hangout, see page 21.
- The Commotion team approves every community one by one. People can now ask for one in the app: 12.17.
- Organisers go straight to their community when they open the tab: 13.1.

### 12.1 Communities tab

`Communities` · changed · old number C2a

- What changed: Changed 19 Dec: a + and the wallet ticket in the top bar.
- When: You opened the tab and you belong to at least one.
- On it:
  - This week's events
  - Your communities and their next event
  - Others to discover
- Taps:
  - An event: 12.6 Event page
  - Your community: 12.4 Community page: joined
  - Another: 12.3 Community page
  - +: 12.17 Submit your community
  - Ticket: 10.1 All punch cards
- Rules:
  - (Proposed) Yours first, then by next event.
  - The + shows only to people who organise no community. Its spoken label is "Submit your community".
  - (Proposed) An organiser asks the team for a second community, so they see no +.
  - An organiser sees Managed by you at the top: 12.15 and 12.16.
  - While a request waits, a row takes the place of the +: 12.19.
- Open question for the owner: an organiser sees no +. A second community goes through the team. OK?

### 12.2 Communities tab: nothing joined

`CommunitiesNew` · changed · old number C2b

- What changed: Changed 19 Dec: a + in the top bar and one plain line that leads to the same screen.
- When: You have not joined or followed any.
- On it:
  - A line on what joining does
  - Every community, to discover
- Taps:
  - A community: 12.3 Community page
  - A filter chip: only that kind
  - +, and "Run a community? Submit it": 12.17 Submit your community
- Rules:
  - Parts with nothing in them are left out, not shown empty.
  - A bare + is easy to misread, so the line says it in words.

### 12.3 Community page

`CommunityPage` · build · old number C3a

- When: You opened a community you have not joined.
- On it:
  - Mark, name, what it is, who runs it
  - Join and WhatsApp group
  - The next event, where it meets, past events, announcements
- Taps:
  - Join: 12.4 Community page: joined
  - Follow: 12.8 Community page: following
  - Report this community: 12.11 Report a community or event
  - The event: 12.6 Event page
  - A café: 8.6 Full café page
  - WhatsApp group: WhatsApp
- Rules:
  - Past events show how many came, never who.
- Odd cases:
  - (Proposed) No event planned: "No event planned yet. Join to hear first."

### 12.4 Community page: joined

`CommunityPageJoined` · build · old number C3b

- When: You joined.
- On it:
  - Joined, with a tick
  - Event alerts on, with Change
- Taps:
  - Joined or Change: 12.9 Your settings for one community
- Rules:
  - Joining turns alerts on.
- Odd cases:
  - To leave, see 12.10 Leave: are you sure.

### 12.5 Community page: from an invite

`CommunityPageWelcome` · build · old number C9b

- When: You signed in from an invite link.
- On it:
  - You joined Margin Notes
  - Its next event, ready for you to say you are going
- Taps:
  - Going: 12.6 Event page
- Rules:
  - The welcome line shows once.

### 12.6 Event page

`EventPage` · build · old number C4a

- When: You tapped an event.
- On it:
  - Who, what, when and where
  - Places taken
  - What the host café gives
  - Who is going, only people who chose to show it
  - One button
- Taps:
  - The café: 8.6 Full café page
  - The community: 12.3 Community page
  - Show my name: 12.9 Your settings for one community
  - Report this event: 12.11 Report a community or event
  - The button: changes in place, see 12.7 The seven states of the event button
- Rules:
  - At the event, show your check-in code. There is no separate ticket.
- Odd cases:
  - It has started: 12.12 Event page: on now.
  - It is over: 12.13 Event page: over.

### 12.7 The seven states of the event button

`EventStates` · build · old number C4b

- When: Going: places left. You are going: you have one. Join waitlist: full. You are Nth: on the list. Request to join: the organiser approves each person. Request sent: waiting. Event cancelled: off.
- On it:
  - One button and one line under it, always in the same place
- Taps:
  - Going: You are going
  - Cancel: gives your place to the first on the waitlist
  - Join waitlist: You are Nth
- Rules:
  - The waitlist moves up by itself, with a push.
  - Anyone can cancel until the start.
- Odd cases:
  - (Proposed) Two people tap the last place at once: one gets it, the other sees Join waitlist at once.

### 12.8 Community page: following

`CommunityPageFollowing` · build · old number New

- When: You tapped Follow.
- On it:
  - Following, with a tick
  - Join is still there
  - Event alerts on, with Change
- Taps:
  - Join: 12.4 Community page: joined
  - Following or Change: 12.9 Your settings for one community
- Rules:
  - A follower hears about events but does not count as a member.
- Odd cases:
  - Joining later keeps your alert settings.

### 12.9 Your settings for one community

`CommunitySettings` · build · old number New

- When: You tapped Joined, Following, Change or Show my name.
- On it:
  - Alerts for events and for announcements
  - Show my name, off at the start
  - Leave
- Taps:
  - A switch: changes at once, no Save
  - Leave Margin Notes: 12.10 Leave: are you sure
  - Back: 12.4 Community page: joined
- Rules:
  - Your name is hidden until you turn it on, community by community.
  - Reminders for events you go to are set in 7.3 Profile and settings, not here.
  - Names are hidden until you turn them on. The app asks once, at your first Going: 12.14 Show your name?.
- Odd cases:
  - (Proposed) A follower sees Unfollow in place of Leave, with no check.
  - (Proposed) No organiser settings here. Those are on page 13.

### 12.10 Leave: are you sure

`LeaveCommunity` · build · old number New

- When: You tapped Leave.
- On it:
  - What stops and what you keep
  - An event you are still going to, if there is one
  - Leave and Stay
- Taps:
  - Leave: 12.3 Community page
  - Stay: 12.9 Your settings for one community
- Rules:
  - Your place at an event stays until you cancel it.
- Odd cases:
  - (Proposed) You are its organiser: Leave is off, with a line to message the Commotion team.

### 12.11 Report a community or event

`ReportCommunity` · build · old number New

- When: You tapped Report at the end of a community or event page.
- On it:
  - Five reasons, safety first
  - What to do if you are in danger now
  - Send report
- Taps:
  - Send report: 8.13 Report sent
  - Close: back to the page
- Rules:
  - The organisers are never told who reported.
  - The same screen for an event, with the event's name.
- Odd cases:
  - (Proposed) Safety reports go to the top of the team's list.

### 12.12 Event page: on now

`EventNow` · build · old number New

- When: From 30 minutes before the start until the end, for someone who is going.
- On it:
  - On now, and until when
  - Check in
- Taps:
  - Check in: 9.1 Your code
- Rules:
  - Check in shows only within 150 m of the café. Elsewhere the button is Route.
  - Being there counts once, from the barista's scan.
- Odd cases:
  - (Proposed) Already scanned: "You are checked in" with a tick, and no button.
  - (Proposed) Not going, and there is room: "Walk in" with the same line about the counter.

### 12.13 Event page: over

`EventOver` · build · old number New

- When: The event has ended.
- On it:
  - How many people came, never who
  - Your XP, if you were scanned
  - A way to the next event
- Taps:
  - See what is next: 12.3 Community page
- Rules:
  - The perk and Who is going are gone.
- Odd cases:
  - (Proposed) You said you were going but were not scanned: "We did not see you at the counter", with a way to 7.10 Help.
  - Nobody loses XP for not coming.

### 12.14 Show your name?

`EventNameAsk` · build · old number New

- When: The first time you tap Going, once for each person.
- On it:
  - Why you are asked
  - Two equal buttons
  - Where to change it later
- Taps:
  - Show my name: EventPage, with your name under Who is going
  - Keep it hidden: 12.6 Event page
- Rules:
  - Closing it means hidden. It never comes back.
  - Your answer counts for every community, until you change one in 12.9 Your settings for one community.
  - It never shows together with 18.3 Ask for notifications: that one waits for your next punch.
- Odd cases:
  - An event that needs approval: it asks when you tap Request to join.

### 12.15 Communities tab: you organise one

`CommunitiesManagedOne` · proposed

- When: You organise one community and tap View all communities on its page. Opening the tab itself takes you to 13.1.
- On it:
  - Managed by you, at the top: the mark, the name and the one thing that needs you
  - The rest of the tab, as on 12.1
  - No + button
- Taps:
  - Managed by you row: 13.1 Community page: organiser view
  - Everything else: As on 12.1
- Rules:
  - The line shows one thing, the first that is true: people waiting for your answer, a café that has not answered, then your next event.
  - A line that waits on someone is in the caution colour.
  - A community listed here is not repeated under Your communities.
  - The role is still called organiser. "Managed by you" is only this section's title.
- Odd cases:
  - Nothing is waiting and no event is planned: the line reads "No event planned".

### 12.16 Communities tab: you organise two

`CommunitiesManagedTwo` · proposed

- When: (Proposed) You organise two or more communities and open the Communities tab.
- On it:
  - Managed by you, with one row per community
  - The rest of the tab, as on 12.1
- Taps:
  - Managed by you row: 13.1 Community page: organiser view, for that community
- Rules:
  - (Proposed) With two or more you land on the tab, because the app cannot know which one you want.
  - Rows that need you come first, then by next event.
- Odd cases:
  - You stop organising all but one: the tab opens on that community again.
- Open question for the owner: with two or more communities I open the tab, not one of the pages. OK?

### 12.17 Submit your community

`SubmitCommunity` · proposed

- When: You tap + on the Communities tab, or "Run a community? Submit it" on 12.2.
- On it:
  - Community name
  - What kind, from the kinds on Discover
  - About, up to 400 characters, as on 13.2
  - Instagram or WhatsApp group link
  - Roughly how many people, and how often you meet
  - Send for approval
- Taps:
  - Send for approval: 12.18 Sent
  - Close: ~12.1 Communities tab. What you typed is kept as a draft.
- Rules:
  - The Commotion team approves or declines every request. Nothing is listed until then.
  - The person who sends it becomes the first organiser. The team adds co-organisers, up to three.
  - The name is fixed once approved, as on 13.2.
  - Listing is never paid for.
  - One request at a time per person.
- Odd cases:
  - A name already taken: the field turns red with "A community already has this name".
  - A link that is not Instagram or a WhatsApp group: "Use an Instagram or WhatsApp group link".
  - No internet: "Could not send. Try again", and everything you typed stays.
  - (Proposed) No kind fits: pick the closest one. The team can add a kind.

### 12.18 Community sent

`SubmitCommunitySent` · proposed

- When: Right after you send a community for approval.
- On it:
  - (Proposed) That it was sent, and that the team answers within 7 days
  - What happens next, in three steps
- Taps:
  - Back to Communities, Close: 12.19 Communities tab: request waiting
- Rules:
  - Nothing is listed yet. Nobody else can see the request.
- Open question for the owner: I wrote that the team answers within 7 days. Is that right?

### 12.19 Communities tab: request waiting

`CommunitiesWaiting` · proposed

- When: You sent a community for approval and the team has not answered.
- On it:
  - One row in place of the +: the name and "We are looking at it"
  - The rest of the tab, as on 12.1
- Taps:
  - The row: 12.20 Your request
- Rules:
  - One request at a time per person, so the + is hidden while one waits.
  - The row has the caution colour: it is waiting on someone.
- Odd cases:
  - You have joined nothing: the row sits above the line from 12.2.

### 12.20 Your request

`SubmitCommunityWaiting` · proposed

- When: You tap the waiting row on the Communities tab.
- On it:
  - When you sent it and when to expect an answer
  - Everything you sent
  - Withdraw request
- Taps:
  - Withdraw request: Asks once, "Withdraw your request?". Yes takes it back and the + returns on 12.1.
  - Back: 12.19 Communities tab: request waiting
- Rules:
  - A request cannot be edited while the team is looking at it.
  - Withdrawing is not held against you. You can send again at once.

### 12.21 Community not approved

`SubmitCommunityDeclined` · proposed

- When: You open the push that says your community was not approved.
- On it:
  - The team's reason, in their own words
  - Send again
- Taps:
  - Send again: 12.17 Submit your community, with what you sent filled in
  - Back to Communities: 12.1 Communities tab, with the + back
- Rules:
  - The team always gives a reason.
  - You can send again as often as you like, once something has changed.
- Odd cases:
  - (Proposed) The team turned it down for breaking the rules: Send again is hidden and the screen says so.

## 13 Organiser

What a community's organiser does: keep the page right, propose events, tell people things, and look after who comes.

Who uses it: One to three organisers per community, approved by the Commotion team. They use their own phone, signed in with their own Google or Apple account. The team links them with a one-time link.

- Organisers never mark who came. Only a barista's scan does.
- They never see phone numbers or a member list.
- Every event needs the host café's yes.
- There is no separate organiser app: the same community page with more buttons.
- An organiser of one community lands on it when they open the Communities tab. The role is still called organiser.

### 13.1 Community page: organiser view

`CommunityPageOrganiser` · changed · old number C10b

- What changed: Changed 19 Dec: this is where the Communities tab opens for an organiser.
- When: You organise one community and open the Communities tab: you land here, with no list first. Also when you tap a Managed by you row.
- On it:
  - The public page, plus an Organiser chip
  - Propose an event, Edit page, Announce, Manage your events
- Taps:
  - Propose an event: 13.5 Propose an event
  - Edit page: 13.2 Edit the page
  - Announce: 13.3 Write an announcement
  - Manage your events: 13.6 Your events
  - View all communities: 12.15 Communities tab: you organise one
- Rules:
  - You see the same page as everyone, so you know what they see.
  - The back button reads "View all communities" and leads to the tab.
  - Organisers are the people communities depend on, so this is the shortest way in the app.
- Odd cases:
  - (Proposed) You organise two or more: the tab opens on 12.16 instead.
  - A community just approved shows 13.13 until its first three things are done.

### 13.2 Edit the page

`EditCommunity` · build · old number New

- When: You tapped Edit page.
- On it:
  - Your mark
  - What you are, About, WhatsApp link
  - Up to 6 photos
  - Who the organisers are
- Taps:
  - Save page: 13.1 Community page: organiser view
  - Close: asks if you changed something
- Rules:
  - The name is fixed. Changing it goes through the Commotion team.
  - (Proposed) Changes show at once.
  - About: 400 characters. Photos: 6.
- Odd cases:
  - (Proposed) The link is not a WhatsApp group link: the field says so.
  - (Proposed) Two organisers edit at once: the second sees "Omar changed this page" and what is new.

### 13.3 Write an announcement

`WriteAnnouncement` · build · old number New

- When: You tapped Announce.
- On it:
  - Up to 300 characters
  - A link to one event, if you want
  - How many people it goes to
- Taps:
  - Post announcement: 13.4 Announcement posted
  - Close: asks if you typed something
- Rules:
  - Goes to members, and to followers with alerts on.
  - It stays on the page.
  - One a day. Messages about a changed or cancelled event do not count.
- Odd cases:
  - (Proposed) Already posted today: the button is off and says when you can post again.

### 13.4 Announcement posted

`AnnouncementPosted` · build · old number New

- When: It went out.
- On it:
  - Where it shows
  - Delete, in case of a mistake
- Taps:
  - See it on the page: 13.1 Community page: organiser view
  - Delete announcement: takes it off the page
- Rules:
  - A push that is already sent cannot be called back.

### 13.5 Propose an event

`ProposeEvent` · build · old number C10a

- When: You tapped Propose an event.
- On it:
  - Title, description, café, date and time
  - Places, 4 to 60
  - Open, or you approve each person
  - Repeats
  - A note to the café
  - Your earlier requests
- Taps:
  - Send to Juniper: the request is sent and shows as waiting in 13.6 Your events
- Rules:
  - The café has 48 hours. No answer means no.
  - Only partner cafés, and only inside their hours.
- Odd cases:
  - The café is closed then: that time cannot be picked.
  - (Proposed) A repeating event: the café says yes once for the whole run.

### 13.6 Your events

`OrganiserEvents` · build · old number New

- When: You tapped Manage your events.
- On it:
  - Every event you run, soonest first
  - Its state: accepted, waiting, declined
  - How many are going, or how many want to join
- Taps:
  - An accepted event: 13.7 Manage one event
  - One with people waiting: 13.10 Approve people
  - A declined one: ProposeEvent, filled in
  - Propose an event: 13.5 Propose an event
- Rules:
  - Amber is waiting on the café. Red is declined.
- Odd cases:
  - (Proposed) No answer in 48 hours: it shows "No answer from Juniper" and opens a new request.

### 13.7 Manage one event

`ManageEvent` · build · old number New

- When: You tapped an event the café accepted.
- On it:
  - Places taken
  - What the café gives
  - Change, announce, door QR, see the page
  - Cancel event
- Taps:
  - Change details: 13.8 Change an event
  - Announce it: 13.3 Write an announcement
  - Door QR: a code to show or print
  - See the event page: 12.6 Event page
  - Cancel event: 13.9 Cancel an event
- Rules:
  - The door QR opens the community, ready to join. It does not check anyone in.
- Odd cases:
  - (Proposed) During the event: how many have been scanned shows here too.

### 13.8 Change an event

`ChangeEvent` · build · old number New

- When: You tapped Change details.
- On it:
  - A warning as soon as you touch the time or café
  - Date, start, end, café, places, description
- Taps:
  - Send to Juniper: 13.7 Manage one event
  - Close: asks if you changed something
- Rules:
  - A new time or café is a new request. The old one stands until the café says yes.
  - Places and description change at once.
  - Time and café are locked in the last 3 hours. You can still cancel.
- Odd cases:
  - Only places or description changed: the button says Save.
  - (Proposed) Less than 3 hours to go: time and café are locked, you can only cancel.

### 13.9 Cancel an event

`CancelEvent` · build · old number New

- When: You tapped Cancel event.
- On it:
  - What will happen and how many people it reaches
  - A reason, if you want
  - Cancel event and Keep event
- Taps:
  - Cancel event: 13.6 Your events
  - Keep event: 13.7 Manage one event
- Rules:
  - It cannot be undone, so it always asks.
- Odd cases:
  - (Proposed) A repeating event: asks whether you mean this one or all that are left.

### 13.10 Approve people

`ApproveRequests` · build · old number New

- When: Your event needs approval and people have asked.
- On it:
  - Places taken
  - Each person: name and events of yours they came to
  - Approve and Decline
- Taps:
  - Approve: they are going, and get a push
  - Decline: they get a push
- Rules:
  - For women-only or 18+ events.
  - You see a name and past events, never a number.
- Odd cases:
  - (Proposed) Nobody answers before the event: the requests close and people are told.

### 13.11 Approve people: event full

`ApproveRequestsFull` · build · old number New

- When: All places are taken and people still ask.
- On it:
  - A line that says it is full
  - Waitlist in place of Approve
- Taps:
  - Waitlist: they join the waitlist
  - Decline: they get a push
- Rules:
  - (Proposed) The waitlist order is the order you approve.
- Odd cases:
  - (Proposed) You raise the number of places in 13.8 Change an event: the waitlist moves up at once.

### 13.12 Approve people: nobody waiting

`ApproveRequestsNone` · build · old number New

- When: Every request has an answer.
- On it:
  - How many are going
  - That new requests come with a push
- Taps:
  - Share the event: the phone's share sheet

### 13.13 Community page: just approved

`CommunityPageFresh` · proposed

- When: You open the push that says your community is approved, and every time you open the Communities tab until the three things are done.
- On it:
  - The name, the kind and the Organiser chip
  - A line that it is approved
  - Get started: add your mark, write About, propose your first event
  - Empty sections where the page will fill in
- Taps:
  - Add your mark, Write About: 13.2 Edit the page
  - Propose your first event: 13.5 Propose an event
  - View all communities: 12.15 Communities tab: you organise one
- Rules:
  - From now on the Communities tab opens here, as for any organiser of one community.
  - A prompt goes when its thing is done. When all three are done this becomes 13.1.
  - (Proposed) The About from your request is waiting in 13.2 as a draft.
  - The community is in Discover from the moment it is approved, with its initials as the mark.
- Odd cases:
  - You close the app before doing anything: the prompts are still here next time.

## 14 Café owner

The owner's own area, on their own phone: how the café is doing, requests to answer, reviews to reply to, and how it looks on the map.

Who uses it: Café owners, on their own phone, signed in with their own Google or Apple account. The team links them with a one-time link. Baristas never see this.

- No PIN here. The PIN is only for the counter phone.
- In Phase 1 the Commotion team changes hours, photos, staff and the punch card.
- Owners never see a customer's phone number.

### 14.1 Manage café

`ManageCafe` · changed · old number New

- What changed: Changed 25 December 2026: a row for the counter phone, as in the app.
- When: You tapped Manage Grove Coffee in Profile.
- On it:
  - Last 7 days: visits, punches, rewards, new cards, each against the week before
  - Visits by day
  - What needs you, with a count
  - Icon and colour, counter phone, punch card, staff
- Taps:
  - Events: 14.3 Event request
  - Reviews: 14.4 Your café's reviews
  - Icon and colour: 14.8 Icon and colour
  - Counter phone: 14.10 Counter phone
  - Message the Commotion team: WhatsApp
- Rules:
  - (Proposed) Numbers are for the last 7 full days and update every hour.
  - Punch card and Staff are for reading only.
  - Build these four numbers, and show them to a real café owner before the pilot.
- Odd cases:
  - (Proposed) More than one café: a switch next to the name.

### 14.2 Manage café: first week

`ManageCafeFirstWeek` · changed · old number New

- What changed: Changed 24 and 25 December 2026: the button opens 14.10, and the list has a row for the counter phone.
- When: The café was just added and nobody has been scanned.
- On it:
  - What will show here
  - Set up the counter phone
- Taps:
  - Set up the counter phone, or Counter phone in the list: 14.10 Counter phone
  - Icon and colour: 14.8 Icon and colour
- Rules:
  - No zeros and no empty chart.
- Odd cases:
  - Changes to 14.1 Manage café after the first scan.

### 14.3 Event request

`OwnerEventRequest` · build · old number New

- When: A community asked to hold an event here.
- On it:
  - Who asks and how many events they have held
  - What, when, how many people
  - Their note
  - What you give people who come
  - Accept and Decline
- Taps:
  - Accept event: 14.1 Manage café, and the organiser gets a push
  - Decline: asks for a reason, then 14.1 Manage café
- Rules:
  - The same request is on the counter phone (17.1). The first answer counts.
  - Only the café sets an event perk. Commotion never does.
- Odd cases:
  - No answer in 48 hours: it lapses and leaves the list.

### 14.10 Counter phone

`CounterCode` · proposed

- When: You tapped Counter phone in Manage café (14.1), or Set up the counter phone in your first week (14.2). You are on your own phone.
- On it:
  - The code: 8 letters and numbers, and how long it still works
  - Three steps for the other phone
  - The counter phone you have now, with Turn off
  - Make a new code
- Taps:
  - Make a new code: a new code, and the old one stops working
  - Turn off: asks first, on this screen: "Turn off this counter phone?"
  - Back: Manage café, 14.1 or 14.2
- Rules:
  - (Proposed) A code is made when you tap, never just by opening the screen. Before the first one there is one burgundy button, Make a code, and no code.
  - It works once, for 10 minutes, and stops after five wrong tries.
  - It is typed on the counter phone, not scanned.
  - Only an owner of this café can see it. Nobody signs in on the counter phone.
  - Turning off works from here because the counter phone may be lost. That phone then shows 15.5.
- Odd cases:
  - The code ran out while you looked at it: "This code has run out. Make a new one."
  - (Proposed) The counter phone took the code: this screen says so, and the code goes.

### 14.4 Your café's reviews

`OwnerReviews` · build · old number New

- When: You tapped Reviews.
- On it:
  - Score, count and rank
  - Filter: no reply yet, all, reported
  - Each review with Reply and Report
- Taps:
  - Reply: 14.5 Reply to a review
  - Edit reply: 14.5 Reply to a review
  - Report: 14.6 Report a review
- Rules:
  - You cannot remove or hide a review.
- Odd cases:
  - Fewer than 5 reviews: no score, only New.

### 14.5 Reply to a review

`ReviewReply` · build · old number New

- When: You tapped Reply.
- On it:
  - The review you are answering
  - Your reply, up to 300 characters
  - Whose name shows
- Taps:
  - Post reply: 14.4 Your café's reviews
  - Close: asks if you typed something
- Rules:
  - (Proposed) One reply per review. You can edit or delete it.
  - The customer gets a push.
  - Up to 300 characters.
- Odd cases:
  - (Proposed) The customer changes the review after your reply: the reply stays and you get a push.

### 14.6 Report a review

`ReportReview` · build · old number New

- When: You tapped Report.
- On it:
  - Five reasons, pick one
  - A note for the Commotion team
  - What happens to the review meanwhile
- Taps:
  - Send report: 14.7 Report sent
- Rules:
  - The review stays up while the team checks.
  - A low score is not a reason.
- Odd cases:
  - (Proposed) Already reported: the button says Reported and is off.

### 14.7 Report sent

`ReportSent` · build · old number New

- When: The report went to the Commotion team.
- On it:
  - When you will hear back
- Taps:
  - Back to reviews: 14.4 Your café's reviews
- Rules:
  - (Proposed) You get a push with the decision.
  - An answer within 3 days.

### 14.8 Icon and colour

`CafeLook` · build · old number New

- When: You tapped Icon and colour.
- On it:
  - Your café on its street, changing as you pick
  - Eight buildings
  - Six colours
  - What stays the same, and why
- Taps:
  - A building or colour: changes the picture at once
  - Save the new look: 14.9 Icon and colour: saved
- Rules:
  - Nothing changes for others until you save.
  - One change every 30 days. The Commotion team can change it at any time.
- Odd cases:
  - (Proposed) You close without saving: the old look stays.
- For the builder: Try it: the buildings and colours on this board work in the preview.

### 14.9 Icon and colour: saved

`CafeLookSaved` · build · old number New

- When: You saved.
- On it:
  - A line that says it is live
- Taps:
  - Back to Manage café: 14.1 Manage café
- Rules:
  - Everyone sees it the next time their map loads.
- Odd cases:
  - (Proposed) No internet: it says not saved yet, and keeps your pick.

## 15 Counter phone

One phone stays at the counter. It is set up once, with a code the owner shows on their own phone. Baristas tap their name and enter a PIN.

Who uses it: Baristas, and owners when they work the counter.

- A PIN opens counter jobs only, never owner actions.
- Every punch records who gave it.
- It locks at the end of a shift and after 10 minutes without use.
- Staff mode has a burgundy band, no tab bar and 56 px buttons, so it is never mistaken for the customer app.
- Nobody signs in on the counter phone. An owner sets it up and turns it off from their own phone: 14.10.
- Boards 15.3 and 15.4 are switched off since 24 Dec 2026. They keep their numbers and sit at the end of the page.

### 15.1 Set up this phone

`CounterSetup` · changed · old number 18

- What changed: Changed 24 December 2026: the code from the owner's phone is typed here. Nobody signs in on this phone.
- When: You tapped Make this a café's counter phone in Profile (7.3), on the phone that will stay at the counter.
- On it:
  - Where the code comes from
  - One field for the code: 8 letters and numbers
  - That you are signed out here, when you were signed in
  - Set up this phone, off until the code is complete
- Taps:
  - Set up this phone: 15.6 Tap your name
  - Back: 7.3 Profile and settings
- Rules:
  - The owner shows the code on their own phone, 14.10. The owner never signs in here.
  - The code is typed, not scanned.
  - It works once, for 10 minutes, and stops after five wrong tries.
  - (Proposed) One counter phone per café at a time.
- Odd cases:
  - Wrong code, too many tries, or out of date: 15.12.
  - (Proposed) Another phone is already the counter: the owner turns it off on 14.10.

### 15.2 Turn off counter mode

`CounterOff` · changed · old number 20a

- What changed: Changed 24 December 2026: it says where an owner turns it off. Nobody signs in here.
- When: Someone tapped Turn off counter mode.
- On it:
  - That only an owner can do this, and where: on their own phone
  - Keep counter mode
- Taps:
  - Keep counter mode: 15.6 Tap your name
  - Back: 15.6 Tap your name
- Rules:
  - Nobody signs in on this phone. The owner turns it off on 14.10, on their own phone.
  - Once it is off, this phone shows 15.5 as soon as it is used again.

### 15.5 Turned off from elsewhere

`CounterTurnedOff` · changed · old number 20b

- What changed: Changed 24 December 2026: the button goes to the map, and an owner sets it up again with a new code.
- When: An owner turned this counter off on 14.10, or the Commotion team did.
- On it:
  - What happened and who can set it up again
- Taps:
  - Go to the map: 5.1 Map: nearest café in focus
- Rules:
  - Used when a counter phone is lost.
  - It is an ordinary phone again, and nobody is signed in on it.
- Odd cases:
  - Mid-scan: the last confirmed punch is kept, nothing else.

### 15.12 Set up this phone: every problem

`CounterSetupStates` · proposed

- When: You tapped Set up this phone on 15.1 and the code did not work.
- On it:
  - Wrong code: what you typed stays, so you can fix one letter
  - Too many wrong tries: the field is empty, because that code is dead
  - Out of date: the field is empty, because the 10 minutes are over
- Taps:
  - Set up this phone: tries again, 15.6 Tap your name if the code is right
  - Back: 7.3 Profile and settings
- Rules:
  - The fifth wrong try stops the code. The owner makes a new one on 14.10.
  - The line goes when you type again.
- Odd cases:
  - A code that was replaced by a newer one counts as wrong.
  - (Proposed) No internet: the code stays, and the line says to check the connection.

### 15.6 Tap your name

`CounterNames` · build · old number 19a

- When: The phone is locked, between shifts.
- On it:
  - Everyone who works here
  - Turn off counter mode, small
- Taps:
  - Your name: 15.9 Enter your PIN
  - Turn off counter mode: 15.2 Turn off counter mode
- Rules:
  - Owners first, then baristas by name.
- Odd cases:
  - (Proposed) More than 8 names: the list scrolls.

### 15.7 Locked after 10 minutes

`CounterNamesIdle` · build · old number 19a

- When: Nobody used the phone for 10 minutes.
- On it:
  - A line that says why it is locked
- Taps:
  - Your name: 15.9 Enter your PIN
- Rules:
  - (Proposed) A half-done scan is dropped. Nothing is added.

### 15.8 No staff yet

`CounterNamesEmpty` · build · old number 19a

- When: The café was just added and has no staff.
- On it:
  - Who adds staff
- Taps:
  - Turn off counter mode: 15.2 Turn off counter mode
- Rules:
  - The Commotion team adds staff and sets PINs in Phase 1.

### 15.9 Enter your PIN

`CounterPin` · build · old number 19b

- When: You tapped your name.
- On it:
  - Your name
  - Four dots
  - Big keys
- Taps:
  - The fourth digit: 16.1 Scanner
  - Back to names: 15.6 Tap your name
- Rules:
  - The PIN is checked on the server, never kept on the phone.
- Odd cases:
  - No internet: it says so. A shift cannot start offline.

### 15.10 Shift ended

`CounterShiftEnded` · build · old number 19c

- When: You tapped End shift.
- On it:
  - Shift ended, which fades after a moment
- Taps:
  - A name: 15.9 Enter your PIN

### 15.11 PIN: every state

`CounterPinStates` · build · old number 19b

- When: Empty, two digits, wrong PIN, blocked for 5 minutes, and no PIN set.
- On it:
  - The keys stay in the same place in all five, dimmed when blocked
- Rules:
  - Five wrong tries lock that name for 5 minutes. Others can still sign in.
- Odd cases:
  - Forgot it: the Commotion team sets a new one.

### 15.3 Turn off: confirm

`CounterOffConfirm` · off · old number 20a

- What changed: Switched off, 24 Dec 2026. Nobody signs in on the counter phone. An owner turns it off on their own phone (14.10). No live screen leads here.
- When: An owner of this café signed in.
- On it:
  - What stops working
  - Turn off and Keep
- Taps:
  - Turn off counter mode: 6.9 Sign in
  - Keep counter mode: 15.6 Tap your name
- Rules:
  - The owner is signed out again either way.

### 15.4 Turn off: not an owner

`CounterOffNotOwner` · off · old number 20a

- What changed: Switched off, 24 Dec 2026. Nobody signs in on the counter phone. An owner turns it off on their own phone (14.10). No live screen leads here.
- When: The account that signed in does not own this café.
- On it:
  - That this account cannot do it
- Taps:
  - Sign in as owner: try another account
  - Back: 15.6 Tap your name
- Rules:
  - It does not say who the owner is.

## 16 Staff scan

Scan, set the drinks, confirm. Two taps, under five seconds.

Who uses it: Baristas on shift.

- One scan covers up to 20 drinks. The café can set a lower number.
- Each code works once. Scanning it again adds nothing.
- The last punch can be undone for 10 minutes.
- Staff cannot earn punches or XP where they work.
- Boards 16.12 to 16.14 are switched off since 24 Dec 2026. They keep their numbers. Someone new scans the café's printed code, signs in, and the barista scans them as usual.

### 16.1 Scanner

`StaffScanner` · changed · old number 12

- What changed: Changed 24 December 2026: no "Add a new customer".
- When: A shift is on.
- On it:
  - Who is on shift
  - The camera
  - Undo last punch, with minutes left
  - End shift
- Taps:
  - Scan a code: 16.3 Set the drinks
  - Undo last punch: 16.9 Added, with undo
  - End shift: 15.10 Shift ended
- Rules:
  - This is the screen staff mode always returns to.
  - A shift lasts 12 hours at most, then the phone locks to the names.
  - No settings icon. Nothing in staff mode needs one.
  - Someone new scans the café's printed code, signs in on their own phone, and is scanned here as usual.
- Odd cases:
  - Dark counter: the torch button is at the top of the camera.

### 16.2 Scanner: camera off

`StaffScannerCameraOff` · changed · old number 21a

- What changed: Changed 24 December 2026: no "Add a new customer".
- When: The phone does not let Commotion use the camera.
- On it:
  - Why the camera is needed
  - Allow camera
- Taps:
  - Allow camera: the phone's own question
- Odd cases:
  - Blocked for good: the button opens phone settings.

### 16.3 Set the drinks

`StaffScanResult` · changed · old number 13a

- What changed: Changed 24 December 2026: no phone number under the customer's name.
- When: A good code was scanned.
- On it:
  - Who it is and their card
  - Number of drinks, starting at 1
  - What will be added, in words
- Taps:
  - Add: 16.9 Added, with undo
  - Cancel: 16.1 Scanner
- Rules:
  - The phone buzzes once when it lands.
- Odd cases:
  - More drinks than cups left: the rest go on a new card, and the line says so.
  - More than 10 drinks: it works, and the Commotion team sees it.

### 16.4 Customer has a reward ready

`StaffScanReward` · changed · old number 13b

- What changed: Changed 24 December 2026: no phone number under the customer's name.
- When: The customer has a full card.
- On it:
  - Reward ready in pink
  - Redeem as the main button
  - Add punches instead
- Taps:
  - Redeem free drink: 16.1 Scanner
  - Add instead: 16.9 Added, with undo
- Rules:
  - Any other drinks in the order go on a new card.
- Odd cases:
  - Used or expired: see 16.6 Reward problems.

### 16.5 A code that cannot be used

`StaffScanProblem` · build · old number 21b

- When: The scan was read but refused.
- On it:
  - What is wrong
  - What to tell the customer
  - Scan again
- Taps:
  - Scan again: 16.1 Scanner
- Rules:
  - Nothing was added. Every version says so.

### 16.6 Reward problems

`StaffRewardProblems` · changed · old number 23

- What changed: Changed 24 December 2026: no phone number under the customer's name.
- When: The reward was already used, or it ran out.
- On it:
  - An amber line in place of Redeem, with the date
- Taps:
  - Add instead: 16.9 Added, with undo
- Rules:
  - A reward ends after 90 days.
- Odd cases:
  - Two counters scan the same reward at once: the second sees "already used".

### 16.7 All seven scan problems

`StaffScanProblems` · build · old number 21b

- When: Not a Commotion code, out of date, signed out, already used, undone, staff at this café, no connection.
- On it:
  - Its own icon for each
  - Amber when the customer can fix it, red for no connection
- Rules:
  - The words tell the barista what to say out loud.

### 16.8 Scanned twice

`StaffRepeatScan` · build · old number 21c

- When: The same code was scanned again within its 30 seconds.
- On it:
  - The first result again
  - That nothing was added twice
- Taps:
  - Scan next customer: 16.1 Scanner
- Rules:
  - Safe to scan again when unsure.

### 16.9 Added, with undo

`StaffUndo` · build · old number 15a

- When: Punches were just added.
- On it:
  - Who, how many, when and by whom
  - Minutes left to undo
- Taps:
  - Scan next customer: 16.1 Scanner
  - Undo last punch: 16.10 Undo: confirm
- Rules:
  - Only the last punch, for 10 minutes.
- Odd cases:
  - The undo time runs out while the screen is open: the button gives way to 16.11 Undo refused.

### 16.10 Undo: confirm

`StaffUndoConfirm` · build · old number 15b

- When: You tapped Undo.
- On it:
  - What comes off: punches, reward and XP
- Taps:
  - Undo 2 punches: 16.1 Scanner
  - Keep the punches: 16.9 Added, with undo
- Rules:
  - The customer sees it in their card history.

### 16.11 Undo refused

`StaffUndoRefused` · build · old number 22

- When: More than 10 minutes, a newer visit, or the reward is already used.
- On it:
  - The reason, where the button was
- Taps:
  - Scan next customer: 16.1 Scanner
- Rules:
  - (Proposed) For anything older, the café messages the Commotion team.

### 16.12 Add a customer

`StaffAddCustomer` · off · old number 14

- What changed: Switched off, 24 Dec 2026. Nobody is added by phone number. Someone new scans the café's printed code, signs in (6.9) and is scanned as usual (16.1). No live screen leads here.
- When: Someone without the app wants a card.
- On it:
  - Their number, with +92 there
  - Drinks in this order
  - A reminder to ask first
- Taps:
  - Send invite: 16.13 Customer added
  - Close: 16.1 Scanner
- Rules:
  - Ask before adding a number.
  - Their first punch is waiting when they sign in.
- Odd cases:
  - A wrong number: the field says what is missing.

### 16.13 Customer added

`StaffAddResult` · off · old number 24

- What changed: Switched off, 24 Dec 2026. Nobody is added by phone number. Someone new scans the café's printed code, signs in (6.9) and is scanned as usual (16.1). No live screen leads here.
- When: The invite went out.
- On it:
  - Their card and its punches
  - Which number got the link, partly hidden
- Taps:
  - Scan next customer: 16.1 Scanner
- Rules:
  - The full number is never shown again.

### 16.14 Add a customer: every result

`StaffAddResults` · off · old number 24

- What changed: Switched off, 24 Dec 2026. Nobody is added by phone number. Someone new scans the café's printed code, signs in (6.9) and is scanned as usual (16.1). No live screen leads here.
- When: Added, added but not sent, already on Commotion, belongs to staff, not a valid number.
- On it:
  - What happened and what to say
- Rules:
  - Already on Commotion: the punch goes on their card and no link is sent.

## 17 Staff events

What the counter sees when a community asks for an event, and while one is on.

Who uses it: Owners answer requests with their own PIN. Baristas scan people in.

- Scans count from 30 minutes before the start until the end.
- A scan can have no drinks at an event, and only then.
- Walk-ins count while there is room.

### 17.1 Event request

`StaffEventRequest` · build · old number 17

- When: A community asked, and an owner opened it on the counter phone.
- On it:
  - The same as 14.3 Event request, in staff mode
- Taps:
  - Accept event: 16.1 Scanner
  - Decline: 16.1 Scanner
  - Close: 16.1 Scanner
- Rules:
  - Owners only. A barista's PIN does not show it.
  - 48 hours to answer.
- Odd cases:
  - (Proposed) Already answered on the owner's own phone: it says who answered and when.

### 17.2 Scan: on the list

`StaffEventScan` · build · old number 16a

- When: You scan someone who said they are going.
- On it:
  - How many are in
  - That they are on the list
  - Drinks, with the event perk counted
- Taps:
  - Check in, add: 16.9 Added, with undo
  - Check in without a drink: 16.1 Scanner
- Rules:
  - Being there and the punches are saved together or not at all.
- Odd cases:
  - Scanned a second time for more drinks: a normal visit, no second check-in.

### 17.3 Scan: walk-in

`StaffEventScanWalkin` · build · old number 16b

- When: They are not on the list and there is room.
- On it:
  - Walk-in, and places left
- Taps:
  - Check in, add: 16.9 Added, with undo
- Rules:
  - Walk-ins count the same as people on the list.
- Odd cases:
  - (Proposed) The event needs approval: walk-ins are a normal visit only.

### 17.4 Scan: event full

`StaffEventScanFull` · build · old number 16c

- When: They are not on the list and it is full.
- On it:
  - That it is full
  - A normal visit, with normal punches
- Taps:
  - Add: 16.9 Added, with undo
- Rules:
  - No event perk and no event XP.

## 18 Permissions, offline and errors

What people see when the phone asks, when there is no internet, while things load, and when something breaks.

Who uses it: Customers. The counter phone has its own, in 16.5 and 16.7.

- Ask for a permission only at the moment it helps, and say why first.
- "Not now" always works. Nothing important is behind a permission.
- Say what still works, not only what does not.
- The check-in code must work with no internet.

### 18.1 Ask for location

`AskLocation` · build · old number New

- When: The first time you open Explore.
- On it:
  - What it is for
  - What happens without it
  - Use my location and Not now
- Taps:
  - Use my location: the phone's own question, then LitBlock
  - Not now: 5.9 Location off
- Rules:
  - Our screen comes first, because the phone asks only once or twice.
  - While the app is open only, never in the background.
- Odd cases:
  - (Proposed) You said "only this once": it asks again next time, from 5.9 Location off.

### 18.2 Location blocked

`AskLocationBlocked` · build · old number New

- When: You tapped Turn on, but the phone no longer lets us ask.
- On it:
  - Where the setting is
  - Open settings
- Taps:
  - Open settings: the phone's settings
  - Carry on without it: 5.9 Location off
- Rules:
  - When you come back with it on, the map is already sorted.

### 18.3 Ask for notifications

`AskNotifications` · build · old number New

- When: Right after your first punch, or the first time you say you are going to an event.
- On it:
  - Three real examples of what we send
  - Turn on and Not now
- Taps:
  - Turn on notifications: the phone's own question, then back
  - Not now: 7.1 Home
- Rules:
  - Never on first launch.
  - Asked a second time after your first full card, then never again.
- Odd cases:
  - (Proposed) Not now: we ask once more after your first full card, then never.

### 18.4 Saved cards still show

`OfflineWallet` · changed · old number New

- What changed: Changed 19 Dec: opens as a page, with a back arrow, the title Wallet and no tab bar.
- When: No internet, and you have opened the app before.
- On it:
  - A line with the time of the last update
  - Your cards as they were
  - Your check-in code
- Taps:
  - Show my check-in code: 18.5 The code still works
  - A card: 10.3 One punch card, as it was
  - Back: The screen you came from
- Rules:
  - The same line shows on Home, Communities and the Leaderboard.
- Odd cases:
  - Back online: the line goes and the numbers update in place.

### 18.5 The code still works

`OfflinePass` · build · old number New

- When: You check in with no internet on your phone.
- On it:
  - The same code and timer
  - That punches show up later
- Taps:
  - The barista scans it: added on their phone, you see it when you are back online
- Rules:
  - The code is made on your phone, so it needs no signal.
- Odd cases:
  - The counter phone is offline too: nothing can be added. See 16.7 All seven scan problems.

### 18.6 Nothing saved to show

`OfflineFull` · changed · old number New

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13.
- When: No internet, and this screen was never loaded.
- On it:
  - What needs the internet
  - What works without it
- Taps:
  - Try again: 5.1 Map: nearest café in focus
  - Show my check-in code: 18.5 The code still works
- Rules:
  - (Proposed) It also tries again by itself when the signal returns.

### 18.7 Loading: lists and cards

`LoadingList` · changed · old number New

- What changed: Changed 19 Dec: opens as a page, with a back arrow, the title Wallet and no tab bar.
- When: Data takes longer than 300 ms.
- On it:
  - Grey shapes where things will be
  - The title and tab bar, already real
- Taps:
  - Any tab: works while it loads
  - Back: The screen you came from
- Rules:
  - No spinner, and no shimmer.
  - Shapes match the real layout, so nothing jumps.
- Odd cases:
  - (Proposed) After 10 seconds: 18.9.

### 18.8 Loading: the map

`LoadingMap` · changed · old number New

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar.
- When: The map is waiting for cafés.
- On it:
  - The streets, already drawn
  - "Finding cafés near you"
  - Grey lines in the card
- Taps:
  - A filter: works once cafés are in
- Rules:
  - Cafés light up from the front to the back as they arrive.

### 18.9 Something broke

`LoadError` · build · old number New

- When: The server did not answer, or sent something we cannot read.
- On it:
  - That it is our problem
  - That punches and rewards are safe
  - Try again
- Taps:
  - Try again: loads the same screen
  - Show my check-in code: 9.1 Your code
- Rules:
  - Plain words, no error codes.
  - The fault is reported to the team by itself.
- Odd cases:
  - (Proposed) One part of a screen fails: only that part shows "Did not load. Try again".

### 18.10 Update Commotion

`UpdateNeeded` · build · old number New

- When: This version can no longer talk to the server safely.
- On it:
  - What to do, in one button
  - That nothing is lost
- Taps:
  - Update on Google Play: the store page
- Rules:
  - Only for versions that really no longer work. Small updates never interrupt.
  - On an iPhone the button says App Store.
- Odd cases:
  - (Proposed) No internet: it does not show, and the code still works offline.
- For the builder: The server sends the oldest version it accepts. The counter phone shows the same screen, with the burgundy band.

## 19 Motion

How things move: the timings, the springs, and every interaction with what happens if you interrupt it.

Who uses it: Builders.

- Nothing here is decoration. Movement explains where something came from.
- One main thing moves at a time.
- Every movement has a version for people who ask their phone for less motion.

### 19.1 Principles, tokens and every interaction

`Motion` · changed

## 20 People and cars

Designs for life on the streets. Not on the map yet.

Who uses it: For the owner to choose from.

- They come last, as their own layer.
- They stay darker and smaller than any café.
- They go behind café icons and names, never in front.
- They stop when the phone asks for less motion, and when the battery is low.

### 20.1 People: three styles

`MoverPeople` · wait

- When: A Folded, B Rounded, C Mini. The same six people in each, at drawing size and at real map size. B, Rounded.

### 20.2 People: directions and steps

`MoverWalk` · wait

- When: Four directions and four steps make the walk.

### 20.3 Cars and other vehicles

`MoverVehicles` · wait

- When: Rickshaw, chingchi, two cars, motorbike and delivery bike, each in four directions. Start with the rickshaw, the motorbike and the small car.

## 21 Hangouts

Any person can invite a few others to meet, for example "Coffee on Sunday". Hangouts are not communities, so they get a tab of their own, where the Wallet tab used to be.

Who uses it: Customers. The person who starts a hangout is called the starter on this sheet.

- Any signed-in person can start one: a title, a day and time, a place and a number of people.
- (Proposed) Size: 2 to 8 people, not counting the starter.
- (Proposed) One open hangout of your own at a time.
- (Proposed) Up to 14 days ahead.
- The place can be anywhere. Partner cafés are offered first.
- The exact place is hidden until the starter accepts you. Before that, everyone sees only the area and the time. A place can be a home.
- People ask to join. The starter accepts or declines each one.
- (Proposed) Women only is a label the starter can set. The starter still accepts each person.
- People see of each other: first name, photo or initials, how long on Commotion, and the communities they chose to show. Never a phone number. Tapping a person opens their page: 7.12.
- (Proposed) No XP and no punches from a hangout itself. Drinks at a partner café are scanned as usual.
- (Proposed) Hangouts never show on the Explore map.
- No new accent colour. Pink, white and cyan keep their meanings.
- No swiping through people, no ratings of people, and nothing paid to meet people.

### 21.1 Hangouts tab

`Hangouts` · proposed

- When: You open the Hangouts tab and at least one hangout is open, or you have one of your own.
- On it:
  - Yours: hangouts you started or are going to. Your own shows how many people are waiting for an answer
  - Open hangouts, soonest first: title, day and time, area, places left and who started it
  - Chips: Today, This week, Women only
  - One main button: Start a hangout
- Taps:
  - A hangout of yours: 21.10 Hangout page: yours, or 21.9 if you are going
  - An open hangout: 21.6 Hangout page
  - Start a hangout: 21.3 Start a hangout
  - A chip: Narrows the list. More than one can be on.
  - Ticket: 10.1 All punch cards
  - Bell: 7.8 Notifications
- Rules:
  - Only the area shows here, never the exact place.
  - A full hangout leaves the list. It stays in Yours for the people in it.
  - (Proposed) Hangouts are not on the Explore map.
  - Room is kept above Yours for one more row later. It is not drawn.
  - (Proposed) Women only is a label on the row. The app does not check it; the starter accepts each person.
- Odd cases:
  - (Proposed) You already have an open hangout: Start a hangout opens it instead, with a line that says one at a time.
  - No internet: the last list shows with the offline banner from 18.4.
- Open question for the owner: no XP or punches from a hangout, and hangouts stay off the Explore map. OK?

### 21.2 Hangouts tab: nothing open

`HangoutsEmpty` · proposed

- When: No hangout is open and you are in none.
- On it:
  - What a hangout is, in two lines
  - Start a hangout
- Taps:
  - Start a hangout: 21.3 Start a hangout
- Rules:
  - The chips are hidden while there is nothing to filter.

### 21.3 Start a hangout

`HangoutStart` · proposed

- When: You tap Start a hangout on the Hangouts tab.
- On it:
  - What: one line, up to 60 characters
  - When: a day and a time
  - Where: opens 21.4
  - How many people, 2 to 8
  - Who can ask: everyone, or women only
  - Post hangout
- Taps:
  - Where: 21.4 Pick the place
  - Post hangout: 21.5 Hangout posted
  - Close: 21.1 Hangouts tab. Nothing is saved.
- Rules:
  - Any signed-in person can start one.
  - (Proposed) 2 to 8 people, not counting the starter.
  - (Proposed) One open hangout of your own at a time.
  - (Proposed) Up to 14 days ahead.
  - (Proposed) Women only is a label the starter sets. The starter still accepts each person.
  - (Proposed) A hangout gives no XP and no punches. Drinks at a partner café are scanned as usual.
- Odd cases:
  - Post hangout stays grey until What, When and Where are filled.
  - A time in the past: the field turns red with "Pick a time that is still to come".
  - No internet: "Could not post. Try again", and everything you typed stays.
- Open question for the owner: three choices here are mine. 2 to 8 people, one open hangout at a time, and Women only as a label the app does not check. OK?

### 21.4 Pick the place

`HangoutPlace` · proposed

- When: You tap Where on 21.3 or 21.16.
- On it:
  - Partner cafés, nearest at the top
  - Somewhere else: a place name and an area
  - Use this place
- Taps:
  - A café: Picks it
  - Use this place: Back to 21.3 with the place filled in
- Rules:
  - A hangout can be anywhere. Partner cafés are offered first.
  - A partner café gives its own area. For somewhere else, the area is required.
  - The app never shows the place name to people who are not accepted.
- Odd cases:
  - Location off: partner cafés show in rank order, without walking times.
  - Typing a place name clears the café you picked.

### 21.5 Hangout posted

`HangoutPosted` · proposed

- When: Right after you post a hangout.
- On it:
  - The row as other people see it
  - A line that the place stays hidden until you accept someone
- Taps:
  - See your hangout: 21.10 Hangout page: yours
  - Back to Hangouts: 21.1 Hangouts tab
  - Close: 21.1 Hangouts tab
- Rules:
  - The hangout is in the list at once. Nobody approves it first.
  - The first request sends you a push.

### 21.6 Hangout page

`HangoutPage` · proposed

- When: You open a hangout you have not asked to join.
- On it:
  - Title, day and time, area and places left
  - Who started it: first name, photo or initials, how long on Commotion, and the communities they chose to show
  - Who is going, by first name
  - The hangout button, see 21.7
- Taps:
  - Ask to join: 21.8 Ask to join
  - Flag: 21.19 Report
  - Back: 21.1 Hangouts tab
  - A person: 7.12 Person page
- Rules:
  - The exact place is hidden until the starter accepts you. Before that, everyone sees only the area and the time.
  - People see of each other: first name, photo or initials, how long on Commotion and the communities they show. Never a phone number.
  - No ratings of people, and nothing to swipe through.
  - Rows show first names. The full name is only on the person page.
- Odd cases:
  - The starter hid someone, or someone hid the starter: neither sees the other's hangouts.
  - A person with no photo shows their initial.

### 21.7 The six states of the hangout button

`HangoutStates` · proposed

- When: At the bottom of the hangout page, 21.6 and 21.9.
- On it:
  - 1 Ask to join
  - 2 Request sent, with Withdraw
  - 3 You are going, with Leave
  - 4 Full
  - 5 Hangout cancelled
  - 6 Hangout over
- Taps:
  - Ask to join: 21.8 Ask to join
  - Withdraw: Takes the request back at once. The button returns to Ask to join.
  - Leave: 21.18 Leave: are you sure
- Rules:
  - There is no waitlist. A full hangout opens again when someone leaves.
  - (Proposed) Not accepted: the page goes back to state 1 without a reason, and you cannot ask again for this hangout.
  - Leave is drawn in the danger colour because it gives up your place.
- Odd cases:
  - The starter changes the day, time or place: people going are asked to confirm, see 21.16.
  - The hangout fills while your request waits: the request stays, and the starter sees 21.12.

### 21.8 Ask to join

`HangoutAsk` · proposed

- When: You tap Ask to join on a hangout page.
- On it:
  - What the starter will see of you
  - (Proposed) An optional one-line note, up to 120 characters
  - Send request
- Taps:
  - Send request: 21.6 with the button at Request sent, see 21.7
  - Not now: Closes the sheet
- Rules:
  - The starter accepts or declines each person. Nobody joins without an answer.
  - You can have requests out to several hangouts at once.
- Odd cases:
  - Your first request ever: the app first asks whether to show your communities, the same question as 12.14.
  - No internet: "Could not send. Try again", and the note stays.

### 21.9 Hangout page: you are going

`HangoutGoing` · proposed

- When: The starter accepted you.
- On it:
  - The exact place, now shown
  - Open chat
  - Route, only when the place is a partner café
  - Who else is going
  - You are going, with Leave
- Taps:
  - Open chat: 21.14 Chat
  - Route: Google Maps, walking directions to the café. The app's own map draws no route.
  - Leave: 21.18 Leave: are you sure
  - A person: 7.12 Person page
- Rules:
  - The place shows only to the starter and the people accepted.
  - Somewhere that is not a partner café shows its name and area, with no Route button.
  - Rows show first names. The full name is only on the person page.
- Odd cases:
  - The starter removes you: the page goes back to 21.6 and the place is hidden again.
  - (Proposed) The place or time changed and you have not confirmed: a banner asks "Still coming?" with Yes and Leave.

### 21.10 Hangout page: yours

`HangoutMine` · proposed

- When: You open a hangout you started.
- On it:
  - Day, time, the place and how many are going
  - People waiting for your answer
  - People going
  - Open chat, Change and Cancel
- Taps:
  - Waiting card, Answer requests: 21.11 Requests
  - Open chat: 21.14 Chat
  - Change: 21.16 Change a hangout
  - Cancel: 21.17 Cancel a hangout
  - A person: 7.12 Person page
- Rules:
  - The waiting card has the caution colour as its edge while someone waits.
  - With nobody waiting, Open chat becomes the main button.
  - Open chat is hidden until you have accepted one person.
  - Rows show first names. The full name is only on the person page.
- Odd cases:
  - The hangout is over: Change and Cancel go, and the chat is read only once it closes.

### 21.11 Requests

`HangoutRequests` · proposed

- When: You tap the waiting card or Answer requests on your hangout.
- On it:
  - How many are going
  - One row per person: first name, photo or initials, how long on Commotion, the communities they show, and their note if they wrote one
  - Accept and Decline
- Taps:
  - Accept: The person is going. They get a push with the place, and join the chat.
  - Decline: The row goes. They get a plain, kind push with no reason.
  - A person: 7.15 Person page: from Requests
- Rules:
  - Requests are in the order they came in.
  - You never see a phone number or a rating. The full name is on the person page.
  - (Proposed) There is no deadline to answer. Requests still waiting when the hangout starts lapse.
- Odd cases:
  - The person withdrew: their row goes without a push to you.
  - You hid this person: their request never reaches you.

### 21.12 Requests: full

`HangoutRequestsFull` · proposed

- When: Every place is taken and someone is still waiting.
- On it:
  - A line that the hangout is full
  - Accept is grey; Decline still works
  - Change the number of people
- Taps:
  - Change the number of people: 21.16 Change a hangout
  - Decline: As on 21.11
  - A person: 7.15 Person page: from Requests
- Rules:
  - A full hangout leaves the open list, so no new requests arrive.

### 21.13 Requests: nobody waiting

`HangoutRequestsNone` · proposed

- When: You open Requests and nobody is waiting.
- On it:
  - A line that nobody is waiting
  - The people going, each with Remove
  - Open chat
- Taps:
  - Remove: Asks once, "Remove Bilal?". Yes takes them out of the hangout and the chat.
  - Open chat: 21.14 Chat
- Rules:
  - (Proposed) A removed person gets the same plain push as someone not accepted, and their place opens again.

### 21.14 Chat

`HangoutChat` · proposed

- When: You tap Open chat. The chat opens when the first person is accepted.
- On it:
  - The exact place and time, fixed at the top, with Route for a partner café
  - Messages from the starter and the people accepted
  - A line when someone joins or leaves
  - A text field and Send
- Taps:
  - Send: Posts the message
  - Route: Google Maps, walking directions
  - More: Who is here, Report, and Leave. The starter also gets Remove someone.
  - Hold a message: 21.19 Report, for that message
  - A name: 7.12 Person page
- Rules:
  - (Proposed) Text only: no photos, links that open, voice notes or calls.
  - It closes 24 hours after the hangout starts.
  - The starter can remove someone, and anyone can leave.
  - This is the only chat in the app. Communities still link their WhatsApp group.
  - Your own messages sit on the right. No accent colour is used.
- Odd cases:
  - New messages send one push per hangout, grouped, not one per message.
  - No internet: a message waits with "Not sent. Tap to try again".
  - Someone you hid is in the chat: their messages are folded behind "Hidden message".
- Open question for the owner: the chat is text only and closes 24 hours after the start. OK?

### 21.15 Chat: closed

`HangoutChatClosed` · proposed

- When: 24 hours after the hangout started, or after the starter cancelled it.
- On it:
  - The messages, read only
  - The reason it closed, in place of the text field
- Taps:
  - Hold a message: 21.19 Report, for that message
  - Back: 21.1 Hangouts tab
  - A name: 7.12 Person page
- Rules:
  - (Proposed) A closed chat can be read for 30 days, then it is deleted.
  - A cancelled hangout reads "Ayesha cancelled this hangout, so the chat is closed".

### 21.16 Change a hangout

`HangoutChange` · proposed

- When: You tap Change on your hangout.
- On it:
  - The same fields as 21.3, filled in
  - A line that says who gets a push, and whether they must confirm
  - Save changes
- Taps:
  - Where: 21.4 Pick the place
  - Save changes: 21.10 Hangout page: yours
- Rules:
  - Everyone going gets a push.
  - (Proposed) A change of day, time or place asks each person to confirm. Someone who does not confirm before the start loses their place.
  - Who can ask cannot change once someone is accepted.
  - The number of people cannot go below the number already going.
- Odd cases:
  - Only the title or the number changed: a push, and nobody has to confirm.
  - No internet: "Could not save. Try again".

### 21.17 Cancel a hangout

`HangoutCancel` · proposed

- When: You tap Cancel on your hangout.
- On it:
  - Who is told, and that the chat closes
  - Cancel hangout, in the danger colour
  - Keep it
- Taps:
  - Cancel hangout: 21.1 Hangouts tab. The hangout leaves the list.
  - Keep it: Closes the sheet
- Rules:
  - Everyone going and everyone waiting gets a push.
  - A cancelled hangout shows state 5 on 21.7 to anyone who opens it.
  - You can start a new hangout straight away.

### 21.18 Leave: are you sure

`HangoutLeave` · proposed

- When: You tap Leave on a hangout you are going to, or in its chat.
- On it:
  - What leaving does
  - Leave, in the danger colour
  - Stay
- Taps:
  - Leave: 21.1 Hangouts tab
  - Stay: Closes the sheet
- Rules:
  - Anyone can leave until the hangout starts.
  - The starter gets a push. The others see "Ayesha left" in the chat.
  - You can ask to join again, and the starter answers again.

### 21.19 Report a hangout, a person or a message

`HangoutReport` · proposed

- When: You tap the flag on a hangout, Report in the chat menu, or hold a message.
- On it:
  - What you are reporting: the hangout, a person, a message or a photo
  - Five reasons
  - An optional note for the Commotion team
  - Send report
- Taps:
  - Send report: 21.20 Report sent
  - Close: Back to where you were
- Rules:
  - Works the same as 8.12. Only the Commotion team removes things.
  - The person reported is never told who reported them.
  - (Proposed) A report that says someone feels unsafe goes to the top of the team's list.
  - A photo on a person page can be reported here or from the page's own menu: 7.20.
- Odd cases:
  - Opened from a message: A message is already picked and the message is quoted under the title.
  - No internet: "Could not send. Try again".

### 21.20 Report sent

`HangoutReportSent` · proposed

- When: Right after you send a report.
- On it:
  - Thanks, and when the team answers
  - Hide everything from this person
- Taps:
  - Back to Hangouts: 21.1 Hangouts tab
  - Hide everything from Bilal: Hides his hangouts, requests, messages, reviews and name, for you only. As on 8.13.
- Rules:
  - Hiding is for yourself only and can be undone in Profile.
  - If you are in a hangout with someone you hide, you are asked whether to leave it.

### 21.21 Hangouts tab at 360 px wide

`HangoutsNarrow` · proposed

- When: The phone is 360 px wide or narrower.
- On it:
  - The gutter drops to 16 px
  - Nothing else changes
- Rules:
  - Titles wrap to two lines before anything is cut.

### 21.22 Hangouts tab at 360 px with the largest text

`HangoutsLargeText` · proposed

- When: The phone is 360 px wide and its text size is at its largest.
- On it:
  - Text at 200%
  - The status of your own hangouts drops under the title
  - Tab labels stay at 12 px, as on 5.11
- Rules:
  - Lines wrap, nothing is cut off. The screen scrolls further.
  - The top bar title grows to 150% and no more, so the ticket and the bell keep their 48 px.

### 21.23 Hangout page at 360 px wide

`HangoutPageNarrow` · proposed

- When: The phone is 360 px wide or narrower.
- On it:
  - The gutter drops to 16 px
- Rules:
  - The button stays at the bottom, 56 px high.

### 21.24 Hangout page at 360 px with the largest text

`HangoutPageLargeText` · proposed

- When: The phone is 360 px wide and its text size is at its largest.
- On it:
  - Text at 200%
  - The page scrolls. The button is the last thing on it.
- Rules:
  - The line about the hidden place is never cut.

### 21.25 Chat at 360 px wide

`HangoutChatNarrow` · proposed

- When: The phone is 360 px wide or narrower.
- On it:
  - Messages take up to 82% of the width
- Rules:
  - The place stays fixed at the top.

### 21.26 Chat at 360 px with the largest text

`HangoutChatLargeText` · proposed

- When: The phone is 360 px wide and its text size is at its largest.
- On it:
  - Text at 200%
  - Route drops under the place name
- Rules:
  - (Proposed) The place bar scrolls away with the messages at this size, so the text field keeps its room.
