# Boards

Every board on the approved design sheet, by number, with its note. Written by `design/source/boards.mjs` from `design/source/sheetdata.json`: do not edit by hand.

- **build**: approved and safe to build. **wait**: later work, not part of this build; do not build it. **guide**: rules, not a screen.
- **new**: a board drawn since 19 Dec 2026 (tagged "New screen" on the sheet). **changed**: an older board changed since then (tagged "Changed"). The owner approved both on 29 Dec 2026: build them as drawn.
- **off**: switched off (tagged "Switched off"). It is not in the app and no live screen leads to it. It keeps its number as a record: do not build it.
- Layout, copy and colours are in `design/canvas/<File>.dc.html`; a picture is in `design/images/<File>.webp`.
- "(Proposed)" lines are built as written and may change.
- Old numbers are the ones used before 17 Dec 2026, in the session log and on `/preview`.
- Page 11 was the leaderboard until 29 Dec 2026 and is the ticket and the door now. The boards that came off are in `archive/boards-off-the-sheet-2026-12-31/`.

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

- Pink is punch cards and rewards. White is everything else about a café: names, ratings and friends. Cyan is kept for XP and is not used at launch. No other accent colours.
- One burgundy button on a screen at most.
- Never show meaning by colour alone. There is always a word, a number or a shape too.
- The warm light under a café has a name of its own, lamp light. It is only ever light on the ground.

### 2.1 Colour

`TokenColour` · changed

### 2.2 Type

`TokenType` · guide

### 2.3 Space, corners and edges

`TokenShape` · guide

### 2.4 Words and formats

`TokenCopy` · changed

### 2.5 Logo

`TokenLogo` · new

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

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- Rules:
  - Four tabs since 29 December 2026: Home, Explore, Communities, Hangouts. The Leaderboard is hidden for launch, not dropped.
  - The app opens on Explore.
  - The active tab has a white icon and label, the label at weight 600. It is never filled and never burgundy.
  - The Hangouts icon is two speech bubbles. The three options are kept on 3.12.
  - The wallet is not a tab. It is the ticket in the top bar: 3.13.
  - Labels stay at 12 px, also with the largest text.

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

`EventAction` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: The bar at the bottom of an event page, with one line above it. Shown here as you find it before you join. Every state is on 12.7.
- Rules:
  - The button stays at the bottom while the page scrolls. The line above it is part of the page.
  - One burgundy button at a time.

### 3.8 The four codes

`QR` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: Any time the app shows a code.
- On it:
  - Show my card, for the barista
  - Get my free drink, for the barista, with 4 digits to read out
  - The event ticket, for the host at the door
  - Your friend code, for a friend
- Rules:
  - Black on white so any camera reads it. Never tinted, never with a logo in the middle.
  - Each code has its own shape and frame, so nobody holds up the wrong one.
  - The screen turns bright while a code shows.
  - The card code is new every 30 seconds and is made on the phone, so it works without internet. The event ticket is new every 2 minutes, the friend code every 5 minutes.
  - Each code works for its own job only. The wrong one gets an answer that says which code to open: 16.5 and 11.6.

### 3.9 Café icon

`CafeIcon` · build

- When: The café as it looks on the map, used in lists, cards and headers at any size. It takes the café, its building, its colour and its status.

### 3.10 Street behind the top of a screen

`BlockTop` · build

- When: A faded piece of the map behind the header. It scrolls away with the page and never sits behind body text.

### 3.11 Map behind the café sheet

`SheetMap` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: Behind the café sheet: 8.1 to 8.5, and 5.3.
- Rules:
  - The map moves up so the café in focus stays clear of the sheet.
  - Four tabs, and search beside the list button on the map.

### 3.12 Hangouts tab icon: speech bubbles picked

`TabIconOptions` · new

- Rules:
  - Build A only.

### 3.13 Top bar

`TopBar` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- On it:
  - Ticket: 22 px in a 48 px tap area, white like the bell
  - A small pink dot on the ticket while a reward is ready
  - The bell
  - + on Communities only, for people who organise no community
- Taps:
  - Ticket: 10.1 All punch cards, opened as a page
  - Bell: 7.8 Notifications
  - Your picture or initials, on Home: 7.22 Your page
  - +: 12.17 Submit your community
- Rules:
  - It is on all four tabs, and on their offline and loading versions. A page you opened has a back arrow and no icons.
  - The dot shows on every tab while a reward is ready. Not on the first day, when there is none.
  - No screen has more than three icons on the right. On the map, search and the list sit on the map itself, top right.
  - Spoken label: "Wallet", or "Wallet, reward ready".
  - With the largest text the title grows to 150%. On Home the greeting goes under the bar. The icons keep their 48 px.
- Odd cases:
  - A title too long for the bar ends in three dots. The icons never shrink or hide.

## 4 Café icons

How a café looks on the map: eight buildings, six colours, and what is added to the building when something is going on.

Who uses it: The Commotion team picks a building and colour when a café is added. The owner can change both later, see 14.8.

- The building carries the café's own colour. The cup sign, the name label and the ring carry the meaning: pink where you hold a card, white for the rest.
- A café always has a colour, from the day it is added.
- What is going on is drawn into the scene, never stuck on as a badge. A friend who is there is the one exception: 5.16.
- Two additions at most on one café.

### 4.1 Eight buildings in six colours

`CafeColours` · build

- When: All 48 looks. Two cafés next to each other should not share both building and colour, so the team picks a free pair when adding a café. Two cafés on one street may look the same. The team avoids it when adding a café, but an owner can pick any pair.

### 4.2 Your card, other cafés, focus, closed

`CafeStatus` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: Status changes only the cup, the name and the ring. The building keeps its colour. Closed dims the whole café and turns its lights off.
- Rules:
  - Pink: you hold a card here. White: every other café. There is no third colour.
  - The cyan state for a challenge is gone, because challenges are hidden for launch.
  - The café in focus stands in warm light. That light has its own colour, "lamp light" on 2.1, and is never a button or a text.

### 4.3 Every addition, on the eight buildings

`IconMods` · changed

- What changed: Changed 29 December 2026: words only.
- When: When more than two are true, the first two on this list win: reward ready, event tonight, closing soon, busy now, top rated, popular, new. Busy: 10 people or more in the last hour, scanned or checked in. Popular: top 3 in the area by visits this month. Top rated: top 3 in the area by score, with at least 5 reviews. New: the first 30 days after it gets its punch card. Popular and top rated show only where there are 10 or more cafés.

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
- For people who are verified, an event tonight shows its community's mark at full strength, with no filter on. Events later this week show only with Events on, at half strength.
- Streets and buildings stay darker and lower than any café.
- One line above the map counts the hangouts nearby. It never names a café. People who are not verified see the events in it too, and "Verify to join."
- A friend who is at a café shows as a white bubble at its door.
- Every café in Lahore is on the map, with or without a punch card. One without never looks lesser.
- No XP, challenges or cyan at launch.

### 5.1 Map: nearest café in focus

`LitBlock` · changed · old number L1

- What changed: Changed 29 December 2026: Fernhouse stands second, as the second nearest café.
- When: You open the app, or tap Explore, with location on.
- On it:
  - Top bar with the area and how many cafés are near, the ticket and the bell
  - Filters: Open now, My cards, Events
  - One line that counts what is on: "3 hangouts near you this week."
  - Search and list buttons on the map, top right
  - The nearest café at the front, with its ring and name. The others at 50%, with walk times
  - A white bubble at the door of a café where a friend is now: Sana at Grove Coffee
  - Margin Notes' mark beside Juniper's name, because its event is tonight
  - A box for the café in focus: who is there, walk time, hours, its place in the order and your card
- Taps:
  - The café in focus, or its box: 5.3 Map: café sheet at peek
  - Any other café: Comes to the front, see 5.2
  - Swipe the box up: 8.6 Full café page
  - The line: 5.18 The list behind the line
  - Search button: 8.18 Search: ready to type
  - List button: 8.7 Café list, nearest first
  - A filter: 5.4, 5.5 or 5.6
  - Locate button: Back to the nearest café
- Rules:
  - Order is by walking time, worked out from your location.
  - One swipe moves one café, however fast it is.
  - Every café is on the map, with or without a punch card. See 5.15.
  - The line counts what is on this week in your area. It never names a café. With nothing to count, it is not there and the map moves up.
  - Not verified: a longer line and no event marks. See 5.14.
  - Friends at a café: the rules are on 5.16.
  - The number of cafés in the top bar and the last number in "1 of 10" are always the same.
- Odd cases:
  - (Proposed) Fewer than 4 cafés near you: the map still shows them, then simply ends.
  - A name that would sit under the search or list button moves to the left.
  - Screen reader: each café says its name, your card, who is there, walk time and hours. Next café and Previous café are actions.
- For the builder: the street is one drawing that moves with the cafés. Keep it in layers (ground, streets, buildings, cafés, labels) so cars and people can be added between streets and buildings later. See 5.13.

### 5.2 Map: another café brought to the front

`LitBlockSelected` · changed · old number L2

- What changed: Changed 29 December 2026: the box says "Reward ready · 1 free drink", without cups.
- When: You scrolled up, or tapped a café further away.
- On it:
  - Lantern at the front. Its ring and its name are pink, because you hold a card there
  - Two bubbles at its door, and "Hamza and 2 others are here" in the box
  - Reward ready · 1 free drink, in pink, in place of the card's line
  - The star over its sign, because a reward is waiting
  - Grove Coffee has moved off the bottom
- Taps:
  - The box: 5.3 Map: café sheet at peek
  - Swipe up: One café back, toward the nearest
- Rules:
  - The ring and the name are pink when you hold a card there, and white when you do not.
  - The line above the map stays the same while you move.
- Odd cases:
  - Past the first or last café the map stretches a little and springs back.

### 5.3 Map: café sheet at peek

`LitBlockSheet` · changed · old number L3

- What changed: Changed 29 December 2026: the sheet as on 8.1.
- When: You tapped the café in focus or its box.
- On it:
  - The sheet, about 40% of the screen
  - Name, Open, who is there, rating and rank, hours, your card
  - The café itself, still in view above the sheet, with its name and Sana's bubble
  - Route, and Plan a hangout
- Taps:
  - Swipe up: 8.6 Full café page
  - The rating: The full page, at Rating and rank
  - Your card: 10.3 One punch card
  - Route: Google Maps, walking
  - Plan a hangout: 21.3 Plan a hangout, with this café filled in
  - Tap the map or swipe down: 5.1 Map: nearest café in focus
- Rules:
  - This is the same sheet as 8.1. Every version of it is on page 8.
  - Within 150 m of the café the buttons change: 8.5.
  - Commotion never draws a route itself.
  - With nobody there, the row is left out and the sheet is shorter.
- Odd cases:
  - Google Maps is not installed: the route opens in the browser.
- For the builder: All versions of this sheet (closing soon, closed, new, you are here) are on page 8.

### 5.14 Map: not verified

`LitBlockNotVerified` · changed

- What changed: Changed 29 December 2026: words only.
- When: You have not been verified yet.
- On it:
  - The same map as 5.1
  - The longer line: "2 events and 3 hangouts in Gulberg this week. Verify to join."
  - Two filters: Open now and My cards
  - A box for a café whose punch card you have not started: "6 punches = 1 free drink"
- Taps:
  - The line: 5.19 The list: not verified
  - Everything else: Works as in 5.1
- Rules:
  - No Events filter and no event marks. The server never sends where an event is.
  - The offer is plain white until you hold a card. Pink means a card you hold.
  - The café's rating and rank stay in the box, above the offer.
  - (Proposed) Only events, or only hangouts: the line names just that one, for example "3 hangouts in Gulberg this week. Verify to join."
- Odd cases:
  - Nothing to count: the line is not there and the map moves up.
  - Just one: "1 event" or "1 hangout".

### 5.15 Map: a café without a punch card

`LitBlockNoCard` · changed

- What changed: Changed 29 December 2026: words only.
- When: The café in focus has no punch card on Commotion.
- On it:
  - Fernhouse in focus, the second nearest café
  - Its rating and rank, as for any café
  - "Open until 12 am · Not confirmed", because we are not sure of its hours
  - Margin Notes' mark beside Juniper's name, because its event is tonight
  - Lantern's star, for a reward waiting. It sits beside the sign, not over it, so the list button does not cover it
- Taps:
  - Everything: Works as in 5.1
- Rules:
  - The box says nothing about cards. The building, the rating and the rank look the same as for any other café, never lesser.
  - "Not confirmed" stands after the hours when we are not sure of them. The hours then have a row of their own.
  - (Proposed) Open now includes these cafés, still marked "Not confirmed".
  - "Ask for a punch card here" is on the café's sheet and page, not in this box.
- Odd cases:
  - Fewer than 5 reviews: "New" in place of the rating and rank.

### 5.16 Map: friends at a café, up close

`LitBlockFriends` · changed

- What changed: Changed 29 December 2026: words only.
- When: One or more of your friends are at a café now.
- On it:
  - One friend, with their picture
  - More than one friend: the letter of one, then "+2" for the others
  - The line in the box: "Sana and 2 others are here"
- Rules:
  - A friend shows only after they tap Check in at the café and choose "Allow friends to see you're here". It ends after 2 hours, or when they tap "I've left".
  - A friend never shows where that would give away an event or a hangout you are not allowed to see.
  - A community's mark is dark with a white ring and sits above or beside the name. The two must never look alike.
  - (Proposed) A tap on a bubble does the same as a tap on the café.
  - The bubble is 36 px and white, with a dark edge around it so it stands out from the streets. Its point is at the café's door.
  - A picture fills the bubble, with a white edge of 3 px. Without a picture, it shows the first letter of the name.
  - Two bubbles at most. The second counts the others.
  - (Proposed) The friend who checked in last is the one shown.
  - The box says the same in words, with a small bubble of 20 px: "Sana is here".
  - Bubbles fade with the café. A café whose name is off the top shows none.
- Odd cases:
  - (Proposed) Two friends: "Sana and Hamza are here", with "+1" on the map.
  - The grey shape stands in for a picture on this sheet.

### 5.18 The list behind the line

`HangoutsNear` · new

- What changed: New on 29 December 2026.
- When: You tapped the line above the map, for example "3 hangouts near you this week."
- On it:
  - This week near you
  - Hangouts only: title, day and time, area, places left, who started it
  - Plan a hangout
  - The map, still in view above the list
- Taps:
  - A hangout: 21.6 Hangout page
  - Plan a hangout: 21.3 Plan a hangout
  - The handle, or a swipe up: The whole list
  - Swipe down or tap the map: 5.1 Map: nearest café in focus
- Rules:
  - Soonest first. The area shows, never the place.
  - The line and the list always show the same number.
  - Your own hangouts are not counted and not listed.
  - Women-only hangouts are listed and counted for verified women only.
  - A café is never named, except for a friend's hangout that is on now.
  - Events have their own filter on the map, so they are not in this list once you are verified.
- Odd cases:
  - More than fits: the list scrolls and the button stays.
  - The last one was cancelled while you looked: 5.21.

### 5.19 The list: not verified

`HangoutsNearLocked` · new

- What changed: New on 29 December 2026.
- When: You are not verified and tapped the line above the map.
- On it:
  - This week in Gulberg, with events and hangouts together
  - One line on what verifying is
  - Verify to join
- Taps:
  - Verify to join: The check with a picture and a short video. Those screens are not on this sheet yet
  - An event: 12.26 Event page: not verified
  - A hangout: The same check first
- Rules:
  - A hangout shows its title, day and area, with the same mark for everybody. No time, no starter and no places left: the server does not send them.
  - An event shows its community too.
  - Events are in this list because the Events filter is only for verified people.
  - Women-only ones are not listed and not counted.
- Odd cases:
  - You are verified later: the list is 5.18 from then on.

### 5.20 The list: not verified, pulled up

`HangoutsNearLockedUp` · new

- What changed: New on 29 December 2026.
- When: The same list, pulled up.
- On it:
  - Every event and hangout this week
  - Verify to join, still at the top
- Taps:
  - Pull down: 5.19 The list: not verified
- Rules:
  - The button stays at the top so it is there however far you scroll.

### 5.21 The list: the last hangout was cancelled

`HangoutsNearCancelled` · new

- What changed: New on 29 December 2026.
- When: The only hangout left was cancelled while the list was open, or you opened it just after.
- On it:
  - Nothing on this week yet
  - Plan a hangout
  - The line above the map is gone
- Taps:
  - Plan a hangout: 21.3 Plan a hangout
- Rules:
  - With nothing to count the line is not there, and the map moves up into its place.

### 5.4 My cards on

`LitBlockMyCards` · changed · old number L4

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar. Changed 28 December 2026: the new map from 5.1. Four tabs, the search button, the line, and friends at a café.
- When: You turned on My cards.
- On it:
  - Only cafés where you hold a punch card
  - The count in the top bar changes to match
  - Friends at those cafés, as in 5.1
- Taps:
  - My cards again: 5.1 Map: nearest café in focus
- Rules:
  - Cafés a filter leaves out are not on the map at all. The rest close up in the same order.
  - Filters can be on together.
  - (Proposed) A filter does not change the line above the map. It still counts what is on in your area.
- Odd cases:
  - (Proposed) No cards yet: the box at the bottom says so and links to 10.2.

### 5.5 Open now on, nothing open

`LitBlockNothingOpen` · changed · old number L5

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar. Changed 28 December 2026: the new map from 5.1. Four tabs, the search button and the line.
- When: Open now is on and every café nearby has closed.
- On it:
  - The streets with no cafés lit
  - The line above the map, still there: hangouts later this week count
  - What opens first, and when
  - A button to show closed cafés
- Taps:
  - Show closed cafés too: Turns Open now off, see 5.1
- Rules:
  - Nearby means a 20 min walk.
- Odd cases:
  - In Ramadan many cafés open after sunset. Hours come from the café, so this screen follows them.

### 5.6 Events on: one event in focus

`LitBlockEvents` · changed · old number L6

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar. Changed 28 December 2026: the new map from 5.1. Four tabs, the search button and the line.
- When: You turned on Events.
- On it:
  - Cafés that host an event in the next 7 days
  - Each community's mark over its host café: bright for tonight, half strength for later
  - A card for the event: community, time, places, host café
  - The Going button
  - The line above the map, the same as with no filter
- Taps:
  - The card: 12.6 Event page
  - Going: You are going, the button changes in place
- Rules:
  - Seven days ahead, counted from today.
  - Only people who are verified have this filter. See 5.14.
- Odd cases:
  - Event is full: the button says Join waitlist. All seven button states are in 12.7.

### 5.7 Events on: one café hosts several

`LitBlockEventsThree` · changed · old number New

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar. Changed 28 December 2026: the new map from 5.1. Four tabs, the search button and the line.
- When: The café in focus has two or more events this week.
- On it:
  - Two marks over the café, then a +1 for the rest
  - A list of its events, soonest first
  - How many are going to each
- Taps:
  - Any event: 12.6 Event page
- Rules:
  - (Proposed) Two marks at most over a café. The soonest two win.
  - When there is no room above a name, the mark sits beside it: Tuesday Boards beside Nightjar. It never goes under a button or off the edge.
- Odd cases:
  - (Proposed) More than four events: the list scrolls inside the card.
  - A friend who is there shows at the door, as in 5.1. Nobody is there in this picture.

### 5.8 Events on: nothing this week

`LitBlockEventsNone` · changed · old number New

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar. Changed 28 December 2026: the new map from 5.1. Four tabs, the search button and the line.
- When: Events is on and no café nearby hosts one in the next 7 days.
- On it:
  - The streets with no cafés lit
  - A short line that says so
  - A way on to the Communities tab
  - The line above the map: there are no events, but there are hangouts to open
- Taps:
  - See communities: 12.1 Communities tab
- Rules:
  - Never show an empty map without a reason and a next step.

### 5.9 Location off

`LitBlockLocationOff` · changed · old number L7

- What changed: Changed 29 December 2026: Show my card and Check in are two things now.
- When: You said not now to location, or turned it off.
- On it:
  - A message on the map that says location is off, with Turn on. Search and list sit under it
  - Best ranked café at the front
  - Names only, no walk times
  - Friends at a café still show
- Taps:
  - Turn on: 18.1 Ask for location
- Rules:
  - (Proposed) The order is rank in your home area.
  - Show my card still works from the wallet: the code does not need location. Check in does need it, and asks.
  - (Proposed) The line above the map says "in Gulberg" in place of "near you", because we do not know where you are.
  - A café under the message shows no name and no bubble until it moves down.
- Odd cases:
  - The phone blocks location for Commotion: Turn on opens 18.2.
- For the builder: Home neighbourhood is set in Profile. Without one, the order is Lahore's rank.

### 5.10 At 360 px wide

`LitBlockNarrow` · changed · old number L8

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar. Changed 28 December 2026: the new map from 5.1.
- When: The phone is 360 px wide or narrower.
- On it:
  - The same map with three columns of cafés in place of four
  - A 16 px edge in place of 20 px
  - The line, the two buttons and the friend's bubble keep their size
- Taps:
  - Everything: Works as in 5.1
- Rules:
  - Café icons stay 96 px. Only the number of columns changes.
  - The longer line from 5.14 still fits on two rows.

### 5.11 At 360 px with the largest text

`LitBlockLargeText` · changed · old number L9

- What changed: Changed 19 Dec: the wallet ticket is in the top bar, and Hangouts is in the tab bar. See 3.2 and 3.13. The list button moved out of the top bar: it sits on the map, top right, in line with the bell. Changed 24 December 2026: the Commotion mark takes the place of the cup in the top bar. Changed 28 December 2026: the new map from 5.1.
- When: The phone's text size is at its largest.
- On it:
  - Names, the line and the text in the box grow with the setting
  - The bubble grows with its letter, to 48 px
  - Lines wrap, nothing is cut off
- Taps:
  - Everything: Works as in 5.1
- Rules:
  - Text up to 200% must fit at 360 px. Shorten the map, never the text.
  - The café in focus stays in view between the line and the box. To make room, the box leaves out three things: its place in the order, the small arrow beside the name, and "6 punches = 1 free drink". The offer is on 8.6 Full café page.
  - A screen reader still says the place in the order.
- Odd cases:
  - (Proposed) Two labels would touch: the one further away hides first.
  - The filters do not fit side by side: the row scrolls sideways.

### 5.17 Not verified, at 360 px with the largest text

`LitBlockNotVerifiedLarge` · new

- When: You have not been verified yet, and the phone's text size is at its largest.
- On it:
  - The longer line, on three rows
  - The café in focus, still in view between the line and the box
  - The box: name, walk time, hours, rating and rank
- Taps:
  - Everything: Works as in 5.14
- Rules:
  - This is the least room the map ever gets. The line is never shortened.
  - The box leaves out the same three things as on 5.11, so "6 punches = 1 free drink" is on 8.6 Full café page.
- Odd cases:
  - A long café name takes two rows: the café goes a little under the box.

### 5.12 Map rules: order, focus, labels

`MapRules` · changed

### 5.13 Map layers, and room for cars and people

`MapLanes` · guide

## 6 Sign in

Two ways in: on your own, at the first thing that needs an account, or from a community's invite link.

Who uses it: New customers, and anyone on a new phone.

- Sign in with Google or Apple. No phone number, no code and no password.
- The whole app is for people who are 18 or over. Signing in is the consent: there is no tick box.
- Nothing is asked for that is not needed. Location and notifications are asked for later, when they help (page 18).
- Boards 6.1 to 6.6 are switched off since 23 Dec 2026. They keep their numbers and sit at the end of the page. A new customer signs in, shows their card, and the barista scans it as usual. 6.7 is in use again, for the first punch.

### 6.17 Opening screen

`OpeningScreen` · new

- When: You opened the app. It is the first thing you see, before anything else.
- On it:
  - The night background
  - The Commotion logo in the middle, from the file splash-icon.png, used as it is: the icon above the name
  - Nothing else: no words, no spinner, no buttons
- Taps:
  - Nothing to tap: ~it goes on by itself: to 7.1 Home: checked in at a café if you are signed in, 5.1 Map if you are not, or 6.9 Sign in when what you opened needs an account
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

- What changed: Changed 29 December 2026: from a punch card the title is "Sign in to get your card".
- When: You tapped something that needs an account, such as a punch card, Check in or Join. It is the one screen for every way in except an invite link.
- On it:
  - Back arrow
  - The Commotion logo, centred, from the file splash-icon.png, used as it is: the icon above the name. The name is two thirds of the screen wide, the same size as on 6.17
  - A title that names what you tapped, centred, just above the buttons
  - Continue with Apple, then Continue with Google: same size, each in its own company's style for a dark background
  - One line, centred: 18 or over, the Terms and the Privacy policy
- Taps:
  - Continue with Apple, Continue with Google: 6.12 the company's own sheet, then 6.10 Your name if a name is needed, then on with what you tapped
  - Terms, Privacy policy: Opens the page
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
  - (Proposed) From a punch card the title is "Sign in to get your card". From Join it is "Sign in to join". From Going it is "Sign in to say you are going".
  - (Proposed) After a tap: 6.13 Sign in: working.
  - (Proposed) You closed Google's or Apple's sheet: back on this screen, and nothing is said.
  - (Proposed) No internet, or it failed: 6.14 Sign in: it failed.
  - A newer version of the terms since you last accepted: 6.11 The terms.
  - 360 px wide: 6.15. Largest text: 6.16.

### 6.12 Google's or Apple's own sheet

`SignInSheet` · new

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

`SignInWorking` · new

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

`SignInFailed` · new

- What changed: Changed 24 December 2026: the centred logo, with the title just above the buttons.
- When: There was no internet, or Google or Apple could not sign you in.
- On it:
  - (Proposed) One line under the buttons, in the error colour: "That did not work. Check your internet and try again."
  - Both buttons are on again
- Taps:
  - Continue with Apple, Continue with Google: Tries again: 6.13, then 6.12
- Rules:
  - The line goes when you tap a button again.
  - Closing the company's sheet yourself is not a failure: nothing is said.

### 6.15 Sign in at 360 px wide

`SignInNarrow` · new

- What changed: Changed 24 December 2026: the centred logo, with the title just above the buttons.
- When: The phone is 360 px wide.
- On it:
  - The 16 px gutter
  - The logo a little smaller, so the name is still two thirds of the screen wide
  - Everything else as on 6.9
- Rules:
  - The words on the two buttons stay on one line.

### 6.16 Sign in at 360 px with the largest text

`SignInLargeText` · new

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
  - Terms, Privacy policy: Opens the page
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

`SignInTerms` · new

- When: A newer version of the terms came since you last accepted.
- On it:
  - A title
  - "Read them, then accept to go on. Commotion is for people who are 18 or over."
  - Links to the Terms and the Privacy policy
  - One button to accept
- Taps:
  - Accept and go on: On with what you were doing
  - Terms, Privacy policy: Opens the page
  - Back: Signs you out, to 6.9 Sign in
- Rules:
  - It shows before anything else, once for each new version.
  - (Proposed) The layout is made from parts the sheet already has: the title and line of 6.9, one card with two rows, and the burgundy button.
- Odd cases:
  - (Proposed) No internet: the button stays, and a line says it could not be saved.

### 6.7 Your first card

`SignInWelcome` · changed · old number 1d

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: Once, right after a barista scans you for the first time.
- On it:
  - The café, its lights just on
  - Your card with its first punch
  - How far the reward is, and what a full card gives
- Taps:
  - Open my card: 10.3 One punch card
  - Explore cafés nearby: 5.1 Map: nearest café in focus
  - Close: 5.1 Map: nearest café in focus
- Rules:
  - Shown once per person, not once per café. A first punch at another café shows 9.3.
  - It is back in use since 29 December 2026: it was for numbers a barista added, which is switched off.
- Odd cases:
  - The first order fills the card: 9.4 shows instead.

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
  - Terms or Privacy policy: Opens the page
- Rules:
  - The café named here is the one that added you.
- Odd cases:
  - Opened without a link: the app starts on the map. Signing in is asked for at the first thing that needs it, such as a punch card, Check in or Join.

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
  - Verify and sign in: 6.10 Your name the first time, then 6.7 Your first card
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

## 7 Home, profile, friends and notifications

Home is what matters now, drawn on one street: the café you are at, or your event tonight, or the café nearest to you. Your initials open your page, what people see before they meet you, and Settings are one tap further. Friends and messages are here too.

Who uses it: Every signed-in customer. Café owners see one more section in Settings.

- Home has one thing in focus, drawn on the street, and quiet rows under it. A row with nothing to say is left out, not shown empty.
- Pushes are useful or not sent. No adverts.
- Everyone signed in has a page that other people can open from a hangout, and friends from their list: 7.12. It helps people judge a meeting. It is not a feed and not a dating profile.
- A page shows the full name, a profile picture checked by video, up to 6 photos in two piles, up to three prompts, the communities a person shows, and numbers for coffee and activities. No XP and no rank at launch. Never age, phone number, cards or rewards.
- A white tick beside the name means a barista or a host has scanned this person at a café.
- Two people become friends by scanning a code. Friends lists and counts are private.
- Friends can see each other at a café only after a check in where they say yes: 9.5.

### 7.1 Home: checked in at a café

`Home` · changed · old number 2

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You are checked in at a café with a punch card. 7.35 is the ordinary evening, 7.36 the evening of your event.
- On it:
  - Your picture and a greeting
  - The café you are at, lit, with your bubble at its door
  - You're here, and until when, with I've left
  - Your card at this café
  - Show my card, and Start a hangout
  - What else is waiting: a reward, your next event with its ticket
  - Your other cards
- Taps:
  - The café: 9.9 A friend is there too
  - I've left: Ends your check-in at once. Home goes back to 7.35 Home: an ordinary evening
  - Your card: 10.3 One punch card
  - Show my card: 9.1 Show my card
  - Start a hangout: 21.27 Start a hangout now
  - A reward: 10.4 Reward ready
  - An event: 12.25 Event page: you are going
  - Ticket: 11.1 Your ticket
  - All 4: 10.1 All punch cards
  - Your initials: 7.22 Your page
- Rules:
  - One thing comes first, drawn as a café on the street. The rest are quiet rows.
  - The order: the café you are at, a friend who is out, your event tonight, a reward that is ready, the nearest café.
  - A reward and an event always stay as rows, whatever comes first.
  - While your own hangout is on it says so: 7.37.
  - No place, no points and no challenge on Home.
- Odd cases:
  - A café without a punch card: 7.39.
  - The two hours are over: Home goes back by itself.
  - Evening starts at 5 pm, afternoon at 12.

### 7.35 Home: an ordinary evening

`HomeEvening` · new

- What changed: New on 29 December 2026.
- When: You are not checked in anywhere and a friend is out.
- On it:
  - Sana is at Grove Coffee, with how far it is and until when it is open
  - The reward that is waiting
  - Your next event with its ticket
  - Your cards
- Taps:
  - The café: 8.1 Sheet: open
  - A reward: 10.4 Reward ready
  - An event: 12.25 Event page: you are going
  - Ticket: 11.1 Your ticket
  - A card: 10.3 One punch card
  - All 4: 10.1 All punch cards
- Rules:
  - Shows a friend only while they let friends see them.
  - (Proposed) More than one friend out: the one who checked in last, with "+1".
  - Nobody is out and nothing is on tonight: a reward that is ready comes first, and otherwise the nearest café.

### 7.36 Home: your event is tonight

`HomeEventTonight` · new

- What changed: New on 29 December 2026.
- When: No friend is out and an event you are going to is tonight.
- On it:
  - The café of the event, with the community's mark above it
  - Open my ticket
  - A reward and your cards under it
- Taps:
  - The café or Open my ticket: 11.1 Your ticket
  - A reward: 10.4 Reward ready
  - A card: 10.3 One punch card
- Rules:
  - The host's own event shows here too, but opens 13.7: a host has no ticket.

### 7.37 Home: your own hangout is on

`HomeHangoutOn` · new

- What changed: New on 29 December 2026.
- When: You started a hangout and it is still on.
- On it:
  - Your hangout is on, and until when
  - Open your hangout in place of Start a hangout
- Taps:
  - Open your hangout: 21.28 Your hangout is on
  - I've left: Ends the hangout and your check-in together
  - Show my card: 9.1 Show my card
- Rules:
  - One hangout of yours can be on at a time, so there is no second Start a hangout.

### 7.38 Home: after your card is full

`HomeCardFull` · new

- What changed: New on 29 December 2026.
- When: Your card filled and you are still at the café.
- On it:
  - A new card at 0
  - The free drink as its own row, with "You're here"
- Taps:
  - 1 free drink at Grove Coffee: 10.4 Reward ready
  - Your card: 10.7 One punch card: just started again
- Rules:
  - A full card starts again at 0 at once. The reward waits on its own until it is used or its 90 days are over.
  - The reward at the café you are at comes first, then the nearest one.

### 7.39 Home: at a café without a punch card

`HomeNoCard` · new

- What changed: New on 29 December 2026.
- When: You are checked in at a café without a punch card.
- On it:
  - The café, You're here and I've left
  - Start a hangout, the only button
  - Your cards at other cafés
- Taps:
  - The café: 9.7 Friends can see you, the sheet opened again
  - Start a hangout: 21.27 Start a hangout now
- Rules:
  - Nothing says this café has no card. There is only no card and no Show my card.

### 7.2 Home: first day

`HomeFirstDay` · changed · old number 2b

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You have no card and no visit yet.
- On it:
  - The nearest café, and how far your first coffee is
  - See Grove Coffee
  - Add a friend
  - One line on what will show here
- Taps:
  - See Grove Coffee: 8.1 Sheet: open
  - Add a friend: 7.43 Your friend code
  - Your initials: 7.22 Your page
- Rules:
  - Changes to 7.35 after your first visit, event or friend.
  - No pink dot on the ticket: there is no reward yet.
  - Nothing is invented to fill the page.
- Odd cases:
  - (Proposed) Location is off: the best ranked café near your home area.
  - (Proposed) You joined from a community: its next event comes first.

### 7.40 Home at 360 px wide

`HomeNarrow` · new

- What changed: New on 29 December 2026.
- When: The phone is 360 px wide or narrower.
- On it:
  - The gutter drops to 16 px
  - Nothing else changes
- Rules:
  - The two buttons share the row as long as both labels fit.

### 7.41 Home at 360 px with the largest text

`HomeLargeText` · new

- What changed: New on 29 December 2026.
- When: The phone is 360 px wide and its text size is at its largest.
- On it:
  - The greeting goes under the top bar
  - Buttons stand under each other
  - A row's status goes under its title
- Rules:
  - Lines wrap and nothing is cut off.
  - Tab labels stay at 12 px.

### 7.3 Settings

`Profile` · changed · old number 11

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You tapped the gear on 7.22.
- On it:
  - Name and home area
  - Five notifications, each on its own switch
  - What others see: your name in communities, and people you blocked
  - Help
  - A code from the Commotion team, and the counter phone
  - Add another sign-in, export, terms, delete
  - Sign out
- Taps:
  - Back: 7.22 Your page
  - Answers, and how to reach us: 7.10 Help
  - People you blocked: The list, with Unblock. It is not drawn yet
  - Type a code from the Commotion team: One field for a one-time code, for owners and organisers. It is not drawn yet
  - Make this a café's counter phone: 15.1 Set up this phone
  - Add another sign-in: 6.12 Google's or Apple's own sheet, for the one you have not used
  - Export my data: Sends a file to your phone
  - Delete my data and account: 7.5 Delete account: what goes
  - Sign out: 7.11 Sign out: are you sure
- Rules:
  - Rows, not boxes.
  - "Show my name in communities" is the answer for every community until you change it for one: 12.9.
  - Friends' hangouts is on at first.
  - Your picture is changed on 7.23, not here.
  - No phone number and no email show here.
  - "Hide me from the leaderboard" is gone, because there is no leaderboard at launch.
  - The app uses your location only while it is open.
- Odd cases:
  - Notifications are off for the whole phone: the switches are grey and a line opens phone settings.

### 7.4 Settings: café owner

`ProfileOwner` · changed · old number 11b

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: Your account is linked as the owner of a café.
- On it:
  - Everything in 7.3
  - Your café: Manage Grove Coffee
- Taps:
  - Manage Grove Coffee: 14.1 Manage café
- Rules:
  - No PIN on your own phone: you are signed in with your own Google or Apple account.
  - The Commotion team links your account with a one-time link or code.
- Odd cases:
  - You own two cafés: one row for each.
  - A café that is not open yet has only its counter phone to set up: the row says Counter phone for Grove Coffee and opens 14.10.

### 7.5 Delete account: what goes

`DeleteAccount` · changed · old number New

- What changed: Changed 29 December 2026: no XP and no season rank in the list.
- When: You tapped Delete my data and account.
- On it:
  - A plain list of what you lose, with your real numbers
  - A tick that you understand
  - Delete, off until the tick is on
  - Keep my account
- Taps:
  - Delete my account: 7.6 Delete account: sign in again
  - Keep my account: 7.3 Settings
- Rules:
  - Delete is outlined red, never filled, so it is never the loudest thing.
  - Your reviews are deleted too.
  - Hidden at once, erased for good after 30 days. For those 30 days the Commotion team can bring the account back.
- Odd cases:
  - (Proposed) You are the only owner of a café or the only organiser of a community: Delete is off, with a line to message the Commotion team first.
  - (Proposed) You are going to an event: your place goes to the first person waiting.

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
  - Keep my account: 7.3 Settings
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

`DeleteAccountFailed` · new

- When: You tapped Continue on 7.6 and there was no internet, or Google or Apple could not sign you in.
- On it:
  - One line under the button, in the error colour: "That did not work. Nothing was deleted. Check your internet and try again."
  - The button is on again, and Delete stays off
- Taps:
  - Continue with Google: Tries again, as on 7.6
  - Keep my account: 7.3 Settings
- Rules:
  - Nothing is deleted until you have signed in again and tapped Delete.
- Odd cases:
  - (Proposed) You signed in with a different account: nothing is deleted, you are signed out, and a line says why.

### 7.8 Notifications

`Notifications` · changed · old number 10

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You tapped the bell.
- On it:
  - Today, then Yesterday and This week
  - Each with who or where it is about, what happened and when
  - A white dot on the ones you have not read
- Taps:
  - Any row: The screen it is about
  - Mark all as read: Clears the dots
- Rules:
  - Rows, not boxes. A person has their picture or letter, a café its building, a community its mark.
  - Pink is only for punches and rewards.
  - Kept for 30 days.
  - Chat messages are grouped: one row per chat, however many messages.
- Odd cases:
  - Nothing yet: "Nothing new. Punches, rewards and events show up here."

### 7.9 Every push Commotion sends

`PushList` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- Rules:
  - No push about a season, a challenge or a place.
  - Three are new on 29 December 2026: a friend's hangout, a café that now has a punch card, and punches a friend sent you.
  - A friend who is not verified gets the push about a hangout too, with the café, because friends can see the check-in anyway.
  - Anyone can read a locked phone. So a push never shows the words of a message, a payment, an answer about the check, or where a planned hangout is. The list in the app says more: 7.8.
  - The Commotion team's own alerts are not on this list.

### 7.42 Friends

`Friends` · new

- What changed: New on 29 December 2026.
- When: You tapped Friends on your page.
- On it:
  - Messages, with how many are new
  - Your friends, the ones who are out first, with the café
  - A message button on each row
  - Add a friend
- Taps:
  - Messages: 7.46 Messages
  - A friend: 7.12 Person page
  - The letter of a friend who is out: 8.1 Sheet: open
  - Message: 7.47 Chat with a friend
  - More: Remove friend
  - Add a friend: 7.43 Your friend code
- Rules:
  - Only you see this list and how many friends you have.
  - A café shows only while your friend lets friends see them.
  - Removing a friend is quiet: they are not told, and your chat closes.
  - Verification is not needed for friends or for their chat.
- Odd cases:
  - (Proposed) No friends yet: one line, "Add a friend by scanning their code", and the button.

### 7.43 Your friend code

`FriendCode` · new

- What changed: New on 29 December 2026.
- When: You tapped Add a friend.
- On it:
  - Your code on a photo print, with your name
  - Time left on it
  - A line that it is not for the counter
  - Scan their code
- Taps:
  - Scan their code: 7.44 Scan a friend's code
  - Back: 7.42 Friends
- Rules:
  - New every 5 minutes. The old one stops working.
  - The phone turns bright while it shows.
  - It does not look like the punch card or the ticket on purpose: 3.8.
- Odd cases:
  - Your friend has no app yet: the code opens the store. They scan again once they are in.
  - (Proposed) No internet: "A friend code needs the internet."

### 7.44 Scan a friend's code

`FriendScan` · new

- What changed: New on 29 December 2026.
- When: You tapped Scan their code.
- On it:
  - The camera, with a frame in the shape of the photo print
  - Where they find their code
  - The torch
  - Show my code instead
- Taps:
  - A good code: 7.45 You are friends now
  - Show my code instead: 7.43 Your friend code
- Rules:
  - You become friends at once. Nobody has to accept, because you are standing next to each other.
- Odd cases:
  - (Proposed) A punch card or a ticket: "That's a punch card. Ask for their friend code."
  - (Proposed) A code that ran out: "Ask them to open it again."
  - (Proposed) You are already friends: it opens their page.

### 7.45 You are friends now

`FriendAdded` · new

- What changed: New on 29 December 2026.
- When: One of you scanned the other. Both phones show it.
- On it:
  - Your two pictures side by side
  - What being friends does
- Taps:
  - See your friends: 7.42 Friends
  - Open Noor's page: 7.12 Person page
  - Close: Where you came from
- Rules:
  - Friends see each other on the map only after they check in and allow it.
  - Friends can share the punches of an order and chat.

### 7.46 Messages

`Messages` · new

- What changed: New on 29 December 2026.
- When: You tapped Messages in Friends.
- On it:
  - One row per chat, newest first: friends and hangouts
  - Unread in white, with a dot
  - Show when I've read a message
- Taps:
  - A friend: 7.47 Chat with a friend
  - A hangout: 21.14 Chat
  - The switch: On or off, for all your chats
- Rules:
  - With the switch off you do not see it from others either.
  - A hangout's chat leaves this list when it closes, 24 hours after the hangout starts.
- Odd cases:
  - (Proposed) Nothing yet: "No messages yet", and a way to Friends.

### 7.47 Chat with a friend

`FriendChat` · new

- What changed: New on 29 December 2026.
- When: You opened a chat with a friend.
- On it:
  - Their name, and the café they are at if they let friends see it
  - Messages, photos, answers to a message, reactions
  - Sent, delivered and read
  - A field, a photo button and Send
- Taps:
  - Their name: 7.12 Person page
  - The photo button: Your gallery or the camera
  - Hold a message: Reply, react, copy, or Report. Your own: Delete
  - More: Mute, Delete chat, Block, Report
- Rules:
  - One to one, between friends only. Removing a friend closes the chat.
  - Words are filtered automatically. A reported photo is hidden until the team has looked.
  - The team can read a chat only after someone reports it, and only that chat.
  - Never call it end-to-end encrypted.
  - Your own messages sit on the right. No accent colour is used.
- Odd cases:
  - No internet: a message waits with "Not sent. Tap to try again".
  - You blocked each other: the chat is gone for both.

### 7.10 Help

`HelpPage` · changed · old number New

- What changed: Changed 24 December 2026: the answers are about Google and Apple. No phone number and no code.
- When: You tapped Help in Settings.
- On it:
  - Four common questions, one open at a time
  - A way to message the Commotion team
- Taps:
  - A question: Opens, and closes the one before
  - Message the Commotion team: WhatsApp
  - Back: 7.3 Settings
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
  - Stay signed in: 7.3 Settings
- Rules:
  - Nothing is deleted. The code on this phone stops working.
- Odd cases:
  - Your cards and rewards are kept. They are back as soon as you sign in again.

### 7.12 Person page

`PersonPage` · changed

- What changed: Changed 29 December 2026: no XP and no rank. Friends can open it too.
- When: (Proposed) You tap a person in a hangout, or a friend: the starter, someone going, a request, a name in a chat, or your friends list.
- On it:
  - Back and the menu in the top bar
  - The profile picture as a big polaroid: a white frame with square corners, a little tilted, and a coffee cup on its corner
  - The full name, with the tick straight after it when a barista has scanned this person
  - Area, city and the month they joined, with a small pin
  - Up to three prompts with their answers: the first under the name, the second under Coffee, the third under Activities
  - Coffee: visits and cafés, beside a pile of up to three photos
  - Activities: events and hangouts, beside a pile of up to three photos
  - Communities they show, each with its mark and how many of its events they went to
- Taps:
  - Back: Where you came from
  - Menu: 7.17 Person page: menu
  - The tick: 7.16 Person page: the tick, tapped
  - A pile: 7.34 Person page: a photo, opened
  - Swipe a pile left or right: The photo in front goes to the back and the next one comes forward
  - A community: 12.3 Community page
- Rules:
  - Everyone signed in has a page. It starts with the name and initials.
  - The full name shows here and nowhere else. Rows and the chat keep first names.
  - Never on the page: age, phone number, punch cards or rewards.
  - The profile picture is the one checked by video. It is not one of the six photos.
  - Up to six photos: three in Coffee and three in Activities. The person picks the pile for each photo.
  - Other people see real photos only. One photo shows as a single polaroid. With none, the numbers stand side by side.
  - Visits counts scans, check-ins and events, at most one for each café and day. Cafés counts the different ones.
  - (Proposed) Under cafés: how many were new this month. With none, the line is left out.
  - (Proposed) Events counts the ones this person was scanned in at and the ones they hosted. Hangouts counts the ones they were going to when they started.
  - "Hosted" says how many of them this person ran. With none, the line is left out.
  - (Proposed) No café names, dates or times in the numbers: they would tell a stranger where somebody will be.
  - "You are in it too" shows under a community only when you are both in it and both show your name there.
  - XP and rank are not on the page at launch, and nothing takes their place.
  - No follow, like, message or rating, and no count of friends, followers or views.
  - (Proposed) No line for where a person studies or works.
  - (Proposed) A person can be tapped in hangouts and among friends. Names in reviews stay plain text. Leaderboard rows and review names stay as they are.
  - It is a way to judge a meeting. It is not a feed and not a dating profile.
- Odd cases:
  - A long name wraps to two lines. It is never cut.
  - No area set: the line starts with the city.
  - The team removes the profile picture: the initials stand in the frame, as on 7.14.
  - You hid this person, or they hid you: the page does not open.
- Open question for the owner: three choices here are mine. A person can be tapped only in hangouts, there is no line for study or work, and Hangouts counts the ones they were going to. OK?

### 7.13 Person page: little added

`PersonPageSparse` · changed

- What changed: Changed 29 December 2026: no XP and no rank.
- When: The person has a profile picture and nothing else.
- On it:
  - The profile picture, the name and the area
  - The numbers for Coffee and Activities, side by side, with no piles
  - No tick, no prompt and no communities
- Taps:
  - Back: Where you came from
  - Menu: 7.17 Person page: menu
- Rules:
  - A part with nothing in it is left out, not shown empty.
  - Without a scan there is no tick and nothing in its place.

### 7.14 Person page: no photo

`PersonPageNoPhoto` · changed

- What changed: Changed 29 December 2026: no XP and no rank.
- When: The person has no profile picture, for example because the team removed it.
- On it:
  - The initials in Lora in the big polaroid, on black
  - Everything else as on 7.12
- Taps:
  - Back: Where you came from
  - Menu: 7.17 Person page: menu
  - The tick: 7.16 Person page: the tick, tapped
- Rules:
  - Initials stand in for the profile picture, as they do for a community without a mark.
  - A person can still have prompts, photos and the tick.

### 7.15 Person page: from Requests

`PersonPageRequest` · changed

- What changed: Changed 29 December 2026: no XP, no rank and no note with the request.
- When: You started a hangout and tap a person on 21.11 or 21.12.
- On it:
  - The page as on 7.12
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

`PersonPageTick` · changed

- What changed: Changed 29 December 2026: the line says "at a café".
- When: You tap the tick beside a name.
- On it:
  - One line under the name: "A barista has scanned Bilal at a café"
  - One photo in Coffee is a single polaroid. Two in Activities are a pile of two
- Taps:
  - The tick again, or anywhere else: The line goes
- Rules:
  - The tick is white, in the 1.5 px outline style. It is not a new colour.
  - A person gets it after one barista scan, or when a host scanned their ticket or marked them by hand.
  - It cannot be bought or asked for.
  - Spoken label: "Scanned at a café".
  - Staff get the tick like anyone else, from a scan at a café that is not their own.
- Odd cases:
  - (Proposed) The line goes by itself after 4 seconds.

### 7.17 Person page: menu

`PersonMenu` · new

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

### 7.34 Person page: a photo, opened

`PersonPhoto` · new

- When: You tap a pile on 7.12, or on your own page, 7.22.
- On it:
  - The photo in front, large and straight, with the others showing behind it
  - Which photo it is, such as "1 of 3"
  - Report, on another person's page
  - Close
- Taps:
  - Swipe left or right: The photo goes to the back and the next one comes forward
  - Swipe down, a tap outside, or Close: Back to the page. The photo goes back into its pile
  - Report: 7.20 Report a person or a photo, with this photo picked
- Rules:
  - The small piles on the page are swiped in the same way, without opening them.
  - On your own page there is no Report. A black frame that comes to the front goes to 7.26 Add a photo.
  - The profile picture does not open.
  - With a keyboard or a screen reader: Enter opens, the arrow keys move on, Escape closes, and the pile is selected again.
  - The movements are on 19.1, under Photo piles.
- Odd cases:
  - One photo in the pile: a swipe springs back.
  - (Proposed) The photo has not loaded: the frame stays grey.

### 7.18 Person page: private

`PersonPagePrivate` · changed

- What changed: Changed 26 December 2026: drawn again as polaroids.
- When: (Proposed) The person set their page to "Only people in your hangouts" and you are not one of them.
- On it:
  - The name, and the initials in the big polaroid
  - One line: "This page is private"
- Taps:
  - Back: Where you came from
- Rules:
  - "People in your hangouts" means people going to the same hangout, people who asked to join yours, and the starter of one you asked to join.
  - No photo, prompt, community or fact shows.
  - There is no menu here: there is nothing on the page to report.
- Odd cases:
  - You ask to join their hangout: the page opens from then on.

### 7.19 Person page: left Commotion

`PersonPageLeft` · new

- When: You tap a person who has deleted their account, for example in an old chat.
- On it:
  - One line: "This person has left Commotion"
- Taps:
  - Back: Where you came from
- Rules:
  - Nothing else shows: no name, no photo, no menu.
  - Deleting an account deletes the page, its photos and its prompts.

### 7.20 Report a person or a photo

`PersonReport` · changed

- What changed: Changed 26 December 2026: the photos are picked by pile.
- When: You tap Report in the menu of a person page, or under an opened photo on 7.34.
- On it:
  - What you are reporting: this person, or a photo
  - For a photo: which one. The profile picture, one in Coffee or one in Activities
  - Five reasons
  - An optional note for the Commotion team
  - Send report
- Taps:
  - Send report: 7.21 Report sent
  - Close: 7.12 Person page
- Rules:
  - (Proposed) From an opened photo, that photo is already picked.
  - Works the same as 8.12 and 21.19. Only the Commotion team removes things.
  - Any photo can be reported.
  - When the team removes a photo, the person gets a push with the reason: 7.9.
  - The person reported is never told who reported them.
  - (Proposed) A report that says someone feels unsafe goes to the top of the team's list.
- Odd cases:
  - This person is picked: the photos are hidden.
  - No internet: "Could not send. Try again".

### 7.21 Report sent

`PersonReportSent` · new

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

### 7.22 Your page

`ProfilePage` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You tapped your picture or initials, at the top left of Home.
- On it:
  - Back, Edit and the gear for Settings in the top bar
  - Friends, near the top, marked "Only you"
  - Everything on 7.12, as other people see it
  - Up to three frames in each pile. A missing photo is a black frame with "Add a photo"
  - Nearest reward, marked "Only you"
- Taps:
  - Friends: 7.42 Friends
  - Edit: 7.23 Edit your page
  - The gear: 7.3 Settings
  - A pile: 7.34 Person page: a photo, opened, without Report
  - Swipe a pile left or right: The photo in front goes to the back and the next one comes forward
  - A black frame in front: 7.26 Add a photo
  - A community: 12.3 Community page
  - Nearest reward: 10.3 One punch card
- Rules:
  - Your page comes first. The options are one tap further, in 7.3.
  - Friends, black frames and Nearest reward show only to you.
  - Nearest reward is the punch card with the fewest punches left. Rewards that are ready show on Home and in the wallet, not here.
  - There is no menu here: you cannot report or hide yourself.
  - "You are in it too" is not drawn on your own page, because it changes with the person looking.
  - Text on this page has its own sizes: name 46/50, numbers 48/54, answers 24/32, all in Lora.
  - Photo frames have square corners and a white edge. The cup, the frames and the tilt are only here and on 7.12 to 7.18.
- Odd cases:
  - Nothing added yet: 7.27.
  - No punch card yet: Nearest reward is left out.
  - No scan yet: no tick.

### 7.23 Edit your page

`ProfilePageEdit` · changed

- What changed: Changed 26 December 2026: the profile picture stands apart, and the photos are in two piles.
- When: You tap Edit on 7.22.
- On it:
  - Your profile picture, with Change
  - Photos: three places in Coffee and three in Activities. Add, remove and drag
  - Prompts: add, change, remove
  - Home area, with a link to where it is set
  - Communities, each with a link to its settings
  - (Proposed) Who can see your page
- Taps:
  - Change: The check by video. It is not drawn on this sheet yet
  - Add: 7.26 Add a photo
  - The cross on a photo: Removes it at once, with Undo for 5 seconds
  - A prompt: 7.25 Write your answer
  - Add a prompt: 7.24 Pick a prompt
  - Home neighbourhood: 7.3 Settings
  - A community: 12.9 Your settings for one community
  - Back: 7.22 Your page. Changes are already saved.
- Rules:
  - Up to 6 photos: three in Coffee and three in Activities. The first is on top of its pile.
  - Hold a photo and drag it to change the order, or to move it to the other pile when that has room.
  - A new profile picture needs a new short video. Until it is approved, the old one stays.
  - (Proposed) Up to three prompts.
  - The neighbourhood is the one already kept in 7.3. It is never an address.
  - Showing your name in a community is decided in 12.9, not here.
  - (Proposed) Who can see your page: everyone on Commotion, or only people in your hangouts. Everyone is the default.
  - Each change saves by itself. There is no Save button.
- Odd cases:
  - Three photos in a pile: that pile has no Add place.
  - Three prompts: "Add a prompt" goes.
  - No community shows your name: the list says "No community shows your name yet".
  - No internet: changes wait and a line says "Not saved yet".
- Open question for the owner: who can see your page is everyone, with a switch for only people in your hangouts. OK?

### 7.24 Pick a prompt

`ProfilePrompt` · new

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

`ProfileAnswer` · new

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

`ProfilePhoto` · changed

- What changed: Changed 26 December 2026: a polaroid frame, and the pile it goes in.
- When: You tap Add on 7.23, or a black frame on your page, and pick a photo in the phone's own picker.
- On it:
  - The photo inside the frame people will see
  - Which pile it goes in: Coffee or Activities
  - The line: "Your own photos only."
  - Use this photo
  - Pick another
- Taps:
  - Use this photo: Back to where you were, with the photo last in its pile
  - Pick another: The phone's own picker
  - Close: Back to where you were. Nothing is added.
- Rules:
  - The pile you came from is already picked. A pile with three photos cannot be picked.
  - The app uses the phone's own picker, so it never asks for the whole photo library.
  - Your own photos only.
  - Pinching works inside the frame only.
  - Your profile picture is not added here. It is changed on 7.23, with a short video.
- Odd cases:
  - The photo is too small to fill the frame: "Pick a larger photo".
  - Upload fails: the tile on 7.23 shows "Could not add. Try again".

### 7.27 Your page: nothing added yet

`ProfilePageEmpty` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You open your page and have added nothing to it.
- On it:
  - Your initials in the big polaroid, on black
  - Four things to do: add a friend, add your profile picture, answer a prompt, show a community
  - Three black frames in each pile, with "Add a photo"
  - Every number at 0
- Taps:
  - Add a friend: 7.43 Your friend code
  - Add your profile picture: The check by video. It is not drawn on this sheet yet
  - A black frame: 7.26 Add a photo
  - Answer a prompt: 7.24 Pick a prompt
  - Show a community: 12.9 Your settings for one community
  - Edit: 7.23 Edit your page
  - The gear: 7.3 Settings
- Rules:
  - The four rows and the black frames show only on your own page. Other people see the name, the initials and the numbers.
  - Each row goes once it is done.
- Odd cases:
  - You are in no community: "Show a community" opens 12.1.

### 7.28 Add a photo: asked once

`ProfilePhotoNudge` · new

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
- Odd cases:
  - (Proposed) Everyone in a hangout has passed the check by video, so they have a profile picture. This is then about the six photos.
- Open question for the owner: this nudge shows once, at the first hangout with no photo. OK?

### 7.29 Person page: loading

`PersonPageLoading` · changed

- What changed: Changed 26 December 2026: the shapes of the new page.
- When: A person page is opening and its content has not arrived.
- On it:
  - Grey shapes where the polaroid, the name and the first pile will be
- Taps:
  - Back: Where you came from
- Rules:
  - The same as 18.7: blocks in the shape of what is coming, no spinner.
  - After 10 seconds without an answer it becomes 18.9.

### 7.30 Person page: no internet

`PersonPageOffline` · new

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

`PersonPageNarrow` · changed

- What changed: Changed 29 December 2026: no XP and no rank.
- When: The phone is 360 px wide or narrower.
- On it:
  - The gutter drops to 16 px
  - The polaroids get a little smaller. The numbers stay beside them
  - The name is 42/50 instead of 46/50
- Rules:
  - The name wraps to two lines before anything is cut.

### 7.32 Person page at 360 px with the largest text

`PersonPageLargeText` · changed

- What changed: Changed 29 December 2026: no XP and no rank.
- When: The phone is 360 px wide and its text size is at its largest.
- On it:
  - Text at 200%
  - The numbers go above the photos, not beside them
  - How many events goes under the community's name
- Rules:
  - Lines wrap, nothing is cut off. The page scrolls further.
  - The tick grows with the name. It goes to the next line when there is no room beside it.

## 8 Café

Everything about one café: the quick sheet from the map, the full page, the list, search and reviews. Every café in Lahore is here, with or without a punch card.

Who uses it: Customers.

- A café is ranked from 5 reviews. Until then it shows New.
- Only people who were there in the last 30 days can review: scanned by the barista, or checked in at a café without a punch card.
- Rank is never paid for.
- No stock photos. A café without photos has no photo part.
- The sheet and the full page are one surface. The café stays in view above the sheet.
- At the café the buttons are Show my card and Check in. Elsewhere they are Route and Plan a hangout.
- A café without a punch card never looks lesser. It has the same drawing, light and buttons.

### 8.1 Sheet: open

`CafeSheet` · changed · old number 4a

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You tapped a café and you are not there. This one has a punch card.
- On it:
  - Name and Open
  - Who is there, if a friend lets you see it
  - Rating, rank and reviews in one line
  - Until when it is open
  - Your card, and how far the reward is
  - Route with the walk, and Plan a hangout
- Taps:
  - Name, the arrow or swipe up: 8.6 Full café page
  - The rating: The full page, at Rating and rank
  - Your card: 10.3 One punch card
  - Route: Google Maps, walking
  - Plan a hangout: 21.3 Plan a hangout, with this café filled in
  - Tap the map: 5.1 Map: nearest café in focus
- Rules:
  - Same surface as the full page: it grows, it is not a new screen.
  - The café stays in view above the sheet, in warm light.
  - Route is the main button when you are more than 150 m away.
  - A tap on the café's name or on the handle opens the full page too, at every text size, so nobody needs to swipe. Screen readers say "Open the full page".
- Odd cases:
  - This café has a punch card and you hold none: the row shows empty cups and what a full card gives, in white. It turns pink with your first punch.
  - No punch card at all: 8.16.
  - You are there: 8.5.

### 8.2 Sheet: closing soon

`CafeSheetClosingSoon` · changed · old number 4b

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: The café closes in 30 minutes or less.
- On it:
  - Closing soon in amber
  - When it closes, and how many minutes are left
- Taps:
  - As on: 8.1 Sheet: open
- Rules:
  - Amber is only for things running out or waiting on someone.
- Odd cases:
  - (Proposed) The walk is longer than the time left: the line adds "you may not make it".

### 8.3 Sheet: closed

`CafeSheetClosed` · changed · old number 4c

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: The café is closed now.
- On it:
  - Closed in grey, and when it opens next
  - The café dimmed, with its lights off
  - Your card, and Plan a hangout for another day
- Taps:
  - As on: 8.1 Sheet: open
- Rules:
  - Closed is not an error, so it is never red.
  - Hours can be wrong, and events run late. Within 150 m the buttons are the ones on 8.5, closed or not.
- Odd cases:
  - (Proposed) Closed for good: the café leaves the map. Your card stays in the wallet until its rewards run out.

### 8.4 Sheet: new café

`CafeSheetNew` · changed · old number 4d

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: The café has fewer than 5 reviews.
- On it:
  - New, and "not ranked yet", in place of a score
  - Everything else as on any café
- Taps:
  - Ask for a punch card here: 8.15 Full café page: you asked for a card
  - The rest as on: 8.1 Sheet: open
- Rules:
  - Never show an average from fewer than 5 reviews.
  - New has nothing to do with the punch card. This café happens to have none.

### 8.5 Sheet: you are here

`CafeSheetHere` · changed · old number 4f

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You are within 150 m of the café.
- On it:
  - The same as 8.1
  - Show my card and Check in, in place of Route and Plan a hangout
- Taps:
  - Show my card: 9.1 Show my card, for the barista
  - Check in: 9.5 You just checked in, so friends can see you
- Rules:
  - Check in tells your friends you are here. Show my card is the code for the barista. The two never mean the same thing.
  - One does not need the other. You can get punches without checking in.
  - Checked in, the second button is Start a hangout. While your own hangout is on it is Open your hangout.
  - Show my card is the main button here.
- Odd cases:
  - No punch card at this café: 8.17.
  - Location is off: Route and Plan a hangout, with one line to turn location on.

### 8.16 Sheet: no punch card

`CafeSheetNoCard` · new

- What changed: New on 29 December 2026.
- When: You tapped a café without a punch card and you are not there.
- On it:
  - The same sheet
  - "No punch card here yet" and Ask for a punch card here, in white
- Taps:
  - Ask for a punch card here: 8.15 Full café page: you asked for a card
  - Route: Google Maps, walking
  - Plan a hangout: 21.3 Plan a hangout
  - Swipe up: 8.14 Full café page: no punch card

### 8.17 Sheet: you are here, no punch card

`CafeSheetHereNoCard` · new

- What changed: New on 29 December 2026.
- When: You are at a café without a punch card.
- On it:
  - Check in, the main button
  - Plan a hangout
- Taps:
  - Check in: 9.5 You just checked in
  - Swipe up: 8.23 Full café page: you are here, no punch card
- Rules:
  - After you check in, Plan a hangout becomes Start a hangout, which starts now: 9.7.

### 8.6 Full café page

`CafePage` · changed · old number 4e

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You swiped the sheet up, or tapped a café in a list. This one has a punch card and you are not there.
- On it:
  - The café on its street, in warm light, with friends who are there
  - Rating, rank and how many people came in the last 30 days
  - In its own words, the address, hours today and a button to call
  - Photos from the café
  - Your punch card, in full
  - Rating and rank, with coffee, atmosphere and service
  - Two reviews, with the café's reply
  - Opening hours, at the end
- Taps:
  - The rating at the top: Scrolls to Rating and rank
  - The punch card: 10.3 One punch card
  - See all 128 reviews: 8.10 All reviews
  - Call Grove: The phone's dialler
  - Route: Google Maps, walking
  - Plan a hangout: 21.3 Plan a hangout
  - Back: 8.1 Sheet: open
- Rules:
  - Route and Plan a hangout stay at the bottom while the page scrolls.
  - Photos carry "Supplied by Grove".
  - Hours are in one line at the top and in full at the end.
  - The number of people in the last 30 days shows only from 10. Here it counts scans, and at a café without a punch card check-ins.
  - Rank is never paid for.
- Odd cases:
  - No photos: the part is left out. Nothing takes its place.
  - A new café: the rating shows New, and the review part invites the first review.
  - You are there: 8.22.

### 8.22 Full café page: you are here

`CafePageHere` · new

- What changed: New on 29 December 2026.
- When: The same page, within 150 m of the café.
- On it:
  - "You're here" in place of the walk
  - Show my card and Check in at the bottom
- Taps:
  - Show my card: 9.1 Show my card
  - Check in: 9.5 You just checked in
- Rules:
  - Only the line with the address and the two buttons change.
- Odd cases:
  - You are already checked in: Start a hangout takes the place of Check in, as on 9.9.

### 8.14 Full café page: no punch card

`CafePageNoCard` · new

- What changed: New on 29 December 2026.
- When: You opened the page of a café that has no punch card.
- On it:
  - Everything on 8.6 the café has
  - "No punch card here yet" and Ask for a punch card here, where the card would be
  - Not confirmed, beside the hours
  - Is this your café?, at the end
- Taps:
  - Ask for a punch card here: 8.15 Full café page: you asked for a card
  - Is this your café?: A WhatsApp message to the Commotion team
  - Route: Google Maps, walking
  - Plan a hangout: 21.3 Plan a hangout
- Rules:
  - Every café in Lahore is in the app, with or without a punch card. One without never looks lesser: same drawing, same light, same buttons.
  - Not confirmed means the café has not told us its hours. It goes once it does.
  - Reviews here come from people who checked in, because there is no scan. They say "Checked in" in place of "Verified visit".
  - Without photos the part is left out, and so is a café's own text.
- Odd cases:
  - The team's WhatsApp number is not there yet: "Is this your café?" is hidden, like the button on 7.10.

### 8.15 Full café page: you asked for a card

`CafePageAsked` · new

- What changed: New on 29 December 2026.
- When: Right after you tap Ask for a punch card here.
- On it:
  - One line of thanks in the same place
- Rules:
  - One request for each person and café. The line stays.
  - The team sees how many people asked.
  - If the café joins, you get a push: "Juniper now has a punch card". It is on 7.9.

### 8.23 Full café page: you are here, no punch card

`CafePageHereNoCard` · new

- What changed: New on 29 December 2026.
- When: You are at a café that has no punch card.
- On it:
  - Check in and Plan a hangout at the bottom
- Taps:
  - Check in: 9.5 You just checked in
  - Plan a hangout: 21.3 Plan a hangout
- Rules:
  - No Show my card, because nobody here can scan it. Check in is the main button.

### 8.7 Café list, nearest first

`ExploreList` · changed · old number 5a

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You tapped the list button on the map.
- On it:
  - Every café, nearest first
  - Score and rank, walk and hours
  - Search, and the same filters as the map
  - A switch between Nearest first and Top rated
- Taps:
  - Nearest first: 8.21 Café list, top rated
  - A café: 8.6 Full café page
  - The search field: 8.18 Search: ready to type
  - The map button: 5.1 Map: nearest café in focus
- Rules:
  - Nearest first since 29 December 2026, as on the map. It was in rank order.
  - Rows, not boxes.
  - A café outside your area says where it is: Cantt.
  - "#2" is its rank in its own area.
- Odd cases:
  - (Proposed) Location is off: Top rated is on, and there are no walk times.
  - A new café shows New in place of the score.

### 8.21 Café list, top rated

`ExploreListTop` · new

- What changed: New on 29 December 2026.
- When: You switched the list to Top rated.
- On it:
  - The rank in front of each café, from 1
- Taps:
  - Top rated: 8.7 Café list, nearest first
  - A café: 8.6 Full café page
- Rules:
  - Ranks are for one area, the one in the line at the top.
  - Rank is never paid for.
- Odd cases:
  - Cafés with fewer than 5 reviews come after the last rank, as New.

### 8.18 Search: ready to type

`SearchReady` · new

- What changed: New on 29 December 2026.
- When: You tapped search on the map or in the list.
- On it:
  - The field with the keyboard up
  - The list, nearest first, until you type
- Taps:
  - Cancel: 8.7 Café list, nearest first
  - A café: 8.6 Full café page

### 8.8 Search results

`SearchResults` · changed · old number 5b

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You typed in the search field.
- On it:
  - Areas first, then cafés
  - The letters you typed in bold
- Taps:
  - An area: 8.7 Café list, nearest first, for that area
  - A café: 8.6 Full café page
  - Cancel: 8.7 Café list, nearest first
- Rules:
  - The word is area, not neighbourhood.
  - (Proposed) Searches from the second letter, and forgives small spelling slips.
- Odd cases:
  - No internet: 8.20.

### 8.9 Search: nothing found

`SearchEmpty` · changed · old number 5c

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: Nothing matches.
- On it:
  - What you typed
  - "Can't find your café? Tell us", with its name filled in and a field for the area, which you can leave empty
  - Send
- Taps:
  - Send: 8.19 Search: a missing café sent
  - Clear the search: 8.18 Search: ready to type
- Rules:
  - Every café in Lahore should be in the app, so a missing one is something we want to hear about.
  - (Proposed) The person needs no account to look, but signs in to send.

### 8.19 Search: a missing café sent

`SearchSent` · new

- What changed: New on 29 December 2026.
- When: Right after you tap Send.
- On it:
  - One line of thanks, with the café's name
  - Back to the map
- Taps:
  - Back to the map: 5.1 Map: nearest café in focus
- Rules:
  - The team checks it and adds the café. Nothing shows on the map before that.

### 8.20 Search: no internet

`SearchOffline` · new

- What changed: New on 29 December 2026.
- When: You search without internet.
- On it:
  - "No connection. Search needs the internet."
  - The last list, marked as saved
- Taps:
  - A café: 8.6 Full café page, from the saved copy
- Rules:
  - Only cafés you have opened or that were in the last list.
  - The field stays, so you can go on once you are back.

### 8.10 All reviews

`Reviews` · changed · old number 6a

- What changed: Changed 29 December 2026: a check in counts at a café without a punch card.
- When: You tapped See all reviews.
- On it:
  - Score, count and how the stars spread
  - Sort: most recent, highest, lowest, with replies
  - Each review with its date, and "Verified visit" or "Checked in"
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
  - (Proposed) No visit in the last 30 days: the button is locked. It says "Get a punch here first", or, at a café without a punch card, "Check in to review".

### 8.11 Write a review

`WriteReview` · changed · old number 6b

- What changed: Changed 29 December 2026: a check in counts at a café without a punch card.
- When: You were at this café in the last 30 days: scanned by the barista, or checked in if the café has no punch card. A scan by a host at an event is not enough.
- On it:
  - Overall stars, then coffee, atmosphere and service
  - Up to 3 tags
  - Up to 600 characters
  - Who can see it
- Taps:
  - Post review: 8.10 All reviews
  - Close: 8.10 All reviews, after asking if you typed something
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
  - Back to reviews: 8.10 All reviews, without that review
  - Hide everything from Hira Javed: Hides their reviews and their name for you
- Rules:
  - Hiding is only for you. The review stays for others until the team decides.
  - The score does not change when you hide a review.
  - You can hide one person's reviews and name for good, only for yourself.
- Odd cases:
  - (Proposed) After 12.11 it says "We have hidden Margin Notes from you", and the second button is gone.
  - (Proposed) Changed your mind: message the team from 7.10.

### 8.26 Sheet at 360 px wide

`CafeSheetNarrow` · new

- What changed: New on 29 December 2026.
- When: The phone is 360 px wide or narrower.
- On it:
  - The gutter drops to 16 px
  - The café still stands clear above the sheet

### 8.27 Sheet at 360 px with the largest text

`CafeSheetLargeText` · new

- What changed: New on 29 December 2026.
- When: The phone is 360 px wide and its text size is at its largest.
- On it:
  - Name, rating, your card and one button
  - The café, still in view above the sheet
- Taps:
  - Swipe up: The full page, with everything the sheet leaves out
- Rules:
  - The sheet keeps to what fits without hiding the café. Hours, friends and the second button are one swipe away.
  - A tap on the café's name or on the handle opens the full page too, at every text size, so nobody needs to swipe. Screen readers say "Open the full page".

### 8.24 Full café page at 360 px wide

`CafePageNarrow` · new

- What changed: New on 29 December 2026.
- When: The phone is 360 px wide or narrower.
- On it:
  - The gutter drops to 16 px
  - Nothing else changes
- Rules:
  - Lines wrap to two before anything is cut.

### 8.25 Full café page at 360 px with the largest text

`CafePageLargeText` · new

- What changed: New on 29 December 2026.
- When: The phone is 360 px wide and its text size is at its largest.
- On it:
  - The two buttons stand under each other
  - The parts of a line that do not fit go to the next one
- Rules:
  - Nothing is cut off. The page scrolls further.
  - Tab labels stay at 12 px.

## 9 Show my card and check in

Two things you do at a café. Show my card is for the barista, who scans it and adds your punches. Check in is for your friends, who then see that you are there. One does not need the other.

Who uses it: Customers. The barista's side of the scan is on page 16.

- Staff scan the customer. Customers never scan the café.
- The code changes every 30 seconds, works once and works with no internet.
- One drink is one punch. A check-in is never a punch.
- Check in works within 150 m of any café. It asks every time, and nobody sees you before you say yes.
- Friends see you for 2 hours, or until you tap I've left. Nobody else ever sees it.

### 9.1 Show my card

`CheckInPass` · changed · old number 7a

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You tapped Show my card.
- On it:
  - Show this to the barista
  - The code in a pink frame, with your card's café
  - Time left on it
  - How far the reward is
- Taps:
  - The barista scans it: 9.3 Punch added
  - Close: Back to where you were
- Rules:
  - This was called "Your code" and opened from Check in. Check in now means that friends can see you: 9.5.
  - The screen turns bright while it shows, and it closes itself when the scan lands.
  - The code is new every 30 seconds, and each works once.
  - The timer still runs when the phone asks for less motion.
- Odd cases:
  - You pay for friends: the barista sets the number of drinks, up to 20. You can share the punches later: 10.8.
  - (Proposed) The phone's clock is wrong: the barista sees 16.5, code out of date, and the line says to check the time setting.
  - No internet: 18.5.
- For the builder: the screen closes itself when the scan lands. Close is there for when it does not.

### 9.2 Show my card: the code ran out

`CheckInExpired` · changed · old number 7c

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You came back to the app, or unlocked the phone, after the code had run out.
- On it:
  - The frame, with the code dimmed
  - Show a new code
- Taps:
  - Show a new code: 9.1 Show my card
- Rules:
  - Nothing was added. The screen says so.
  - The dimmed code cannot be scanned.
- Odd cases:
  - While the screen stays open the code renews by itself, so this shows only after a break.

### 9.3 Punch added

`CheckInSuccess` · changed · old number 7b

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: The barista confirmed.
- On it:
  - How many punches and where
  - Who added them and when
  - The café and its card, filling cup by cup
  - Share it with a friend
- Taps:
  - Share it with a friend: 10.8 Share punches
  - Done: Where you came from
- Rules:
  - Cups land 80 ms apart. No confetti.
  - Every drink is one punch.
  - Share is there for 24 hours after the punch, here and on the card: 10.3.
- Odd cases:
  - The card is full: 9.4.
  - The order went past the end of the card: the rest starts a new one, and the line says so.
  - Your very first punch ever: 6.7.
  - (Proposed) You have no friends yet: Share opens 7.43 first.

### 9.4 The card is full

`CheckInEvent` · changed · old number C5

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: The barista confirmed, and the last cup of the card is filled.
- On it:
  - The free drink you have now
  - That you can take it now or keep it for 90 days
  - The full card
  - The café in its warm light, with a star
- Taps:
  - Get my free drink: 10.5 Redeem
  - Keep it for later: 7.38 Home: after your card is full
- Rules:
  - The card starts again at 0 at once. The reward waits on its own.
  - This is the one moment where the reward comes before anything else.
- Odd cases:
  - (Proposed) Two rewards from one large order: "2 free drinks at Grove Coffee". Each is redeemed on its own.

### 9.5 You just checked in

`CheckInAsk` · new

- What changed: New on 29 December 2026.
- When: You tapped Check in, at the café.
- On it:
  - Your bubble at the café's door
  - What your friends would see, and for how long
  - Allow friends to see you're here
  - Not now
- Taps:
  - Allow friends to see you're here: 9.6 Friends can see you
  - Not now: 9.8 You tapped Not now
- Rules:
  - Check in only works within 150 m of the café, also when its hours say closed.
  - It needs an account, not the check with a video.
  - (Proposed) At most 5 cafés a day. Check-ins are deleted after 30 days.
  - It asks every time. Nobody sees you before you say yes.
  - Only friends see it. Never the café, other people, or a public list.
  - It ends after 2 hours, or when you tap I've left, or when you check in somewhere else.
  - A check-in never sends anybody a push.
- Odd cases:
  - (Proposed) No friends yet: the same question, with "Add a friend" under it.
  - No internet: 9.11.
  - A check-in is not a punch, and adds nothing to your card.
  - Your own hangout is on somewhere else: the app asks first, because it ends too.

### 9.6 Friends can see you

`CheckInSeen` · new

- What changed: New on 29 December 2026.
- When: You allowed it.
- On it:
  - Friends can see you're here, and until when
  - I've left
  - Start a hangout
  - Your bubble on the map, like the one your friends see
- Taps:
  - I've left: Ends it at once
  - Start a hangout: 21.27 Start a hangout now
- Rules:
  - Your own bubble says You.
  - Time is always shown as "until 4:30 pm", never as a countdown.

### 9.8 You tapped Not now

`CheckInHidden` · new

- What changed: New on 29 December 2026.
- When: You tapped Not now.
- On it:
  - You're checked in
  - Let friends see you, as a quiet link
  - Start a hangout
- Taps:
  - Let friends see you: 9.6 Friends can see you
  - Start a hangout: 21.27 Start a hangout now, which tells friends where you are, and says so
- Rules:
  - Nobody sees you. There is no bubble on the map.
  - (Proposed) The app does not ask again on this visit.

### 9.9 A friend is there too

`CheckInWithFriend` · new

- What changed: New on 29 December 2026.
- When: You are checked in and a friend is there too.
- On it:
  - You and Sana are here
  - Both bubbles at the door
  - Show my card and Start a hangout
- Taps:
  - Show my card: 9.1 Show my card
  - Start a hangout: 21.27 Start a hangout now
  - Sana's name: 7.12 Person page
- Rules:
  - (Proposed) The row names one friend and counts the others: "You, Sana and 2 others are here".

### 9.7 Friends can see you, the sheet opened again

`CheckInSeenSheet` · new

- What changed: New on 29 December 2026.
- When: You are checked in and open the sheet of that café again.
- On it:
  - You're here, until when, and I've left
  - The rest of the sheet
  - Start a hangout
- Taps:
  - I've left: Ends it at once
  - Start a hangout: 21.27 Start a hangout now
  - Swipe up: 8.23 Full café page: you are here, no punch card
- Rules:
  - Once you are checked in the button is Start a hangout, because it can start now. Everywhere else it is Plan a hangout.

### 9.10 The map a little later

`CheckInLater` · new

- What changed: New on 29 December 2026.
- When: You go back to the map while you are checked in.
- On it:
  - The café you are at, first and in focus
  - Your bubble, and your friends' at other cafés
  - You're here, and until when, in the box
- Taps:
  - The box: 9.7 Friends can see you, the sheet opened again
  - Swipe: The next café
- Rules:
  - Walk times count from where you are now, so the café you are at has none.

### 9.11 Check in without internet

`CheckInOffline` · new

- What changed: New on 29 December 2026.
- When: You tapped Check in without internet.
- On it:
  - One line above the buttons
- Rules:
  - Nothing is kept to send later: friends would see you at a café you may have left.
  - Show my card works without internet: 18.5.

## 10 Wallet and rewards

Your punch cards, one per café brand, and the rewards they turn into.

Who uses it: Customers.

- Punches belong to one café brand. A chain shares one card between its locations.
- A reward lasts 90 days, with a notice 7 days before it ends.
- The line under a card always says how close the reward is.
- The wallet is not a tab. It opens from the ticket in the top bar, which has a pink dot while a reward is ready: 3.13.
- A full card is a reward, and the card starts again at 0 at once. The reward waits on its own until it is used or its 90 days are over.
- The punches of an order can be shared with friends once, within 24 hours.

### 10.1 All punch cards

`Wallet` · changed · old number 8a

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You tapped the ticket in the top bar.
- On it:
  - The reward that comes first, drawn on its street
  - Other rewards as rows
  - One row per card: cups, how far, and what a full card gives
- Taps:
  - A reward: 10.4 Reward ready
  - A card: 10.3 One punch card
  - Back: The screen you came from
- Rules:
  - Rewards first: the one at the café you are at, otherwise the nearest.
  - A full card is a reward and a new card at 0, so the same café can have both.
  - Cards after that: the one closest to a reward first.
  - Rows, not boxes.
- Odd cases:
  - A reward ends within 7 days: its line turns amber and shows the date.
  - No reward: the card closest to one stands on the street.
  - No cards yet: 10.2.

### 10.6 All punch cards: one just filled

`WalletReward` · new

- What changed: New on 29 December 2026.
- When: Your card at the café you are at just filled.
- On it:
  - That reward first, with "You're here"
  - The Lantern reward as a row
  - The Grove card, started again at 0
- Taps:
  - The reward: 10.4 Reward ready
  - A card: 10.7 One punch card: just started again

### 10.2 No cards yet

`WalletEmpty` · changed · old number New

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You have no punch card.
- On it:
  - The nearest café with a punch card, on its street
  - One line on how a card works
  - See Grove Coffee
- Taps:
  - The café or the button: 8.1 Sheet: open
  - Back: The screen you came from
- Rules:
  - No fake card and no sample café.
- Odd cases:
  - Goes away for good after the first punch.
  - (Proposed) Location is off: the best ranked café with a punch card.

### 10.3 One punch card

`CardDetail` · changed · old number 8b

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You tapped a card.
- On it:
  - The café on its street
  - The card at full size, and how far the reward is
  - Share 2 punches, while there is something to share
  - The café's rules in its own words
  - Every punch, with date and barista
- Taps:
  - Share 2 punches: 10.8 Share punches
  - Route to Grove: Google Maps, walking
  - Back: 10.1 All punch cards
- Rules:
  - One Share row for each order, for 24 hours. After that it goes.
  - At the café the button is Show my card: 10.7.
  - A taken-back punch stays in the list, crossed through with the reason. Punches you shared stay too, with the friend's name.
  - A card you have started keeps its number of cups.
- Odd cases:
  - (Proposed) The café changed its card: your current card finishes on the old rules.

### 10.7 One punch card: just started again

`CardDetailReward` · new

- What changed: New on 29 December 2026.
- When: The card filled and started again, and you are still at the café.
- On it:
  - The new card at 0
  - The free drink under it, with the day it ends
  - A Share row for each order of today
  - Show my card
- Taps:
  - 1 free drink: 10.4 Reward ready
  - Share 2 punches: 10.9 Share punches from a full card, for the order that filled the card
  - Show my card: 9.1 Show my card
- Rules:
  - The reward has its own row until it is used or its 90 days are over.

### 10.8 Share punches

`SharePunches` · new

- What changed: New on 29 December 2026.
- When: You tapped Share, within 24 hours of an order.
- On it:
  - The order, and until when you can share it
  - Your friends, with a count each
  - How many punches are left to give
  - Your card after
  - Share 1 punch
- Taps:
  - Give one, or + and -: Moves punches between you and a friend
  - Share 1 punch: 10.10 Punches shared
- Rules:
  - Friends only, and once for each order. You cannot take it back.
  - Only the punches move. The visit stays yours.
  - Punches on the new card go first.
  - A friend who works at that café cannot get punches from it, and is not in the list.
  - Every share is recorded.
- Odd cases:
  - (Proposed) You have no friends yet: 7.43.
  - The barista undoes the order: the friend's punch goes too, and both of you are told.
  - Nobody chosen yet: the button is grey.

### 10.9 Share punches from a full card

`SharePunchesReward` · new

- What changed: New on 29 December 2026.
- When: The order you want to share filled your card.
- On it:
  - The same screen, with your card after
  - Your free drink at Grove Coffee goes away
  - Share 1 punch and lose the reward
- Taps:
  - Share 1 punch and lose the reward: 10.10 Punches shared
- Rules:
  - The warning shows as soon as you give one away, before you tap the button.
  - It works only until the reward is used.
- Odd cases:
  - The reward was used already: this order cannot be shared, and its row on the card is gone.

### 10.10 Punches shared

`SharePunchesDone` · new

- What changed: New on 29 December 2026.
- When: The punches are with your friend.
- On it:
  - Who got what, and where
  - Your card, as it is now
- Taps:
  - Done: 10.3 One punch card
- Rules:
  - Your friend gets a push that opens their card.
  - If they had no card there, this punch starts one.

### 10.4 Reward ready

`RewardReady` · changed · old number 8c

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You tapped a reward.
- On it:
  - The free drink and its café, in warm light
  - Until when you can keep it
  - Route, when you are not there
  - Get my free drink
- Taps:
  - Route: Google Maps, walking
  - Get my free drink: 10.5 Redeem
  - Close: Where you came from
- Rules:
  - It keeps for 90 days, with a push 7 days before it ends.
  - It is used at any café of the brand that gave it.
  - "Free drink" is what this café gives. Another café can write its own words.
- Odd cases:
  - You are at the café: no Route, and Get my free drink is the burgundy button.
  - (Proposed) Two rewards at one café: the one that ends first is used first.

### 10.5 Redeem

`Redeem` · changed · old number 8d

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You tapped Get my free drink at the counter.
- On it:
  - Show this to the barista
  - A code in the pink frame of Show my card
  - 4 digits to read out if the camera fails
  - Not now, keep my reward
- Taps:
  - The barista scans it: The reward is used
  - Not now, keep my reward: 10.4 Reward ready
- Rules:
  - Only the barista's scan uses the reward. Opening this screen does not.
- Odd cases:
  - (Proposed) You are not at the café: it still opens, and says which café it works at.
  - (Proposed) The café is closed: the button in 10.4 is off.

## 11 The ticket and the door

Going to an event gives you a ticket. The host scans it at the door on their own phone, and that is how the app knows you came. The Leaderboard was on this page. It is hidden for launch, not dropped: its boards are in the archive of the repo.

Who uses it: Guests with a ticket, and the hosts of the event: its organisers and co-hosts.

- The host scans tickets, not the barista. The barista scans punch cards and nothing else.
- A ticket changes every 2 minutes and works once.
- Scanning works from 30 minutes before the start until the end. After that hosts can mark people by hand for 24 hours.
- Hosts have no ticket and are not counted.
- A walk-in gets a place and a ticket in one tap, and raises the number going.
- If the café gives a double punch, it counts for the drinks after the host has scanned the ticket: 17.2.
- The ticket is white and in the shape of the bubble on the map. The punch card is pink. Nobody should mix them up.

### 11.1 Your ticket

`EventTicket` · new

- What changed: New on 29 December 2026.
- When: You are going, and tapped Open my ticket or Ticket.
- On it:
  - The community's mark and the event
  - The code, in a white bubble
  - Time left on it
  - Your name
  - Show this to the host
- Taps:
  - The host scans it: 11.2 Your ticket, just scanned
  - Close: Where you came from
- Rules:
  - The host scans it at the door, not the barista.
  - New every 2 minutes. Each ticket works once.
  - It is there as soon as you are going, and works from 30 minutes before the start until the end.
  - It looks like the bubble on the map, so nobody mixes it up with the pink punch card.
  - Your name is on it even if you hide it on the event page. Only the hosts see it here.
- Odd cases:
  - (Proposed) No internet: the last code shows with "Saved", and the host can mark you by hand.
  - The screen turns bright while it shows.
  - Your place is not paid yet: the ticket opens once the host has confirmed the payment, or 1 hour before the start if the host has not answered.

### 11.2 Your ticket, just scanned

`EventTicketUsed` · new

- What changed: New on 29 December 2026.
- When: The host scanned your ticket.
- On it:
  - You're in
  - The café at night, with your bubble under the community's mark
  - Until when the event is on
- Taps:
  - Close: 12.12 Event page: on now
- Rules:
  - Being there counts once, from this scan or from a mark by hand.
  - Some cafés give a double punch at an event. It starts to count from this moment: 17.2.

### 11.3 Ticket and event page: four more states

`EventTicketStates` · new

- What changed: New on 29 December 2026.
- When: Four states, at half size.
- On it:
  - The host's page before the doors open. At full size: 13.18
  - The scanner without internet
  - The scanner without the camera
  - The event page afterwards, for somebody who was not scanned
- Rules:
  - Without internet the host marks people by hand later: 11.7.
  - "We didn't see you there" is not a complaint. It tells you what to do if you came.

### 11.4 The scanner

`HostScanner` · new

- What changed: New on 29 December 2026.
- When: The host tapped Scan tickets on 13.7.
- On it:
  - How many of the guests are here
  - The camera, with a frame in the shape of the ticket
  - Mark by hand
  - The torch
- Taps:
  - A good ticket: 11.5 A good scan
  - Anything else: 11.6 The scanner's other answers
  - Mark by hand: 11.7 Marking by hand
  - Close: 13.7 Manage one event
- Rules:
  - It opens 30 minutes before the start and works until the end.
  - Every host of the event can scan, on their own phone and at the same time.
  - The count goes up on every host's phone.
- Odd cases:
  - No camera or no internet: 11.3.

### 11.5 A good scan

`HostScanGood` · new

- What changed: New on 29 December 2026.
- When: The camera read a good ticket.
- On it:
  - The guest's name, and "is in"
  - The count, one higher
- Taps:
  - The next ticket: The camera is ready again by itself
- Rules:
  - The full name, so the host can greet them.
  - The phone buzzes once.
  - Nobody can scan their own ticket.
- Odd cases:
  - Host and guest blocked each other: the ticket works, and it says "Guest with a ticket", without a name.

### 11.6 The scanner's other answers

`HostScanProblems` · new

- What changed: New on 29 December 2026.
- When: The ticket cannot be used, or needs a look. Five answers, at half size.
- On it:
  - Already used, and when
  - The name, with Payment not confirmed
  - For another event
  - This code is out of date
  - That's their punch card
- Taps:
  - Payment not confirmed: The proof of the payment, with Received and Not received
- Rules:
  - Amber means do something, never that the guest did wrong.
  - Each answer says what to ask the guest for.
  - Somebody whose payment is not confirmed is let in. The host settles it with them.
- Odd cases:
  - (Proposed) The guest cancelled: "Hira Javed gave up this place", and Let in if there is room.
  - The event is full and they have no place: the scanner cannot add them. Walk-ins get a ticket on the event page.

### 11.7 Marking by hand

`HostMark` · new

- What changed: New on 29 December 2026.
- When: The host tapped Mark by hand, on the scanner, on 13.7, or afterwards on 11.8.
- On it:
  - People who were not scanned, at the top
  - Everybody else, with the time of the scan
  - How many came
- Taps:
  - Somebody who was not scanned: Marks them. A second tap takes it back
  - Back: 13.7 Manage one event
- Rules:
  - It works until 24 hours after the end. The screen shows the real time: here 11 pm tomorrow.
  - Only people who had a place are here.
  - A scan cannot be taken back here.
  - A mark by hand counts the same as a scan, and the app keeps who set it.

### 11.8 The host's page after the event

`HostAfter` · new

- What changed: New on 29 December 2026.
- When: The event has ended and you are its host.
- On it:
  - This event is over
  - How many came
  - Until when you can mark people
  - Mark by hand
- Taps:
  - Mark by hand: 11.7 Marking by hand
  - Announce it: 13.3 Write an announcement
  - See the event page: 12.13 Event page: over
- Rules:
  - 24 hours after the end the number is final, and Mark by hand is gone.
  - Hosts are not counted. They have no ticket.

### 11.9 Your ticket at 360 px wide

`EventTicketNarrow` · new

- What changed: New on 29 December 2026.
- When: The phone is 360 px wide or narrower.
- On it:
  - The ticket is narrower. The code keeps its size

### 11.10 Your ticket at 360 px with the largest text

`EventTicketLargeText` · new

- What changed: New on 29 December 2026.
- When: The phone is 360 px wide and its text size is at its largest.
- On it:
  - The code comes first, then the event and your name
  - The page scrolls
- Rules:
  - The code is never made smaller to fit more text.

### 11.11 The scanner at 360 px wide

`HostScannerNarrow` · new

- What changed: New on 29 December 2026.
- When: The host's phone is 360 px wide or narrower.
- On it:
  - The same, with a smaller camera picture

### 11.12 The scanner at 360 px with the largest text

`HostScannerLargeText` · new

- What changed: New on 29 December 2026.
- When: The host's phone is 360 px wide and its text size is at its largest.
- On it:
  - Words stand under the frame, never over it

## 12 Communities and events

Book circles, run crews, game nights. People come to Commotion for these, so they get a tab of their own.

Who uses it: Customers. What organisers see is on page 13.

- Following means event alerts. Joining means you count as a member.
- Member lists are hidden. Each person can choose to show their name.
- Events are at cafés, for 4 to 60 people. Any café in the app can be picked.
- Being there counts when a host scans your ticket, or marks you by hand: page 11.
- No chat in a community. A community can link its WhatsApp group. Chat is only in hangouts, page 21, and between friends, 7.47.
- The Commotion team approves every community one by one. People can now ask for one in the app: 12.17.
- Organisers go straight to their community when they open the tab: 13.1.
- Not verified: the event, the day and the area show, never the café. Women-only events show only to verified women.
- Communities are ranked by how many guests came this month, never by members. The list shows once three communities have had guests.

### 12.1 Communities tab

`Communities` · changed · old number C2a

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You opened the tab and you belong to at least one.
- On it:
  - Tonight's event, drawn on the street, with the community's mark above the café
  - Later this week
  - Your communities and their next event
  - Most visited this month
  - Others to discover
- Taps:
  - Tonight's event: 12.6 Event page
  - An event: 12.6 Event page
  - Your community: 12.4 Community page: joined
  - See all: 12.24 Most visited this month
  - Another community: 12.3 Community page
  - +: 12.17 Submit your community
  - Ticket: 10.1 All punch cards
- Rules:
  - One event stands on the street: yours first, then the next one to start.
  - Nothing on tonight: 12.23.
  - Not verified: 12.22.
  - The + shows only to people who organise no community and have no request waiting. Its spoken label is "Submit your community".
  - Rows, not boxes.
  - Most visited shows once three communities have had guests.
- Odd cases:
  - You organise one or more: 12.15 and 12.16.
  - Your request is waiting: 12.19.
  - You have joined nothing: 12.2.

### 12.23 Communities tab: nothing on tonight

`CommunitiesNoneTonight` · new

- What changed: New on 29 December 2026.
- When: Nothing is on tonight.
- On it:
  - The next event, with its day, on its street
- Taps:
  - The event: 12.6 Event page
- Odd cases:
  - No event is planned at all: the street is left out, and the page starts with Your communities.

### 12.22 Communities tab: not verified

`CommunitiesNotVerified` · new

- What changed: New on 29 December 2026.
- When: You are not verified. Only the top of the tab changes.
- On it:
  - The street without a café in focus
  - Tonight, and the area
  - The name of the event and the community
  - Verify to see where
- Taps:
  - The event: 12.26 Event page: not verified
  - Verify to see where: The check with a picture and a short video
- Rules:
  - The app is never sent the café, so nothing on the drawing gives it away.
  - Women-only events do not show at all.

### 12.2 Communities tab: nothing joined

`CommunitiesNew` · changed · old number C2b

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You have not joined or followed any.
- On it:
  - Tonight's event on the street, as for everyone
  - One line on what joining does
  - Every community, to discover
  - Most visited this month
- Taps:
  - A community: 12.3 Community page
  - A filter chip: Only that kind
  - +: 12.17 Submit your community
- Rules:
  - Parts with nothing in them are left out, not shown empty.

### 12.24 Most visited this month

`MostVisited` · new

- What changed: New on 29 December 2026.
- When: You tapped See all beside Most visited this month.
- On it:
  - Communities by how many guests came this month
  - How many events they held
  - "Yours" on the ones you belong to
- Taps:
  - A community: 12.3 Community page
  - Back: 12.1 Communities tab
- Rules:
  - This takes the place of the communities board on the Leaderboard. It counts one month and has no points.
  - A guest is somebody who was scanned at the door or marked by hand. Hosts do not count, and neither do members who did not come.
  - Somebody who comes to three events counts three times.
  - The same number of guests: the one that reached it first is above.
  - It starts again on the 1st.
  - It shows once three communities have had guests.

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
  - To leave, see 12.10.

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

`EventPage` · changed · old number C4a

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You tapped an event. This is before you join.
- On it:
  - Who, what, when and where, with the café on its street
  - Places taken, and who can come
  - What the host café gives
  - Who is going, only people who chose to show it
  - Going, always at the bottom
- Taps:
  - The café: 8.6 Full café page
  - The community: 12.3 Community page
  - Going: 12.25 Event page: you are going
  - Show my name: 12.9 Your settings for one community
  - Report this event: 12.11 Report a community or event
  - Share: The invite link
- Rules:
  - Going gives you a ticket for the door: 11.1. The host scans it.
  - The button stays at the bottom while the page scrolls.
  - A café can give a double punch. It counts for the drinks you order after the host has scanned you.
  - An event can be at any café. Only one with a punch card is asked first.
  - Hosts are not counted and are not in the list.
  - Paid events are built and stay: the Price row for the organiser, and paying with a screenshot for the guest. They are not drawn here.
- Odd cases:
  - Not verified: 12.26.
  - It has started: 12.12.
  - It is over: 12.13.
  - (Proposed) It costs money: the button says "Going, Rs 500" and opens the payment. Those screens are not on this sheet yet.

### 12.25 Event page: you are going

`EventPageGoing` · new

- What changed: New on 29 December 2026.
- When: You are going.
- On it:
  - Open my ticket
  - You're going, with Cancel my place
  - The number going, with you in it
- Taps:
  - Open my ticket: 11.1 Your ticket
  - Cancel my place: Gives your place to the first person waiting
- Rules:
  - You can cancel until the start.
  - The first time, the app asks if your name may show: 12.14.

### 12.26 Event page: not verified

`EventPageLocked` · new

- What changed: New on 29 December 2026.
- When: You are not verified.
- On it:
  - The event, its community and the day
  - "A café in Gulberg III" in place of its name
  - The street without the café
  - Verify to see where
- Taps:
  - Verify to see where: The check with a picture and a short video. It is not on this sheet yet
- Rules:
  - The server sends the title, the community, the day and the area, and nothing else.
  - So there is no time, no number going and no description. Hosts often name the café in the description.
- Odd cases:
  - A women-only event, opened from a link by anyone who is not a verified woman: "This event isn't available to you".

### 12.7 Every state of the event button

`EventStates` · changed · old number C4b

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: The bar at the bottom of the event page, and the line above it. One state at a time.
- On it:
  - Before you join
  - You're going
  - On now, with a place
  - On now, without a place: Walk in
  - Full
  - On the waitlist
  - The organisers choose
  - Request sent
  - Not verified
  - Over
  - Cancelled
- Taps:
  - Going: You're going, with a ticket
  - Cancel my place: Your place goes to the first person waiting
  - Walk in: A place and a ticket at once
  - Join the waitlist: You're 3rd on the waitlist
  - Request to join: Request sent
- Rules:
  - Walk in shows from 30 minutes before the start until the end, if the organisers allow it and there is room. It adds you to the number going.
  - The waitlist moves up by itself, with a push.
  - Hosts are not counted and have no ticket.
  - Paid events are built and stay: the Price row for the organiser, and paying with a screenshot for the guest. They are not drawn here.
- Odd cases:
  - (Proposed) Two people tap the last place at once: one gets it, the other sees Join the waitlist at once.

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
  - A switch: Changes at once, no Save
  - Leave Margin Notes: 12.10 Leave: are you sure
  - Back: 12.4 Community page: joined
- Rules:
  - Your name is hidden until you turn it on, community by community.
  - Reminders for events you go to are set in 7.3, not here.
  - Names are hidden until you turn them on. The app asks once, at your first Going: 12.14.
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
  - Close: Back to the page
- Rules:
  - The organisers are never told who reported.
  - The same screen for an event, with the event's name.
- Odd cases:
  - (Proposed) Safety reports go to the top of the team's list.

### 12.12 Event page: on now

`EventNow` · changed · old number New

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: From 30 minutes before the start until the end, for someone who is going.
- On it:
  - On now, and until when
  - How many are going, and whether walk-ins are welcome
  - Open my ticket
- Taps:
  - Open my ticket: 11.1 Your ticket
- Rules:
  - The ticket opens anywhere, but the host scans it at the door.
- Odd cases:
  - Already scanned: "You're in" with a tick, and no button.
  - Not going, and there is room: Walk in, on 12.7.

### 12.13 Event page: over

`EventOver` · changed · old number New

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: The event has ended.
- On it:
  - How many people came, never who
  - You were there, if you were scanned or marked
  - See the next Margin Notes event
- Taps:
  - See the next Margin Notes event: 12.3 Community page
- Rules:
  - The double punch and Who is going are gone.
- Odd cases:
  - You were going but were not scanned: "We didn't see you there. If you came, ask the host to mark you." See 11.3.
  - Not coming has no penalty.

### 12.14 Show your name?

`EventNameAsk` · changed · old number New

- What changed: Changed 29 December 2026: words only.
- When: The first time you tap Going, once for each person.
- On it:
  - Why you are asked
  - Two equal buttons
  - Where to change it later
- Taps:
  - Show my name: 12.6 Event page, with your name under Who is going
  - Keep it hidden: 12.6 Event page
- Rules:
  - The hosts see the name on your ticket either way. Closing it means hidden. It never comes back.
  - Your answer counts for every community, until you change one in 12.9.
  - It never shows together with 18.3: that one waits for your next punch.
- Odd cases:
  - An event that needs approval: it asks when you tap Request to join.

### 12.15 Communities tab: you organise one

`CommunitiesManagedOne` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You organise one community and tap View all communities on its page. Opening the tab itself takes you to 13.1.
- On it:
  - Managed by you, right under tonight's event: the mark, the name and the one thing that needs you
  - The rest of the tab, as on 12.1
  - No + button
- Taps:
  - Managed by you row: 13.1 Community page: organiser view
  - Everything else: As on 12.1 Communities tab
- Rules:
  - The line shows one thing, the first that is true: people waiting for your answer, a café that has not answered, then your next event.
  - A line that waits on someone is in the caution colour.
  - A community listed here is not repeated under Your communities.
  - The role is still called organiser. "Managed by you" is only this section's title.
- Odd cases:
  - Nothing is waiting and no event is planned: the line reads "No event planned".

### 12.16 Communities tab: you organise two

`CommunitiesManagedTwo` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You organise two or more communities and open the Communities tab.
- On it:
  - Managed by you, with one row per community
  - The rest of the tab, as on 12.1
- Taps:
  - Managed by you row: 13.1 Community page: organiser view, for that community
- Rules:
  - With two or more you land on the tab, because the app cannot know which one you want.
  - Rows that need you come first, then by next event.
- Odd cases:
  - You stop organising all but one: the tab opens on that community again.

### 12.17 Submit your community

`SubmitCommunity` · new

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

`SubmitCommunitySent` · new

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

`CommunitiesWaiting` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You sent a community for approval and the team has not answered.
- On it:
  - Your request, right under tonight's event: the name and "We're looking at it"
  - The rest of the tab, as on 12.1
  - No + button
- Taps:
  - The row: 12.20 Your request
- Rules:
  - One request at a time per person, so the + is hidden while one waits.
  - The row has the caution colour: it is waiting on someone.
- Odd cases:
  - You have joined nothing: the row sits above the line from 12.2.

### 12.20 Your request

`SubmitCommunityWaiting` · new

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

`SubmitCommunityDeclined` · new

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

### 12.27 Communities tab at 360 px wide

`CommunitiesNarrow` · new

- What changed: New on 29 December 2026.
- When: The phone is 360 px wide or narrower.
- On it:
  - The gutter drops to 16 px
  - Nothing else changes

### 12.28 Communities tab at 360 px with the largest text

`CommunitiesLargeText` · new

- What changed: New on 29 December 2026.
- When: The phone is 360 px wide and its text size is at its largest.
- On it:
  - What stands at the right of a row goes under its title
- Rules:
  - Lines wrap and nothing is cut off.
  - Tab labels stay at 12 px.

## 13 Organiser

What a community's organiser does: keep the page right, post events, tell people things, and look after who comes. Scanning tickets at the door is on page 11.

Who uses it: One to three organisers per community, approved by the Commotion team. They use their own phone, signed in with their own Google or Apple account. The team links them with a one-time link.

- Every host of an event can scan tickets and mark people by hand, on their own phone.
- They never see phone numbers or a member list. They see the names of people who have a place.
- Only a café with a punch card is asked, and has 48 hours. At any other café the event is live at once.
- There is no separate organiser app: the same community page with more buttons.
- An organiser of one community lands on it when they open the Communities tab. The role is still called organiser.
- Setting a price shows only to hosts the team allows.

### 13.1 Community page: organiser view

`CommunityPageOrganiser` · changed · old number C10b

- What changed: Changed 29 December 2026: Post an event, in place of Propose an event.
- When: You organise one community and open the Communities tab: you land here, with no list first. Also when you tap a Managed by you row.
- On it:
  - The public page, plus an Organiser chip
  - Post an event, Edit page, Announce, Manage your events
- Taps:
  - Post an event: 13.5 Post an event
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
  - Close: Asks if you changed something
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
  - Close: Asks if you typed something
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
  - Delete announcement: Takes it off the page
- Rules:
  - A push that is already sent cannot be called back.

### 13.5 Post an event

`ProposeEvent` · changed · old number C10a

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You tapped Post an event. The café you picked has a punch card.
- On it:
  - Title, café, day and time
  - Places, 4 to 60
  - What it is about
  - Who can come, walk-ins, repeats, as rows that open
  - A note to the café
  - Send to Juniper
- Taps:
  - Who can come: 13.15 Who can come
  - Send to Juniper: 13.17 Event sent to the café
  - The café: Pick any café
- Rules:
  - Any café in the app can be picked. Only one with a punch card is asked, and has 48 hours. No answer means no.
  - A café without a punch card is not asked: 13.14.
  - Setting a price shows only to hosts the team allows.
  - Paid events are built and stay: the Price row for the organiser, and paying with a screenshot for the guest. They are not drawn here.
- Odd cases:
  - The café is closed then: that time cannot be picked.
  - (Proposed) A repeating event: the café says yes once for the whole run.

### 13.14 Post an event: a café without a punch card

`PostEventNoCard` · new

- What changed: New on 29 December 2026.
- When: The same form, with a café that has no punch card.
- On it:
  - Post event, in place of Send to
  - No note to the café
- Taps:
  - Post event: 13.16 Event posted
- Rules:
  - It is live at once, because nobody at the café uses Commotion.
  - Hours that are not confirmed never stop an event.
  - (Proposed) The team gets a notice of each of these, and can cancel one if the café objects.

### 13.15 Who can come

`WhoCanCome` · new

- What changed: New on 29 December 2026.
- When: You tapped Who can come on the form.
- On it:
  - Open to all, or you approve each person
  - Women only, on its own switch
  - Done
- Taps:
  - Done: Back to the form
- Rules:
  - Women only means only verified women see it. Nobody else sees it, not even as a row without a place.
  - The two can be used together.
- Odd cases:
  - (Proposed) Women only shows only to organisers who are verified women.

### 13.16 Event posted

`EventPosted` · new

- What changed: New on 29 December 2026.
- When: Right after you post at a café without a punch card.
- On it:
  - The café on its street, with your mark above it
  - What, when and where
  - Share it, and See the event page
- Taps:
  - Share it: The invite link, for WhatsApp or anywhere else
  - See the event page: 12.6 Event page
- Rules:
  - Members and followers get a push.
  - The link opens the event, or the store first for somebody without the app.

### 13.17 Event sent to the café

`EventSent` · new

- What changed: New on 29 December 2026.
- When: Right after you send it to a café with a punch card.
- On it:
  - The café on its street, with your mark above it, still dim
  - Until when it can answer
  - See your events
- Taps:
  - See your events: 13.6 Your events
- Rules:
  - You get a push either way.
  - Members hear about it once the café says yes.
- Odd cases:
  - No answer in 48 hours: the request lapses and every host is told.

### 13.6 Your events

`OrganiserEvents` · changed · old number New

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You tapped Manage your events.
- On it:
  - Every event you run, soonest first
  - Its state: posted, accepted, waiting, declined
  - How many are going, or how many want to join
  - Post an event
- Taps:
  - An event: 13.18 Manage one event: before the doors open
  - People who want to join: 13.10 Approve people
  - Pick another café: 13.5 Post an event, filled in
  - Post an event: 13.5 Post an event
- Rules:
  - Amber is waiting on the café. Red is declined.
  - Posted means the café was not asked, because it has no punch card.
  - Paid events are built and stay: the Price row for the organiser, and paying with a screenshot for the guest. They are not drawn here.
- Odd cases:
  - (Proposed) No answer in 48 hours: it shows "No answer from Juniper", with Pick another café.

### 13.18 Manage one event: before the doors open

`ManageEventBefore` · new

- What changed: New on 29 December 2026.
- When: You are a host and the doors are not open yet.
- On it:
  - How many are going
  - When scanning opens
  - Scan tickets, still off
  - Cancel event
- Taps:
  - Change details: 13.8 Change an event
  - Cancel event: 13.9 Cancel an event
- Rules:
  - The day and the café are locked in the last 3 hours. Cancelling still works until the start.

### 13.7 Manage one event

`ManageEvent` · changed · old number New

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You are a host and the event is on.
- On it:
  - On now, and until when
  - How many of the guests are here
  - Announce, change, door QR, see the page
  - Scan tickets
- Taps:
  - Scan tickets: 11.4 The scanner
  - Announce it: 13.3 Write an announcement
  - Change details: 13.8 Change an event
  - Door QR: A code to show or print
  - See the event page: 12.6 Event page
- Rules:
  - Scanning opens 30 minutes before the start. Before that: 13.18.
  - Every host of the event can do this from their own phone.
  - The door QR opens the community, ready to join. It does not check anyone in.
- Odd cases:
  - The event has ended: 11.8.

### 13.8 Change an event

`ChangeEvent` · changed · old number New

- What changed: Changed 29 December 2026: only a café with a punch card is asked.
- When: You tapped Change details.
- On it:
  - A warning as soon as you touch the time or café
  - Date, start, end, café, places, description
- Taps:
  - Send to Juniper: 13.7 Manage one event
  - Close: Asks if you changed something
- Rules:
  - At a café with a punch card, a new time or café is a new request. The old one stands until the café says yes. At any other café it changes at once.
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
  - Approve: They are going, and get a push
  - Decline: They get a push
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
  - Waitlist: They join the waitlist
  - Decline: They get a push
- Rules:
  - (Proposed) The waitlist order is the order you approve.
- Odd cases:
  - (Proposed) You raise the number of places in 13.8: the waitlist moves up at once.

### 13.12 Approve people: nobody waiting

`ApproveRequestsNone` · build · old number New

- When: Every request has an answer.
- On it:
  - How many are going
  - That new requests come with a push
- Taps:
  - Share the event: The phone's share sheet

### 13.13 Community page: just approved

`CommunityPageFresh` · changed

- What changed: Changed 29 December 2026: Post your first event, in place of Propose.
- When: You open the push that says your community is approved, and every time you open the Communities tab until the three things are done.
- On it:
  - The name, the kind and the Organiser chip
  - A line that it is approved
  - Get started: add your mark, write About, post your first event
  - Empty sections where the page will fill in
- Taps:
  - Add your mark, Write About: 13.2 Edit the page
  - Post your first event: 13.5 Post an event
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
- When: You tapped Manage Grove Coffee in Settings.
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
  - Changes to 14.1 after the first scan.

### 14.3 Event request

`OwnerEventRequest` · changed · old number New

- What changed: Changed 29 December 2026: words only.
- When: A community asked to hold an event here.
- On it:
  - Who asks and how many events they have held
  - What, when, how many people
  - Their note
  - What you give people who come
  - Accept and Decline
- Taps:
  - Accept event: 14.1 Manage café, and the organiser gets a push
  - Decline: Asks for a reason, then 14.1 Manage café
- Rules:
  - Only cafés with a punch card are asked. The same request is on the counter phone (17.1). The first answer counts.
  - Only the café sets an event perk. Commotion never does.
- Odd cases:
  - No answer in 48 hours: it lapses and leaves the list.

### 14.10 Counter phone

`CounterCode` · new

- When: You tapped Counter phone in Manage café (14.1), or Set up the counter phone in your first week (14.2). You are on your own phone.
- On it:
  - The code: 8 letters and numbers, and how long it still works
  - Three steps for the other phone
  - The counter phone you have now, with Turn off
  - Make a new code
- Taps:
  - Make a new code: A new code, and the old one stops working
  - Turn off: Asks first, on this screen: "Turn off this counter phone?"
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
  - Close: Asks if you typed something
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
  - A building or colour: Changes the picture at once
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
- When: You tapped Make this a café's counter phone in Settings (7.3), on the phone that will stay at the counter.
- On it:
  - Where the code comes from
  - One field for the code: 8 letters and numbers
  - That you are signed out here, when you were signed in
  - Set up this phone, off until the code is complete
- Taps:
  - Set up this phone: 15.6 Tap your name
  - Back: 7.3 Settings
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

`CounterSetupStates` · new

- When: You tapped Set up this phone on 15.1 and the code did not work.
- On it:
  - Wrong code: what you typed stays, so you can fix one letter
  - Too many wrong tries: the field is empty, because that code is dead
  - Out of date: the field is empty, because the 10 minutes are over
- Taps:
  - Set up this phone: Tries again, 15.6 Tap your name if the code is right
  - Back: 7.3 Settings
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
  - Sign in as owner: Try another account
  - Back: 15.6 Tap your name
- Rules:
  - It does not say who the owner is.

## 16 Staff scan

Scan, set the drinks, confirm. Two taps, under five seconds.

Who uses it: Baristas on shift.

- One scan covers up to 20 drinks. The café can set a lower number.
- Each code works once. Scanning it again adds nothing.
- The last punch can be undone for 10 minutes.
- Staff cannot earn punches where they work.
- Boards 16.12 to 16.14 are switched off since 24 Dec 2026. They keep their numbers. Someone new scans the café's printed code, signs in, and the barista scans them as usual.
- The barista scans punch cards only. An event ticket is scanned by the host: 16.7 has what to say.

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
  - Allow camera: The phone's own question
- Odd cases:
  - Blocked for good: the button opens phone settings.

### 16.3 Set the drinks

`StaffScanResult` · changed · old number 13a

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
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
  - Two taps: the number, then Add.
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
  - Used or expired: see 16.6.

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
  - The undo time runs out while the screen is open: the button gives way to 16.11.

### 16.10 Undo: confirm

`StaffUndoConfirm` · changed · old number 15b

- What changed: Changed 29 December 2026: no XP.
- When: You tapped Undo.
- On it:
  - What comes off: punches, and the reward if the card had filled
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

What the counter sees when a community asks for an event, and when somebody from one orders a drink.

Who uses it: Owners answer requests with their own PIN. Baristas scan punch cards, as always.

- Only a café with a punch card gets requests.
- The barista does not mark who came. The host scans tickets on their own phone: 11.4.
- If the café gives a double punch, the counter phone does it by itself for everybody the host has scanned.
- Boards 17.3 and 17.4 are gone since 29 December 2026: there are no walk-ins at the counter any more.

### 17.1 Event request

`StaffEventRequest` · changed · old number 17

- What changed: Changed 29 December 2026: words only.
- When: A community asked, and an owner opened it on the counter phone.
- On it:
  - The same as 14.3, in staff mode
- Taps:
  - Accept event: 16.1 Scanner
  - Decline: 16.1 Scanner
  - Close: 16.1 Scanner
- Rules:
  - Owners only. A barista's PIN does not show it.
  - 48 hours to answer. No answer means no.
- Odd cases:
  - (Proposed) Already answered on the owner's own phone: it says who answered and when.

### 17.2 Scan: somebody at the event

`StaffEventScan` · changed · old number 16a

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You scan the punch card of somebody whose event ticket the host has scanned here today.
- On it:
  - Here for the October read, with the community's mark
  - 2 punches for each drink
  - Drinks, counted double in the line below
- Taps:
  - Add: 16.9 Added, with undo
  - Cancel: 16.1 Scanner
- Rules:
  - The double punch is given by itself. The barista does nothing more than set the drinks.
  - It shows only if the café gives a double punch at this event, only after the host has scanned the ticket, and until the event ends.
  - The barista does not mark who came to an event. The host does.
- Odd cases:
  - They came but were not scanned yet: a normal scan. Ask them to show the host their ticket first.
  - Marked by hand: a normal scan. Punches given before the host's scan stay as they are.

## 18 Permissions, offline and errors

What people see when the phone asks, when there is no internet, while things load, and when something breaks.

Who uses it: Customers. The counter phone has its own, in 16.5 and 16.7.

- Ask for a permission only at the moment it helps, and say why first.
- "Not now" always works. Nothing important is behind a permission.
- Say what still works, not only what does not.
- Show my card must work with no internet.

### 18.1 Ask for location

`AskLocation` · build · old number New

- When: The first time you open Explore.
- On it:
  - What it is for
  - What happens without it
  - Use my location and Not now
- Taps:
  - Use my location: The phone's own question, then 5.1 Map: nearest café in focus
  - Not now: 5.9 Location off
- Rules:
  - Our screen comes first, because the phone asks only once or twice.
  - While the app is open only, never in the background.
- Odd cases:
  - (Proposed) You said "only this once": it asks again next time, from 5.9.

### 18.2 Location blocked

`AskLocationBlocked` · build · old number New

- When: You tapped Turn on, but the phone no longer lets us ask.
- On it:
  - Where the setting is
  - Open settings
- Taps:
  - Open settings: The phone's settings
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
  - Turn on notifications: The phone's own question, then back
  - Not now: 7.1 Home: checked in at a café
- Rules:
  - Never on first launch.
  - Asked a second time after your first full card, then never again.
- Odd cases:
  - (Proposed) Not now: we ask once more after your first full card, then never.

### 18.4 Saved cards still show

`OfflineWallet` · changed · old number New

- What changed: Changed 29 December 2026: drawn again in the look of 10.1. A full card starts again at 0, and its reward waits on its own. The button says Show my card.
- When: No internet, and you have opened the app before.
- On it:
  - A line with the time of the last update
  - Your cards as they were
  - Show my card, which still works
- Taps:
  - Show my card: 18.5 Show my card: no internet
  - A card: 10.3 One punch card, as it was
  - Back: The screen you came from
- Rules:
  - The same line shows on Home, Communities and Hangouts.
- Odd cases:
  - Back online: the line goes and the numbers update in place.

### 18.5 Show my card: no internet

`OfflinePass` · changed · old number New

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You open Show my card with no internet on your phone.
- On it:
  - The same code, frame and timer
  - "No connection. This still works."
- Taps:
  - The barista scans it: Added on their phone, and you see it when you are back online
- Rules:
  - The code is made on your phone, so it needs no signal.
  - How far the reward is comes from the saved copy.
- Odd cases:
  - The counter phone is offline too: nothing can be added. See 16.7.

### 18.6 Nothing saved to show

`OfflineFull` · changed · old number New

- What changed: Changed 29 December 2026: Show my card, in place of the check-in code.
- When: No internet, and this screen was never loaded.
- On it:
  - What needs the internet
  - What works without it
- Taps:
  - Try again: 5.1 Map: nearest café in focus
  - Show my card: 18.5 Show my card: no internet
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
  - Any tab: Works while it loads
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
  - A filter: Works once cafés are in
- Rules:
  - Cafés light up from the front to the back as they arrive.

### 18.9 Something broke

`LoadError` · changed · old number New

- What changed: Changed 29 December 2026: Show my card, in place of the check-in code.
- When: The server did not answer, or sent something we cannot read.
- On it:
  - That it is our problem
  - That punches and rewards are safe
  - Try again
- Taps:
  - Try again: Loads the same screen
  - Show my card: 9.1 Show my card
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
  - Update on Google Play: The store page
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

Any person can invite a few others to meet, for a later day or right now. Hangouts are not communities, so they get a tab of their own.

Who uses it: Customers. The person who starts a hangout is called the starter on this sheet.

- Any verified person can start one: what, when, where and how many people.
- (Proposed) Size: 2 to 8 people, not counting the starter.
- (Proposed) One planned hangout of your own at a time. One that starts now does not count.
- (Proposed) Up to 14 days ahead.
- The place can be anywhere. Cafés near you are offered first.
- Everyone sees only the area until the starter accepts them. One exception: a hangout that is on now shows its café to the starter's friends. A place can be a home.
- People ask to join. The starter accepts or declines each one.
- Women only: only verified women see it at all.
- People see of each other: first name, photo or initials, how long on Commotion, and the communities they chose to show. Never a phone number. Tapping a person opens their page: 7.12.
- (Proposed) No punches from a hangout itself. Drinks are scanned as usual.
- Hangouts of strangers are never drawn on the Explore map. The line above the map counts them, without a name or a place: 5.1. A friend's bubble at a café shows them checked in.
- No new accent colour. Your own bubble is white with You in it.
- No swiping through people, no ratings of people, and nothing paid to meet people.
- A hangout that starts now needs a check in first, and lasts up to 2 hours. I've left ends both.

### 21.1 Hangouts tab

`Hangouts` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You open the Hangouts tab and at least one hangout is open, or you have one of your own.
- On it:
  - On now: hangouts you can still join
  - Yours: the ones you started or are going to. Your own shows how many people want to join
  - Open to join, soonest first: title, day and time, area, places left and who started it
  - Chips: Today, This week, Women only
  - Plan a hangout
- Taps:
  - A hangout of yours: 21.10 Hangout page: yours, or 21.9 Hangout page: you are going if you are going
  - A hangout on now: 21.35 Somebody else opens your hangout
  - An open hangout: 21.6 Hangout page
  - Plan a hangout: 21.3 Plan a hangout
  - A chip: Narrows the list. More than one can be on.
- Rules:
  - Only the area shows here, never the exact place. Yours show the place, because you know it.
  - A full hangout leaves the list. It stays in Yours for the people in it.
  - Hangouts of strangers are not drawn on the map. The line above the map counts them: 5.18.
  - Women-only hangouts are shown to verified women only, and the chip too.
  - Your own hangout that is on now comes first: 21.40.
  - Rows, not boxes.
- Odd cases:
  - (Proposed) You already have a planned hangout: Plan a hangout opens it instead, with a line that says one at a time.
  - No internet: the last list shows with the offline banner from 18.4.

### 21.2 Hangouts tab: nothing open

`HangoutsEmpty` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: No hangout is open and you are in none.
- On it:
  - An empty street with your bubble on it
  - What a hangout is, in two lines
  - Plan a hangout
- Taps:
  - Plan a hangout: 21.3 Plan a hangout
- Rules:
  - The chips are hidden while there is nothing to filter.

### 21.40 Hangouts tab: your own is on now

`HangoutsMineOn` · new

- What changed: New on 29 December 2026.
- When: Your own hangout is on.
- On it:
  - On now, with yours first and its café
  - You started it
- Taps:
  - Yours: 21.28 Your hangout is on
- Rules:
  - The café shows because it is yours. Other people see the area.
  - Plan a hangout is still there: a planned one is a different thing.

### 21.41 Hangouts tab: your own is on, two going

`HangoutsMineOnTwo` · new

- What changed: New on 29 December 2026.
- When: The same, once somebody is accepted.
- On it:
  - Hira is coming, in place of "You started it"
- Taps:
  - Yours: 21.28 Your hangout is on, as on 21.31 You accepted them
- Rules:
  - (Proposed) Two or more: "Hira and 1 other are coming".

### 21.3 Plan a hangout

`HangoutStart` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You tap Plan a hangout: on the Hangouts tab, on a café, or in the list behind the line.
- On it:
  - What: one line, up to 60 characters
  - Where: a café, or somewhere else
  - A day and a time, up to 14 days ahead
  - How many people, 2 to 8
  - Who can ask: everyone, or women only
  - Post hangout
- Taps:
  - Where: 21.4 Pick the place
  - Post hangout: 21.5 Hangout planned
  - Back: Where you came from. Nothing is saved.
- Rules:
  - This is for a later day. One that starts now is 21.27.
  - From a café, that café is filled in.
  - 2 to 8 people, not counting you.
  - One planned hangout at a time. One that is on now does not count.
  - Women only is offered to verified women, and only verified women see it.
  - You need to be verified. If you are not, the check opens first.
- Odd cases:
  - Post hangout stays grey until What, When and Where are filled.
  - A time in the past: the field turns red with "Pick a time that is still to come".
  - No internet: "Could not post. Try again", and everything you typed stays.

### 21.4 Pick the place

`HangoutPlace` · changed

- What changed: Changed 29 December 2026: every café can be picked, not only partner cafés.
- When: You tap Where on 21.3 or 21.16.
- On it:
  - Cafés near you, nearest at the top
  - Somewhere else: a place name and an area
  - Use this place
- Taps:
  - A café: Picks it
  - Use this place: Back to 21.3 with the place filled in
- Rules:
  - A hangout can be anywhere. Every café in the app can be picked, with or without a punch card.
  - A café gives its own area. For somewhere else, the area is required.
  - The app never shows the place to people who are not accepted. Friends neither, while it is only planned.
- Odd cases:
  - Location off: cafés show in rank order, without walk times.
  - Typing a place name clears the café you picked.

### 21.5 Hangout planned

`HangoutPosted` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: Right after you post a hangout.
- On it:
  - The café on its street, with your bubble
  - What, when and where
  - That people can ask to join now
  - Back to Hangouts
- Taps:
  - Back to Hangouts: 21.1 Hangouts tab
  - Close: Where you came from
- Rules:
  - It is in the list at once. Nobody approves it first.
  - Everybody sees the area until you accept them. Friends too, because it is not on yet.
  - Your friends do not get a push. That is only for a hangout that starts now.
  - The first request sends you a push.

### 21.27 Start a hangout now

`HangoutNow` · new

- What changed: New on 29 December 2026.
- When: You are checked in and tapped Start a hangout.
- On it:
  - The café, with your bubble at the door
  - What it is, filled in: Coffee and a chat
  - Up to 3 people, with - and +
  - Everyone, or women only
  - Who is told what
  - Start now
- Taps:
  - Coffee and a chat: Change the words
  - Start now: 21.28 Your hangout is on
- Rules:
  - It starts now and lasts up to 2 hours. Your check-in goes on as long.
  - Your friends get a push with the café. Everybody else sees only the area until you accept them.
  - Women only is offered to verified women. Then only friends who are verified women are told.
  - It does not count as your one planned hangout.
  - You need to be verified. If you are not, the check opens first.
- Odd cases:
  - You had tapped Not now at check in: starting one lets your friends see you, and the line says so.

### 21.28 Your hangout is on

`HangoutNowOn` · new

- What changed: New on 29 December 2026.
- When: Right after Start now, and whenever you tap Open your hangout.
- On it:
  - Your café, lit, with your bubble
  - Your hangout is on, and until when
  - That your friends know
  - I've left
- Taps:
  - I've left: Ends the hangout and your check-in together
  - Back to the map: 21.29 Your hangout is on, back on the map
- Rules:
  - The app tells you when someone asks. You do not have to wait here.
  - You leave while others are there: they get a push, and the chat stays open for its 24 hours.
- Odd cases:
  - Nobody asks: it ends by itself at 4:30 pm.
  - You tap I've left while someone is on the way: they get a push at once.

### 21.29 Your hangout is on, back on the map

`HangoutNowMap` · new

- What changed: New on 29 December 2026.
- When: You go back to the map while your hangout is on.
- On it:
  - Your café first and in focus, with your bubble
  - Your hangout is on, and until when, in the box
- Taps:
  - The box: 21.28 Your hangout is on
  - Swipe: The next café

### 21.30 Somebody asks to join

`HangoutNowAsk` · new

- What changed: New on 29 December 2026.
- When: Someone asks to join.
- On it:
  - Their bubble on its way to the café
  - Who it is, and since when they are on Commotion
  - Accept and Decline
- Taps:
  - Their name: 7.12 Person page
  - Accept: 21.31 You accepted them
  - Decline: They are told it did not work out this time, without a reason
- Rules:
  - There is no note with a request.
  - Requests stay open until the hangout ends.
  - (Proposed) More than one: the first one first, with "1 of 3".

### 21.31 You accepted them

`HangoutNowAccepted` · new

- What changed: New on 29 December 2026.
- When: You accepted them.
- On it:
  - Hira is coming
  - What Hira can see now
  - Open chat
  - I've left
- Taps:
  - Open chat: 21.14 Chat
  - I've left: Ends the hangout, and tells Hira
- Rules:
  - From here on they see the café, and the chat is open.

### 21.32 The push a friend gets

`HangoutNowPush` · new

- What changed: New on 29 December 2026.
- When: A friend starts a hangout.
- On it:
  - Who, what and where
- Taps:
  - The push: 21.36 A friend opens your hangout
- Rules:
  - A friend who is not verified gets the same push, with the café: 21.42.
  - Friends' hangouts can be turned off in 7.3.
  - One push per hangout.
  - (Proposed) At most 3 of these a day from one person.
  - A women-only one goes only to friends who are verified women.

### 21.36 A friend opens your hangout

`HangoutNowFriend` · new

- What changed: New on 29 December 2026.
- When: A friend opens your hangout.
- On it:
  - The café, with your bubble at the door
  - Why they see it
  - Ask to join
- Taps:
  - Ask to join: 21.37 They asked to join
  - See Ayesha's page: 7.12 Person page
- Rules:
  - A friend asks too. The starter still says yes or no.

### 21.42 A friend's hangout: not verified

`HangoutNowLocked` · new

- What changed: New on 29 December 2026.
- When: A friend who is not verified opens your hangout.
- On it:
  - The café in its light, with your friend's bubble at the door
  - You see the café because you are friends
  - What verifying is, in one line
  - Verify to join
- Taps:
  - Verify to join: The check with a picture and a short video. It is not on this sheet yet
  - See Ayesha's page: 7.12 Person page
- Rules:
  - A friend sees the café of a hangout that is on now, also before the check, because friends can see the check-in anyway.
  - Joining still needs the check.
  - A planned hangout hides its café from friends too, until the starter accepts them.

### 21.33 What other people see on the map

`HangoutNowOthers` · new

- What changed: New on 29 December 2026.
- When: You are not a friend, and a hangout near you is on now.
- On it:
  - The line above the map counts it: 1 hangout near you now
  - Nothing on the map gives the café away
- Taps:
  - The line: 21.34 The list behind the line, one on now
- Rules:
  - Only friends see your bubble at the café.
  - One that is on now comes before the ones later this week in that line.

### 21.34 The list behind the line, one on now

`HangoutsNearNow` · new

- What changed: New on 29 December 2026.
- When: You tapped the line while one is on now.
- On it:
  - The one that is on, first, marked Now
  - The ones later this week
- Taps:
  - The one that is on: 21.35 Somebody else opens your hangout
  - Another: 21.6 Hangout page
- Rules:
  - The area shows, never the café.

### 21.35 Somebody else opens your hangout

`HangoutNowPage` · new

- What changed: New on 29 December 2026.
- When: Somebody who is not a friend opens your hangout.
- On it:
  - An empty street with your bubble, and no café
  - What, until when and the area
  - Who started it, and how many places are left
  - Ask to join
- Taps:
  - Ask to join: 21.37 They asked to join
  - See Ayesha's page: 7.12 Person page
- Rules:
  - You see the café once the starter says yes. The server does not send it before that.

### 21.37 They asked to join

`HangoutNowAsked` · new

- What changed: New on 29 December 2026.
- When: They asked to join.
- On it:
  - Request sent
  - Take it back
- Taps:
  - Take it back: 21.35 Somebody else opens your hangout
- Rules:
  - They get a push either way.
  - A request lasts until the hangout ends.

### 21.38 They are in

`HangoutNowIn` · new

- What changed: New on 29 December 2026.
- When: The starter accepted them. This is what Hira sees.
- On it:
  - The café, in warm light, with Ayesha at the door
  - Route, with the walk
  - Open chat
  - I can't make it
- Taps:
  - Route: Google Maps, walking
  - Open chat: 21.39 Chat: from the other side
  - I can't make it: Gives the place back, and tells the starter

### 21.6 Hangout page

`HangoutPage` · changed

- What changed: Changed 29 December 2026: asking is one tap, without a note.
- When: You open a hangout you have not asked to join.
- On it:
  - Title, day and time, area and places left
  - Who started it: first name, photo or initials, how long on Commotion, and the communities they chose to show
  - Who is going, by first name
  - The hangout button, see 21.7
- Taps:
  - Ask to join: Request sent, in the same place: 21.7
  - Flag: 21.19 Report
  - Back: 21.1 Hangouts tab
  - A person: 7.12 Person page
- Rules:
  - The exact place is hidden until the starter accepts you. Before that everyone sees only the area and the time, friends too. The café shows to friends only once a hangout is on: 21.36.
  - People see of each other: first name, photo or initials, how long on Commotion and the communities they show. Never a phone number.
  - No ratings of people, and nothing to swipe through.
  - Rows show first names. The full name is only on the person page.
- Odd cases:
  - The starter hid someone, or someone hid the starter: neither sees the other's hangouts.
  - A person with no photo shows their initial.

### 21.7 The six states of the hangout button

`HangoutStates` · changed

- What changed: Changed 29 December 2026: asking is one tap, and Take it back is the word.
- When: At the bottom of the hangout page, 21.6 and 21.9.
- On it:
  - 1 Ask to join
  - 2 Request sent, with Take it back
  - 3 You are going, with Leave
  - 4 Full
  - 5 Hangout cancelled
  - 6 Hangout over
- Taps:
  - Ask to join: Request sent, in the same place. No note and no second step.
  - Take it back: Takes the request back at once. The button returns to Ask to join.
  - Leave: 21.18 Leave: are you sure
- Rules:
  - There is no waitlist. A full hangout opens again when someone leaves.
  - (Proposed) Not accepted: the page goes back to state 1 without a reason, and you cannot ask again for this hangout.
  - Leave is drawn in the danger colour because it gives up your place.
- Odd cases:
  - The starter changes the day, time or place: people going are asked to confirm, see 21.16.
  - The hangout fills while your request waits: the request stays, and the starter sees 21.12.

### 21.9 Hangout page: you are going

`HangoutGoing` · changed

- What changed: Changed 29 December 2026: words only.
- When: The starter accepted you.
- On it:
  - The exact place, now shown
  - Open chat
  - Route, only when the place is a café in the app
  - Who else is going
  - You are going, with Leave
- Taps:
  - Open chat: 21.14 Chat
  - Route: Google Maps, walking directions to the café. The app's own map draws no route.
  - Leave: 21.18 Leave: are you sure
  - A person: 7.12 Person page
- Rules:
  - The place shows only to the starter and the people accepted.
  - Somewhere that is not a café in the app shows its name and area, with no Route button.
  - Rows show first names. The full name is only on the person page.
- Odd cases:
  - The starter removes you: the page goes back to 21.6 and the place is hidden again.
  - (Proposed) The place or time changed and you have not confirmed: a banner asks "Still coming?" with Yes and Leave.

### 21.10 Hangout page: yours

`HangoutMine` · new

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

`HangoutRequests` · changed

- What changed: Changed 29 December 2026: a request has no note.
- When: You tap the waiting card or Answer requests on your hangout.
- On it:
  - How many are going
  - Accept and Decline
- Taps:
  - Accept: The person is going. They get a push with the place, and join the chat.
  - Decline: The row goes. They get a plain, kind push with no reason.
  - A person: 7.15 Person page: from Requests
- Rules:
  - Requests are in the order they came in.
  - You never see a phone number or a rating. The full name is on the person page.
  - (Proposed) There is no deadline to answer. Requests to a planned hangout lapse when it starts. For one that starts now they last until it ends.
- Odd cases:
  - The person withdrew: their row goes without a push to you.
  - You hid this person: their request never reaches you.

### 21.12 Requests: full

`HangoutRequestsFull` · new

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

`HangoutRequestsNone` · new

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

`HangoutChat` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: You tap Open chat. The chat opens when the first person is accepted. This is Ayesha's side.
- On it:
  - The exact place and time, fixed at the top
  - Messages from the starter and the people accepted
  - A line when someone joins or leaves
  - A photo button, a text field and Send
- Taps:
  - Send: Posts the message
  - The photo button: Your gallery or the camera
  - More: 21.43 The chat's menu
  - Hold a message: Reply, react, or Report: 21.19 Report a hangout, a person or a message
  - A name: 7.12 Person page
- Rules:
  - Text, photos, answers to a message, and reactions. No voice notes and no calls.
  - It closes 24 hours after the hangout starts.
  - The starter can remove someone, and anyone can leave.
  - Friends can chat too: 7.47. There is no chat in a community or an event.
  - Words are filtered automatically. A reported photo is hidden until the team has looked.
  - Your own messages sit on the right. No accent colour is used.
- Odd cases:
  - New messages send one push per hangout, grouped, not one per message.
  - No internet: a message waits with "Not sent. Tap to try again".
  - Someone you hid is in the chat: their messages are folded behind "Hidden message".

### 21.39 Chat: from the other side

`HangoutChatGuest` · new

- What changed: New on 29 December 2026.
- When: The same chat from the side of someone who was accepted.
- On it:
  - Route beside the place
  - Their own messages on the right
- Taps:
  - Route: Google Maps, walking
  - More: 21.43 The chat's menu

### 21.43 The chat's menu

`HangoutChatMenu` · new

- What changed: New on 29 December 2026.
- When: You tapped More in the chat.
- On it:
  - Mute this chat
  - Report
  - Leave
- Taps:
  - Leave: 21.18 Leave: are you sure
  - Report: 21.19 Report a hangout, a person or a message
  - Mute this chat: No more pushes from it
- Rules:
  - The starter also gets Remove someone.

### 21.15 Chat: closed

`HangoutChatClosed` · new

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

`HangoutChange` · new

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

`HangoutCancel` · new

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

`HangoutLeave` · changed

- What changed: Changed 29 December 2026: words only.
- When: You tap Leave on a hangout you are going to, or in its chat.
- On it:
  - What leaving does
  - Leave, in the danger colour
  - Stay
- Taps:
  - Leave: 21.1 Hangouts tab
  - Stay: Closes the sheet
- Rules:
  - Anyone can leave, before the hangout and while it is on. Leave is on the page and in the chat's menu.
  - The starter gets a push. The others see "Ayesha left" in the chat.
  - You can ask to join again, and the starter answers again. The starter cannot leave: they end the hangout or cancel it.

### 21.19 Report a hangout, a person or a message

`HangoutReport` · new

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

`HangoutReportSent` · new

- When: Right after you send a report.
- On it:
  - Thanks, and when the team answers
  - Hide everything from this person
- Taps:
  - Back to Hangouts: 21.1 Hangouts tab
  - Hide everything from Bilal: Hides his hangouts, requests, messages, reviews and name, for you only. As on 8.13.
- Rules:
  - Hiding is for yourself only and can be undone in Settings.
  - If you are in a hangout with someone you hide, you are asked whether to leave it.

### 21.21 Hangouts tab at 360 px wide

`HangoutsNarrow` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: The phone is 360 px wide or narrower.
- On it:
  - The gutter drops to 16 px
  - Nothing else changes
- Rules:
  - Titles wrap to two lines before anything is cut.

### 21.22 Hangouts tab at 360 px with the largest text

`HangoutsLargeText` · changed

- What changed: Changed 29 December 2026: drawn again in the look of the Explore map.
- When: The phone is 360 px wide and its text size is at its largest.
- On it:
  - Text at 200%
  - "Women only" and the status of your own hangouts go under the title
  - Tab labels stay at 12 px, as on 5.11
- Rules:
  - Lines wrap, nothing is cut off. The screen scrolls further.
  - The top bar title grows to 150% and no more, so the ticket and the bell keep their 48 px.

### 21.44 Start a hangout now at 360 px wide

`HangoutNowNarrow` · new

- What changed: New on 29 December 2026.
- When: The phone is 360 px wide or narrower.
- On it:
  - The gutter drops to 16 px
  - Nothing else changes

### 21.45 Start a hangout now at 360 px with the largest text

`HangoutNowLargeText` · new

- What changed: New on 29 December 2026.
- When: The phone is 360 px wide and its text size is at its largest.
- On it:
  - The sheet starts with the café's name and covers more of the map
- Rules:
  - Start now is always in view.

### 21.23 Hangout page at 360 px wide

`HangoutPageNarrow` · new

- When: The phone is 360 px wide or narrower.
- On it:
  - The gutter drops to 16 px
- Rules:
  - The button stays at the bottom, 56 px high.

### 21.24 Hangout page at 360 px with the largest text

`HangoutPageLargeText` · new

- When: The phone is 360 px wide and its text size is at its largest.
- On it:
  - Text at 200%
  - The page scrolls. The button is the last thing on it.
- Rules:
  - The line about the hidden place is never cut.

### 21.25 Chat at 360 px wide

`HangoutChatNarrow` · new

- When: The phone is 360 px wide or narrower.
- On it:
  - Messages take up to 82% of the width
- Rules:
  - The place stays fixed at the top.

### 21.26 Chat at 360 px with the largest text

`HangoutChatLargeText` · new

- When: The phone is 360 px wide and its text size is at its largest.
- On it:
  - Text at 200%
  - Route drops under the place name
- Rules:
  - (Proposed) The place bar scrolls away with the messages at this size, so the text field keeps its room.

### 21.8 Ask to join

`HangoutAsk` · off

- What changed: Switched off on 29 December 2026: asking to join is one tap, without a note. The board keeps its number.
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
