# Boards

Every board on the approved design sheet, by number, with its note. Written by `design/source/boards.mjs` from `design/source/sheetdata.json`: do not edit by hand.

- **build**: approved and safe to build. **wait**: later work, not part of this build; do not build it. **guide**: rules, not a screen.
- Layout, copy and colours are in `design/canvas/<File>.dc.html`; a picture is in `design/images/<File>.webp`.
- "(Proposed)" lines are built as written and may change. Where a board says Caffe, the app says Commotion (D1).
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

## 2 Colour, type and copy

The few values every screen is built from. If a colour, size or word is not on this page, it does not belong in the app.

Who uses it: Anyone who designs or builds a screen.

- Pink is punch cards and rewards, cyan is XP and challenges, white is cafés and ratings. No other accent colours.
- One burgundy button on a screen at most.
- Never show meaning by colour alone. There is always a word, a number or a shape too.

### 2.1 Colour

`TokenColour` · guide

### 2.2 Type

`TokenType` · guide

### 2.3 Space, corners and edges

`TokenShape` · guide

### 2.4 Words and formats

`TokenCopy` · guide

## 3 Shared parts

Pieces that appear on many screens. Change one here and it changes everywhere.

Who uses it: Builders. Each part is one component in the app.

- Build each part once and reuse it.
- Every part has a normal, pressed, focused and off state where it can be tapped.
- Tap areas are at least 48 px, and 56 px on the counter phone.

### 3.1 Buttons, chips, fields, rows and cards

`Components` · build

### 3.2 Tab bar

`TabBar` · build

- When: At the bottom of the five main screens and the map. The active tab is white, the rest grey. It is hidden on pages you open from a tab that need one clear action, and everywhere in staff mode.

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

`SheetMap` · build

- When: The map as it looks when the café sheet is up: the café stays clear of the sheet.

## 4 Café icons

How a café looks on the map: eight buildings, six colours, and what is added to the building when something is going on.

Who uses it: The Caffe team picks a building and colour when a café is added. The owner can change both later, see 14.8 Icon and colour.

- The building carries the café's own colour. The cup sign, the name label and the ring carry the meaning: pink where you hold a card, cyan where the café counts toward your challenge, white for the rest.
- A café always has a colour, from the day it is added.
- What is going on is drawn into the scene, never stuck on as a badge.
- Two additions at most on one café.

### 4.1 Eight buildings in six colours

`CafeColours` · build

- When: All 48 looks. Two cafés next to each other should not share both building and colour, so the team picks a free pair when adding a café.
- Question: Can two cafés on one street have the same building and colour? I assumed the team avoids it, but an owner can still pick any pair.
- **The owner's answer (D71), which wins over the drawing:** Yes, two cafés on one street may share a building and colour. The team avoids it when adding a café; an owner can pick any pair.

### 4.2 Your card, other cafés, challenge, focus, closed

`CafeStatus` · build

- When: Status changes only the cup sign, label and ring. The building keeps its colour. Closed dims the whole café and turns its lights off.

### 4.3 Every addition, on the eight buildings

`IconMods` · build

- When: When more than two are true, the first two on this list win: reward ready, event tonight, closing soon, busy now, top rated, popular, new.
- Question: Popular and busy need a number before they can be built. My start: popular is the top 3 by check-ins this month in the neighbourhood, busy is 10 check-ins in the last hour. OK?
- **The owner's answer (D71), which wins over the drawing:** Busy is 10 or more check-ins in the last hour. Popular is the top 3 in the neighbourhood by check-ins this month. Top rated is the top 3 in the neighbourhood by score, with 5 or more reviews. New is the first 30 days after the café joins. Popular and top rated show only in neighbourhoods with 10 or more partner cafés. At most two additions on one café, the first two in the order above.

### 4.4 On the map, near the front

`IconModsScene` · build

- When: The additions at real size next to each other. None of them may be louder than the café in focus.

### 4.5 On the map, further up

`IconModsSceneUp` · build

- When: The same for cafés further away, at 50% strength. They still read at a glance.

## 5 Explore map

The first thing most people see. It answers one question: which café is near me, and is it worth going now?

Who uses it: Customers.

- The map scrolls up only. No sideways pan, pinch, zoom or turning.
- One café per row, nearest at the front. Every café icon is 96 px, whatever its distance.
- Only the café at the front is in focus: ring, filled label and the card.
- An event tonight shows its community's mark at full strength, with no filter on. Events later this week show only with Events on, at half strength.
- Streets and buildings stay darker and lower than any café.

### 5.1 Map: nearest café in focus

`LitBlock` · build · old number L1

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
  - Any other café: comes to the front, see 5.2 Map: another café brought to the front
  - Swipe the card up: 8.6 Full café page
  - List icon: 8.7 Ranked list
  - A filter: 5.4 My cards on, 5.5 Open now on, nothing open or 5.6 Events on: one event in focus
  - Locate button: back to the nearest café
- Rules:
  - Order is by walking time, worked out from your location.
  - One swipe moves one café. A fast flick can pass three.
- Odd cases:
  - (Proposed) Fewer than 4 cafés near you: the map still shows them, then simply ends.
  - Screen reader: each café says its name, your card, walk time and hours. Next café and Previous café are actions.
- For the builder: the street is one drawing that moves with the cafés. Keep it in layers (ground, streets, buildings, cafés, labels) so cars and people can be added between streets and buildings later. See 5.13 Map layers, and room for cars and people.

### 5.2 Map: another café brought to the front

`LitBlockSelected` · build · old number L2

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

`LitBlockSheet` · build · old number L3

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
  - Caffe never draws a route itself.
- Odd cases:
  - Google Maps is not installed: the route opens in the browser.
- For the builder: All versions of this sheet (closing soon, closed, new, you are here) are on page 8.

### 5.4 My cards on

`LitBlockMyCards` · build · old number L4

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
  - (Proposed) No cards yet: the card at the bottom says so and links to 10.2 No cards yet.

### 5.5 Open now on, nothing open

`LitBlockNothingOpen` · build · old number L5

- When: Open now is on and every café nearby has closed.
- On it:
  - The streets with no cafés lit
  - What opens first, and when
  - A button to show closed cafés
- Taps:
  - Show closed cafés too: turns Open now off, see 5.1 Map: nearest café in focus
- Rules:
  - Nearby means a 20 min walk.
- Odd cases:
  - In Ramadan many cafés open after sunset. Hours come from the café, so this screen follows them.

### 5.6 Events on: one event in focus

`LitBlockEvents` · build · old number L6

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
  - Event is full: the button says Join waitlist. All seven button states are in 12.7 The seven states of the event button.

### 5.7 Events on: one café hosts several

`LitBlockEventsThree` · build · old number New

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

`LitBlockEventsNone` · build · old number New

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

`LitBlockLocationOff` · build · old number L7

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
  - The phone blocks location for Caffe: Turn on opens 18.2 Location blocked.
- For the builder: Home neighbourhood is set in Profile. Without one, the order is Lahore's rank.

### 5.10 At 360 px wide

`LitBlockNarrow` · build · old number L8

- When: The phone is 360 px wide or narrower.
- On it:
  - The same map with three columns of cafés in place of four
  - A 16 px edge in place of 20 px
- Taps:
  - Everything: works as in 5.1 Map: nearest café in focus
- Rules:
  - Café icons stay 96 px. Only the number of columns changes.

### 5.11 At 360 px with the largest text

`LitBlockLargeText` · build · old number L9

- When: The phone's text size is at its largest.
- On it:
  - Labels and card text grow with the setting
  - Lines wrap, nothing is cut off
- Taps:
  - Everything: works as in 5.1 Map: nearest café in focus
- Rules:
  - Text up to 200% must fit at 360 px. Shorten the map, never the text.
- Odd cases:
  - (Proposed) Two labels would touch: the one further away hides first.

### 5.12 Map rules: order, focus, labels

`MapRules` · guide

### 5.13 Map layers, and room for cars and people

`MapLanes` · guide

## 6 Sign in

Two ways in: from the counter with a first punch already waiting, or from a community's invite link.

Who uses it: New customers, and anyone on a new phone.

- A +92 mobile number and a 6-digit code. No passwords and no email.
- Codes go by WhatsApp first, then SMS.
- Nothing is asked for that is not needed. Location and notifications are asked for later, when they help (page 18).

### 6.1 Landing from the café's link

`SignInLanding` · build · old number 1a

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

`SignInPhone` · build · old number 1b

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

`SignInPhoneTooSoon` · build · old number 1b

- When: You asked for a code, went back and asked again at once.
- On it:
  - Send code is off
  - A countdown to the next code
- Taps:
  - Back: 6.1 Landing from the café's link
- Rules:
  - The wait protects people from being spammed with codes.

### 6.4 Enter the code

`SignInCode` · build · old number 1c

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

`SignInCodeReady` · build · old number 1c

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

`SignInCodeTooSoon` · build · old number 1c

- When: You asked for several codes in a short time.
- On it:
  - A line that says when you can ask again
- Taps:
  - Change number: 6.2 Phone number

### 6.7 Your card is ready

`SignInWelcome` · build · old number 1d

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

### 6.8 Invite link

`SignInInvite` · build · old number C9a

- When: An organiser shared a link or a QR code and you opened it.
- On it:
  - The community's mark and name
  - One phone number field
  - Send code
- Taps:
  - Send code: SignInCode, then CommunityPageWelcome
- Rules:
  - The link still opens this community after a trip to the app store.
  - You are a member as soon as the code is right.
- Odd cases:
  - (Proposed) Already signed in: the link goes straight to the community page.
  - (Proposed) The link was cancelled: it opens the community page with Join.

### 6.9 Phone number: from the map

`SignInPlain` · build · old number New

- When: You opened the app on your own and tapped something that needs an account, such as Check in or Join.
- On it:
  - Why you are asked: the title names what you tapped
  - One field with +92 already there
  - Terms and privacy policy, because there was no landing screen
- Taps:
  - Send code: 6.4 Enter the code
  - Lost this number?: 7.10 Help
  - Back: LitBlock, where you were
- Rules:
  - No café or community is named, because none sent you.
  - After signing in you go on with what you tapped.
- Odd cases:
  - (Proposed) From Join the title is "Sign in to join". From Going it is "Sign in to say you are going".
  - A barista added this number before: your card is there after the code.

### 6.10 Your name

`SignInName` · build · old number New

- When: The code was right and this number has no name yet.
- On it:
  - One field
  - Who sees your name
  - Where to change it
- Taps:
  - Continue: SignInWelcome, CommunityPageWelcome or what you were doing
- Rules:
  - Asked once. People who come back never see it.
  - No photo, email or birthday is asked for.
- Odd cases:
  - (Proposed) Up to 40 characters, in any alphabet.
  - (Proposed) Closed the app here: it asks again next time, before anything else.
  - Empty: Continue is off.
- For the builder: A barista adds people by number only, so the first scan may show a number with no name. 16.3 Set the drinks then shows "New customer" in its place.

## 7 Home, profile and notifications

Home is what matters today: the café you are in, a reward that is ready, your next event. Profile holds settings. Notifications keep what was sent.

Who uses it: Every signed-in customer. Café owners see one more section in Profile.

- Home shows only what is true now. A section with nothing in it is left out, not shown empty.
- Pushes are useful or not sent. No adverts.

### 7.1 Home

`Home` · build · old number 2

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
  - 11.3 Challenges: 11.3 Challenges
  - Leaderboard: 11.1 Leaderboard: people
  - Bell: 7.8 Notifications
  - Your initials: 7.3 Profile and settings
- Rules:
  - Check in shows only within 150 m of a partner café. Otherwise the top card is the nearest café with Route.
- Odd cases:
  - (Proposed) Two cafés within 150 m: the one where you hold a card, then the nearest.
  - (Proposed) Evening starts at 5 pm, afternoon at 12.

### 7.2 Home: first day

`HomeFirstDay` · build · old number 2b

- When: You have one card and no season rank yet.
- On it:
  - The café that added you
  - How far the first reward is
  - One easy challenge to start
  - What gets you on the leaderboard
- Taps:
  - Check in at Grove: 9.1 Your code
  - Grove Coffee: 10.3 One punch card
  - Start: 11.4 One challenge
  - Leaderboard line: 11.1 Leaderboard: people
- Rules:
  - Changes to 7.1 Home after your second visit.
- Odd cases:
  - (Proposed) Joined from a community with no card: the top card is the community's next event.

### 7.3 Profile and settings

`Profile` · build · old number 11

- When: You tapped your initials on Home.
- On it:
  - Name, photo, number, home neighbourhood
  - Hide me from the leaderboard
  - Which notifications you get
  - Help
  - Export, terms, delete, sign out
- Taps:
  - Back: 7.1 Home
  - Help: 7.10 Help
  - Export my data: sends a file to your phone
  - Delete my data and account: 7.5 Delete account: what goes
  - Sign out: 7.11 Sign out: are you sure
- Rules:
  - (Proposed) Your number cannot be changed here. The Caffe team does it, because it moves your cards.
  - Hidden people keep earning XP and show as "A Caffe member".
- Odd cases:
  - (Proposed) Notifications off for the whole phone: the switches are grey and a line opens phone settings.
- Question: Cards nearby sends an alert when you are near a café where you hold a card. That needs your location in the background, and the rest of the app only uses it while open. Keep it or drop it? I would drop it.
- **The owner's answer (D71), which wins over the drawing:** Drop Cards nearby: leave that row out.

### 7.4 Profile: café owner

`ProfileOwner` · build · old number 11b

- When: Your number is the owner of a café.
- On it:
  - Everything in 7.3 Profile and settings
  - Your café: Manage Grove Coffee
  - Set up this phone as the counter
- Taps:
  - Manage Grove Coffee: 14.1 Manage café
  - Set up this phone as the counter: 15.1 Set up this phone
- Rules:
  - No PIN on your own phone: you are signed in with your own number.
- Odd cases:
  - (Proposed) You own two cafés: one row for each.

### 7.5 Delete account: what goes

`DeleteAccount` · build · old number New

- When: You tapped Delete my data and account.
- On it:
  - A plain list of what you lose, with your real numbers
  - A tick that you understand
  - Delete, off until the tick is on
  - Keep my account
- Taps:
  - Delete my account: 7.6 Delete account: confirm with a code
  - Keep my account: 7.3 Profile and settings
- Rules:
  - Delete is outlined red, never filled, so it is never the loudest thing.
- Odd cases:
  - (Proposed) You are the only owner of a café or the only organiser of a community: Delete is off, with a line to message the Caffe team first.
  - (Proposed) You are going to an event: your place goes to the waitlist.
- Question: Do your reviews go too, or stay as "A Caffe member"? I drew them as deleted. If they stay, café scores do not jump.
- **The owner's answer (D71), which wins over the drawing:** Deleting the account deletes the reviews too.

### 7.6 Delete account: confirm with a code

`DeleteAccountCode` · build · old number New

- When: You ticked the box and tapped Delete.
- On it:
  - A 6-digit code sent to your number
  - Delete and Keep
- Taps:
  - Delete my account: 7.7 Delete account: done
  - Keep my account: 7.3 Profile and settings
- Rules:
  - The code proves it is you, in case someone else has your phone open.
- Odd cases:
  - Wrong code: same as 6.4 Enter the code.
  - No internet: nothing is deleted, and it says so.

### 7.7 Delete account: done

`DeleteAccountDone` · build · old number New

- When: The code was right.
- On it:
  - What happened, in one line
  - That you can come back, from zero
- Taps:
  - Close: 6.1 Landing from the café's link
- Rules:
  - Signed out at once on every phone.

### 7.8 Notifications

`Notifications` · build · old number 10

- When: You tapped the bell.
- On it:
  - Today, then This week
  - Each with its icon, what happened and when
  - A white dot on the ones you have not read
- Taps:
  - Any row: the screen it is about
  - Mark all as read: clears the dots
- Rules:
  - (Proposed) Kept for 30 days.
  - The icon takes the colour of its subject: pink for cards, cyan for XP, white for the rest.
- Odd cases:
  - (Proposed) Nothing yet: "Nothing new. Punches, rewards and events show up here."
- Question: Is keeping notifications for 30 days right? It is my default.
- **The owner's answer (D71), which wins over the drawing:** Yes, 30 days.

### 7.9 Every push Caffe sends

`PushList` · guide

### 7.10 Help

`HelpPage` · build · old number New

- When: You tapped Help in Profile, or Lost this number? while signing in.
- On it:
  - Four common questions, one open at a time
  - A way to message the Caffe team
- Taps:
  - A question: opens, and closes the one before
  - Message the Caffe team: WhatsApp
  - Back: Profile, or the sign-in screen
- Rules:
  - Works signed out too.
  - The team never asks for a sign-in code.
- Odd cases:
  - (Proposed) WhatsApp is not on the phone: it opens a text message instead.
- Question: Two things here need your yes. Signing in on a new phone makes the old phone's code stop. And the team answers help on WhatsApp: who answers, and at what hours?
- **The owner's answer (D71), which wins over the drawing:** Signing in on a new phone stops the old phone's code. The owner answers help on WhatsApp, 12 to 8 pm every day: add that line and "We reply within a day". There is no number yet, so in dev and staging the button shows a simulated result, and production must not ship without a number.

### 7.11 Sign out: are you sure

`SignOut` · build · old number New

- When: You tapped Sign out.
- On it:
  - That your cards are kept, and under which number
  - Sign out and Stay
- Taps:
  - Sign out: 5.1 Map: nearest café in focus
  - Stay signed in: 7.3 Profile and settings
- Rules:
  - Nothing is deleted. The code on this phone stops working.
- Odd cases:
  - Punches a barista adds while you are signed out still land on your card.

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

`ExploreList` · build · old number 5a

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
  - Only the Caffe team removes a review.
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
- Odd cases:
  - (Proposed) After 12.11 Report a community or event it says "We have hidden Margin Notes from you", and the second button is gone.
  - (Proposed) Changed your mind: message the team from 7.10 Help.
- Question: I let people hide one person's reviews and name for good, only for themselves. OK?
- **The owner's answer (D71), which wins over the drawing:** Yes. A customer can hide one person's reviews and name, for themselves only.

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

### 10.1 All punch cards

`Wallet` · build · old number 8a

- When: You opened the Wallet tab.
- On it:
  - One card per café, rewards first
  - Cups filled and cups left
  - A line to the leaderboard, so nobody looks for XP here
- Taps:
  - A card: 10.3 One punch card
  - A full card: 10.4 Reward ready
  - Leaderboard: 11.1 Leaderboard: people
- Rules:
  - (Proposed) Order: reward ready, closest to a reward, most recent.
- Odd cases:
  - A reward ends within 7 days: the card gets an amber line with the date.

### 10.2 No cards yet

`WalletEmpty` · build · old number New

- When: You joined from a community and have not had a drink at a partner café.
- On it:
  - What a card is, with six empty cups
  - Three steps to the first punch
  - Find a café
- Taps:
  - Find a café: 5.1 Map: nearest café in focus
- Rules:
  - No fake card and no sample café.
- Odd cases:
  - Goes away for good after the first punch.

### 10.3 One punch card

`CardDetail` · build · old number 8b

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
- Odd cases:
  - (Proposed) The café changed its card: your current card finishes on the old rules.
- Question: A café changes from 6 to 8 punches while you are on 4. I assumed your open card keeps the old rule. Right?
- **The owner's answer (D71), which wins over the drawing:** Yes. A card already started keeps its old number of slots (a server rule for M5; the screen shows the card as drawn).

### 10.4 Reward ready

`RewardReady` · build · old number 8c

- When: A card is full.
- On it:
  - The full card with a pink edge
  - What you get, and what counts as a standard drink
  - 10.5 Redeem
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

`Club` · build · old number 9a

- When: You opened the Leaderboard tab.
- On it:
  - The top three
  - A gap line, then the people around you
  - Your own row with a cyan edge
  - Days left
- Taps:
  - Past seasons: 11.5 Past seasons
  - Communities or Challenges: the switch changes the list
  - Bell: 7.8 Notifications
- Rules:
  - You always see yourself, wherever you are.
- Odd cases:
  - (Proposed) No XP yet: your row says "Check in once to join".
  - You are hidden: others see "A Caffe member", you still see yourself.

### 11.2 Leaderboard: communities

`LeaderboardCommunities` · build · old number 9e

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

`Challenges` · build · old number 9b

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

`PastSeasons` · build · old number 9d

- When: You tapped Past seasons.
- On it:
  - Your best rank and how many seasons
  - One row per season
- Taps:
  - A month: 11.6 The season is over
  - Leaderboard: 11.1 Leaderboard: people
  - 11.3 Challenges: 11.3 Challenges
- Rules:
  - A season is one calendar month. XP starts again at 0.
- Odd cases:
  - Your first season: one line that says this one moves here when it ends.

### 11.6 The season is over

`SeasonResult` · build · old number New

- When: The first time you open Caffe after a month ends, or you tap a month in 11.5 Past seasons.
- On it:
  - Your place and XP, in cyan
  - Better or worse than last month
  - What you did: cafés, challenges, events
  - The top three
- Taps:
  - See the November season: 11.1 Leaderboard: people
  - Close: where you were going
- Rules:
  - Shown once by itself. After that it lives in 11.5 Past seasons.
  - No prize: XP is standing only.
  - The number counts up in 400 ms. No confetti.
- Odd cases:
  - (Proposed) No XP last month: it does not show.
  - (Proposed) A lower place than last month: "12 places down on September", in white, never red.
  - You are hidden from the leaderboard: you still see your own result.
- Question: Should it open by itself once, or only wait in Past seasons with a push? I made it open once.
- **The owner's answer (D71), which wins over the drawing:** It opens by itself once after a season ends, then lives in Past seasons.

## 12 Communities and events

Book circles, run crews, game nights. People come to Caffe for these, so they get a tab of their own.

Who uses it: Customers. What organisers see is on page 13.

- Following means event alerts. Joining means you count as a member.
- Member lists are hidden. Each person can choose to show their name.
- Events are only at partner cafés, for 4 to 60 people.
- Being there counts only when a barista scans you.
- No chat in the app. A community can link its WhatsApp group.

### 12.1 Communities tab

`Communities` · build · old number C2a

- When: You opened the tab and you belong to at least one.
- On it:
  - This week's events
  - Your communities and their next event
  - Others to discover
- Taps:
  - An event: 12.6 Event page
  - Your community: 12.4 Community page: joined
  - Another: 12.3 Community page
- Rules:
  - (Proposed) Yours first, then by next event.

### 12.2 Communities tab: nothing joined

`CommunitiesNew` · build · old number C2b

- When: You have not joined or followed any.
- On it:
  - A line on what joining does
  - Every community, to discover
- Taps:
  - A community: 12.3 Community page
  - A filter chip: only that kind
- Rules:
  - Parts with nothing in them are left out, not shown empty.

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
- Odd cases:
  - (Proposed) A follower sees Unfollow in place of Leave, with no check.
  - (Proposed) No organiser settings here. Those are on page 13.
- Question: Names are off until a person turns them on. "Who is going" will look empty at first. Keep it off, or ask each person when they tap Going?
- **The owner's answer (D71), which wins over the drawing:** Names stay hidden until turned on. The app asks once, the first time a person taps Going: show my name, or keep it hidden (the default).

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
  - (Proposed) You are its organiser: Leave is off, with a line to message the Caffe team.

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

## 13 Organiser

What a community's organiser does: keep the page right, propose events, tell people things, and look after who comes.

Who uses it: One to three organisers per community, approved by the Caffe team. They use their own phone and number.

- Organisers never mark who came. Only a barista's scan does.
- They never see phone numbers or a member list.
- Every event needs the host café's yes.
- There is no separate organiser app: the same community page with more buttons.

### 13.1 Community page: organiser view

`CommunityPageOrganiser` · build · old number C10b

- When: You open a community you organise.
- On it:
  - The public page, plus an Organiser chip
  - Propose an event, Edit page, Announce, Manage your events
- Taps:
  - Propose an event: 13.5 Propose an event
  - Edit page: 13.2 Edit the page
  - Announce: 13.3 Write an announcement
  - Manage your events: 13.6 Your events
- Rules:
  - You see the same page as everyone, so you know what they see.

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
  - The name is fixed. Changing it goes through the Caffe team.
  - (Proposed) Changes show at once.
- Odd cases:
  - (Proposed) The link is not a WhatsApp group link: the field says so.
  - (Proposed) Two organisers edit at once: the second sees "Omar changed this page" and what is new.
- Question: I assumed About can be 400 characters and a page can have 6 photos. OK?
- **The owner's answer (D71), which wins over the drawing:** Yes: About is up to 400 characters, and a page has up to 6 photos.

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
- Odd cases:
  - (Proposed) Already posted today: the button is off and says when you can post again.
- Question: How many announcements a day? I assumed one, so nobody turns alerts off.
- **The owner's answer (D71), which wins over the drawing:** One announcement a day. Messages about a changed or cancelled event do not count.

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
- Odd cases:
  - Only places or description changed: the button says Save.
  - (Proposed) Less than 3 hours to go: time and café are locked, you can only cancel.
- Question: I locked the time and café in the last 3 hours, to match the reminder push. Is that right?
- **The owner's answer (D71), which wins over the drawing:** Yes. Time and café are locked in the last 3 hours before the start. Cancelling still works.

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

## 14 Café owner

The owner's own area, on their own phone: how the café is doing, requests to answer, reviews to reply to, and how it looks on the map.

Who uses it: Café owners, signed in with their own number. Baristas never see this.

- No PIN here. The PIN is only for the counter phone.
- In Phase 1 the Caffe team changes hours, photos, staff and the punch card.
- Owners never see a customer's phone number.

### 14.1 Manage café

`ManageCafe` · build · old number New

- When: You tapped Manage Grove Coffee in Profile.
- On it:
  - Last 7 days: visits, punches, rewards, new cards, each against the week before
  - Visits by day
  - What needs you, with a count
  - Icon and colour, punch card, staff
- Taps:
  - Events: 14.3 Event request
  - 8.10 All reviews: 14.4 Your café's reviews
  - Icon and colour: 14.8 Icon and colour
  - Message the Caffe team: WhatsApp
- Rules:
  - (Proposed) Numbers are for the last 7 full days and update every hour.
  - Punch card and Staff are for reading only.
- Odd cases:
  - (Proposed) More than one café: a switch next to the name.
- Question: Are these four numbers the ones café owners will ask for first? Show this to one real owner before building it.
- **The owner's answer (D71), which wins over the drawing:** Build the four numbers as drawn, and show them to a real café owner before the pilot.

### 14.2 Manage café: first week

`ManageCafeFirstWeek` · build · old number New

- When: The café was just added and nobody has been scanned.
- On it:
  - What will show here
  - Set up the counter phone
- Taps:
  - Set up the counter phone: 15.1 Set up this phone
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
  - Accept event: ManageCafe, and the organiser gets a push
  - Decline: asks for a reason, then ManageCafe
- Rules:
  - The same request is on the counter phone (17.1 Event request). The first answer counts.
  - Only the café sets an event perk. Caffe never does.
- Odd cases:
  - No answer in 48 hours: it lapses and leaves the list.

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
- Odd cases:
  - (Proposed) The customer changes the review after your reply: the reply stays and you get a push.
- Question: I assumed 300 characters for a reply. OK?
- **The owner's answer (D71), which wins over the drawing:** Yes, 300 characters.

### 14.6 Report a review

`ReportReview` · build · old number New

- When: You tapped Report.
- On it:
  - Five reasons, pick one
  - A note for the Caffe team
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

- When: The report went to the Caffe team.
- On it:
  - When you will hear back
- Taps:
  - Back to reviews: 14.4 Your café's reviews
- Rules:
  - (Proposed) You get a push with the decision.
- Question: It promises an answer within 2 days. Can the team keep that?
- **The owner's answer (D71), which wins over the drawing:** Promise an answer within 3 days, not 2.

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
- Odd cases:
  - (Proposed) You close without saving: the old look stays.
- For the builder: Try it: the buildings and colours on this board work in the preview.
- Question: Can an owner change it any time? I put no limit. If it changes every day, regulars may not find the café on the map.
- **The owner's answer (D71), which wins over the drawing:** Once every 30 days for an owner; the Commotion team any time. After a save, say when it can be changed next.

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

One phone stays at the counter. The owner signs it in once. Baristas tap their name and enter a PIN.

Who uses it: Baristas, and owners when they work the counter.

- A PIN opens counter jobs only, never owner actions.
- Every punch records who gave it.
- It locks at the end of a shift and after 10 minutes without use.
- Staff mode has a burgundy band, no tab bar and 56 px buttons, so it is never mistaken for the customer app.

### 15.1 Set up this phone

`CounterSetup` · build · old number 18

- When: An owner tapped Set up this phone as the counter.
- On it:
  - What will happen
  - That you will be signed out here
- Taps:
  - Continue: 15.6 Tap your name
  - Back: 7.4 Profile: café owner
- Rules:
  - (Proposed) One counter phone per café at a time.
- Odd cases:
  - (Proposed) Another phone is already the counter: it asks if you want to move it here.

### 15.2 Turn off counter mode

`CounterOff` · build · old number 20a

- When: Someone tapped Turn off counter mode.
- On it:
  - That only an owner can do this
  - Sign in as owner
- Taps:
  - Sign in as owner: 15.3 Turn off: confirm
  - Back: 15.6 Tap your name
- Rules:
  - The owner signs in with their own number and a code.

### 15.3 Turn off: confirm

`CounterOffConfirm` · build · old number 20a

- When: An owner of this café signed in.
- On it:
  - What stops working
  - Turn off and Keep
- Taps:
  - Turn off counter mode: 6.2 Phone number
  - Keep counter mode: 15.6 Tap your name
- Rules:
  - The owner is signed out again either way.

### 15.4 Turn off: not an owner

`CounterOffNotOwner` · build · old number 20a

- When: The number that signed in does not own this café.
- On it:
  - That this account cannot do it
- Taps:
  - Sign in as owner: try another number
  - Back: 15.6 Tap your name
- Rules:
  - It does not say who the owner is.

### 15.5 Turned off from elsewhere

`CounterTurnedOff` · build · old number 20b

- When: An owner or the Caffe team turned this counter off.
- On it:
  - What happened and who can set it up again
- Taps:
  - Sign in: 6.2 Phone number
- Rules:
  - Used when a counter phone is lost.
- Odd cases:
  - Mid-scan: the last confirmed punch is kept, nothing else.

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
  - The Caffe team adds staff and sets PINs in Phase 1.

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
  - Forgot it: the Caffe team sets a new one.

## 16 Staff scan

Scan, set the drinks, confirm. Two taps, under five seconds.

Who uses it: Baristas on shift.

- One scan covers up to 20 drinks. The café can set a lower number.
- Each code works once. Scanning it again adds nothing.
- The last punch can be undone for 10 minutes.
- Staff cannot earn punches or XP where they work.

### 16.1 Scanner

`StaffScanner` · build · old number 12

- When: A shift is on.
- On it:
  - Who is on shift
  - The camera
  - Add a new customer
  - Undo last punch, with minutes left
  - End shift
- Taps:
  - Scan a code: 16.3 Set the drinks
  - Add a new customer: 16.12 Add a customer
  - Undo last punch: 16.9 Added, with undo
  - End shift: 15.10 Shift ended
- Rules:
  - This is the screen staff mode always returns to.
  - A shift lasts 12 hours at most, then the phone locks to the names.
- Odd cases:
  - Dark counter: the torch button is at the top of the camera.
- Question: The small icon at the top right is called Staff settings, but it has no screen and nothing needs one. Drop it?
- **The owner's answer (D71), which wins over the drawing:** Drop the Staff settings icon.

### 16.2 Scanner: camera off

`StaffScannerCameraOff` · build · old number 21a

- When: The phone does not let Caffe use the camera.
- On it:
  - Why the camera is needed
  - Allow camera
- Taps:
  - Allow camera: the phone's own question
- Odd cases:
  - Blocked for good: the button opens phone settings.

### 16.3 Set the drinks

`StaffScanResult` · build · old number 13a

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
  - More than 10 drinks: it works, and the Caffe team sees it.

### 16.4 Customer has a reward ready

`StaffScanReward` · build · old number 13b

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

`StaffRewardProblems` · build · old number 23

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

- When: Not a Caffe code, out of date, signed out, already used, undone, staff at this café, no connection.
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
  - (Proposed) For anything older, the café messages the Caffe team.

### 16.12 Add a customer

`StaffAddCustomer` · build · old number 14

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

`StaffAddResult` · build · old number 24

- When: The invite went out.
- On it:
  - Their card and its punches
  - Which number got the link, partly hidden
- Taps:
  - Scan next customer: 16.1 Scanner
- Rules:
  - The full number is never shown again.

### 16.14 Add a customer: every result

`StaffAddResults` · build · old number 24

- When: Added, added but not sent, already on Caffe, belongs to staff, not a valid number.
- On it:
  - What happened and what to say
- Rules:
  - Already on Caffe: the punch goes on their card and no link is sent.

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

Who uses it: Customers. The counter phone has its own, in 16.5 A code that cannot be used and 16.7 All seven scan problems.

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
- Odd cases:
  - (Proposed) Not now: we ask once more after your first full card, then never.
- Question: Asking a second time, after the first full card, is my choice. OK?
- **The owner's answer (D71), which wins over the drawing:** Ask a second time after the first full card, then never again.

### 18.4 Saved cards still show

`OfflineWallet` · build · old number New

- When: No internet, and you have opened the app before.
- On it:
  - A line with the time of the last update
  - Your cards as they were
  - Your check-in code
- Taps:
  - Show my check-in code: 18.5 The code still works
  - A card: CardDetail, as it was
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

`OfflineFull` · build · old number New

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

`LoadingList` · build · old number New

- When: Data takes longer than 300 ms.
- On it:
  - Grey shapes where things will be
  - The title and tab bar, already real
- Taps:
  - Any tab: works while it loads
- Rules:
  - No spinner, and no shimmer.
  - Shapes match the real layout, so nothing jumps.
- Odd cases:
  - (Proposed) After 10 seconds: 18.9 Something broke.

### 18.8 Loading: the map

`LoadingMap` · build · old number New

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

### 18.10 Update Caffe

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

`Motion` · guide

## 20 People and cars

Designs for life on the streets. Not on the map yet.

Who uses it: For the owner to choose from.

- They come last, as their own layer.
- They stay darker and smaller than any café.
- They go behind café icons and names, never in front.
- They stop when the phone asks for less motion, and when the battery is low.

### 20.1 People: three styles

`MoverPeople` · wait

- When: A Folded, B Rounded, C Mini. The same six people in each, at drawing size and at real map size.
- Question: Which people style: A, B or C? My pick is B Rounded, because it still reads at real size.
- **The owner's answer (D71), which wins over the drawing:** Style B, Rounded. Later work.

### 20.2 People: directions and steps

`MoverWalk` · wait

- When: Four directions and four steps make the walk.

### 20.3 Cars and other vehicles

`MoverVehicles` · wait

- When: Rickshaw, chingchi, two cars, motorbike and delivery bike, each in four directions.
- Question: Any vehicles to leave out?
- **The owner's answer (D71), which wins over the drawing:** Start with the rickshaw, the motorbike and the small car. Later work.
