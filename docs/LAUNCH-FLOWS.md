# Every flow at launch

Written 29 Dec 2026 in the owner's brainstorm session, for the PM. The owner approved all the launch screens that day and asked for two things: explain every flow before building starts, and build one piece at a time.

**How to read it.** This page says what a person does and what happens. How each screen looks is on the design sheet. Letters in brackets, such as (CB), are boards of the private draft; Design puts them on the official sheet with the numbers in its change list. Points marked "Default" are not the owner's own words: build them, name them in your report, and the owner can change them later. Everything else is decided.

**What it is all for.** The owner's words: "The point of Commotion was to give people an easy social environment where they could interact with eachother." We launch café first, because cafés are where people meet.

## Words that must mean one thing

| Word | Means | Never means |
|---|---|---|
| Check in | "I'm at this café." A button at any café, within 150 m. No punches. | The barista's scan |
| Show my card | The code the barista scans for punches | Check in |
| Start a hangout | Starts now, at the café where you are checked in | The form |
| Plan a hangout | The form: a day, a time, a place | Starting now |
| Ticket | The code the host scans at the door of an event | The punch card's code |
| Post an event | What an organiser does | "Propose" |
| Get my free drink | Opens the reward's code | "Show my code" |

"Partner café" is gone from the app. Say "a café with a punch card" where that is meant, otherwise "café".

## Two kinds of café

| | With a punch card | Without one |
|---|---|---|
| On the map, in lists and search | Yes | Yes, the same way |
| Rating, rank and reviews | Yes | Yes |
| Opening hours | Its own | General hours with "Not confirmed" (default 12 pm to 12 am, set in one place). No "closing soon" on these |
| Punches, rewards, double punch | Yes | No |
| Review needs | A barista's scan in the last 30 days | A check-in there in the last 30 days |
| Visits shown are | Visits where the barista gave punches | Check-ins |
| An event there | The café says yes or no within 48 hours | Live as soon as it is posted |
| Extra | The card itself | "Ask for a punch card here", and "Is this your café?" |

- Visits show as "42 visits in the last 30 days", to everyone, and only from 10.
- When a café joins, its count starts again from zero. Its reviews stay. The team keeps the old totals, as numbers without names.

---

# A. Finding a café

## 1. Opening the app
1. The app opens on Explore, not Home. Signed out too. Four tabs: Home, Explore, Communities, Hangouts.
2. The question about location comes the first time the map opens. Without location the best ranked café is at the front, and names show without walking times.
3. Sign-in is asked for only when something needs an account: check in, a punch card, a friend, joining, asking, posting. Afterwards the person is back where they were, with that action ready.
4. Sign-in stays as built: Google or Apple, 18 or over and the terms, the name, then verification with "Not now".

## 2. The map
1. Nearest café at the front, one café for each swipe, through every café in the city.
2. Filters: Open now, My cards, and Events for verified people.
3. A friend who lets friends see them stands beside the café as a small round bubble; several show as one and "+2". You are "You", once you have checked in.
4. A verified person sees the mark of a community with an event tonight over its café.
5. Top right: search, and the list. Top bar: the ticket icon with a pink dot while a free drink is ready, and the bell.
6. The number of cafés in the line under the title and "1 of N" on the card are always the same number.

## 3. The line above the map, and the list behind it (T, U, V, BE)
1. Verified: "3 hangouts near you this week." When one is on now: "1 hangout near you now." Events are not in the number, because their marks are on the map. Your own hangouts are not counted.
2. Not verified: "2 events and 3 hangouts in Gulberg this week. Verify to join."
3. Nothing on: no line at all.
4. A tap raises a list over the map, soonest first. Verified: title, day and time, area, places left, the starter's first name. Not verified: title, day and area only, with "Verify to join" once at the top. Women-only ones are not there at all, and not in the number, for anybody who is not a verified woman.
5. The list never names a café, except for a friend's hangout that is on now (flow 13).
6. Default: "near you" is the neighbourhood you are in, or your home area when location is off. One table groups the areas: "Gulberg" holds Gulberg II, Gulberg III and so on.
7. For verified people the list has hangouts only.

## 4. Search, the list, and a missing café (W to Z)
1. The search icon opens the list, ready to type. It finds cafés and areas.
2. The list is nearest first, with a switch to top rated. Cafés with and without a card look the same.
3. Nothing found: "Can't find your café? Tell us", with the name filled in and the area optional. The team sees each name with how many people asked, and adds cafés by hand.

## 5. The café (A, B, C, D)
The sheet and the page have the same two buttons:

| Where you are | With a punch card | Without one |
|---|---|---|
| Further away | Route, Plan a hangout | Route, Plan a hangout |
| Within 150 m, not checked in | Show my card, Check in | Check in, Plan a hangout |
| Checked in | Show my card, Start a hangout | Start a hangout |
| Your own hangout is on | Show my card, Open your hangout | Open your hangout |

- A tap on the café's name or on the handle opens the full page too, at every text size. Screen readers say "Open the full page".
- The rating is one line under the name: 4.6, #2 in Gulberg, 128 reviews.
- A friend who is there: "Sana is here".
- Location off: Route and Plan a hangout, with one line to turn location on.
- "Walk in" to an event that is on sits on the event's own card on the page. It is never a third button.
- Busy and popular on the map use the same visits as the page. "New" is for the first 30 days after a café gets its punch card.
- **Ask for a punch card here:** one tap, once per person and café. The button becomes "Thanks for asking. We'll tell you if Fernhouse gets one." When the café joins, everybody who asked gets a notice. The café sees only the number; the team sees totals without names.
- **Is this your café?** opens a WhatsApp message to the team. Hidden until there is a real number, as Help is.

## 6. Reviews
As built, with one change: at a café without a punch card a check-in in the last 30 days is enough, and the review says "Checked in" instead of "Verified visit". Being scanned by a host at an event does not give the right to review.

---

# B. Being there, and friends

## 7. Check in (E to I)
1. Within 150 m, the person taps "Check in". The server gets which café, never the location. (Default: at most 5 cafés a day, and check-ins are deleted after 30 days.)
2. The next screen asks, every time: "Allow friends to see you're here", or "Not now". Off until they say yes.
3. **Yes:** all their friends see them at that café on the map, the café page and Home, for 2 hours or until "I've left". Also during an event or a hangout. The app shows the café only, never what the person is doing there.
4. **Not now:** they are still checked in, nobody sees it, and they can change their mind from the same place.
5. A check-in tells nobody by notification. Checking in somewhere else ends the one before.
   If your hangout is on, the app asks first, because it ends too.
6. No internet: "No connection, so you're not checked in yet."
7. It needs an account, not verification. It gives no punches and no XP.
8. Being within 150 m is enough, also when the hours say closed: hours can be wrong, and events run late.
9. The phone checks the distance. Default: accept that a fake location can fool it, with the limit of 5 a day and a flag for the team on bursts.
10. Friends at a café and hangouts that are on now never show from a saved copy. They refresh about once a minute while the screen is open.
11. The store answers and the privacy text change with this: location is used at the tap, and friends can be shown the café.

## 8. Friends and messages
Built and staying. The new look must keep the ways in:
1. **Way in:** a "Friends" row on Your page, "Add a friend" on Home on the first day, and "People you blocked" in Settings.
2. **Adding:** one shows their code, the other scans it. The code changes every 5 minutes. No verification needed.
3. **Friends screen:** each friend, with the café they are at if they let friends see it, and Messages.
4. **Messages:** chats with friends and hangout groups. Text, photos, replies, reactions, read, mute, delete, block, report.
5. **Removing or blocking:** they stop seeing each other at once, also at cafés and in hangouts.

---

# C. Hangouts

## 9. Start a hangout, now (BA to BD, BG)
1. Only when checked in. "Start a hangout" raises a small sheet with a title and number of people already chosen: "Coffee and a chat", up to 3. "Women only" is offered only to verified women.
2. Not verified yet: the app says verification comes first and takes a while, opens it, and leaves the check-in on.
3. "Start now". It is on at once at this café, for 2 hours, and the check-in lasts as long.
4. The starter's friends get a notification with the café: "Ayesha started a hangout. Coffee and a chat, now at Fernhouse". The sheet says so before they tap.
5. Everybody else sees only the area until the starter accepts them.
6. It ends after 2 hours or with "I've left", which also ends the check-in. If nobody joins, it ends quietly.
7. One of these at a time. It does not count as the one planned hangout a person may have.
8. A women-only one tells only friends who are verified women.
9. Somebody who chose "Not now" at check in shows on friends' maps while their hangout is on, and no longer. The sheet says friends are told the café.
10. The starter leaves while others are there: they get a notice, and the chat stays open for its 24 hours.
11. Default: friends get at most 3 of these notices a day from one person.

## 10. Plan a hangout (BI)
1. From a café's page (café filled in), the list behind the line, and the Hangouts tab.
2. As built: title, place, day and time up to 14 days ahead, 2 to 8 people, who can ask. One open at a time.
3. Check this before the form opens, not at the end: verified, terms accepted, no open hangout already.
4. The café shows only to people the starter accepts. This stays true for friends too, because it is not on yet.

## 11. Asking to join, and answering
1. Verified people tap "Ask to join", with no note. The button becomes "Request sent", with "Take it back".
2. The starter gets a notice and sees the first name, picture, how long on Commotion, and can open the page. Accept or Decline.
3. Accepted: the person sees the café, Route and the chat, and can say "I can't make it".
4. Requests to a hangout that is on now can come in until it ends. For a planned one they lapse at the start, as built.

## 12. The Hangouts tab (BH)
In this order: On now (your own first, with its café, because it is yours), Yours, Open to join. Filters: Today, This week, and Women only for verified women. "Plan a hangout" stays at the bottom.

## 13. Who sees what in a hangout

| Person | Planned | On now |
|---|---|---|
| Starter, and people accepted | Everything | Everything |
| A friend of the starter, verified | Area | The café, and "Ask to join" |
| A friend of the starter, not verified (meant: a friend is not a stranger, and can see the check-in anyway) | Title, day, area | The café, and "Verify to join" |
| Any other verified person | Area, time, starter's first name | The same |
| Not verified | Title, day, area | Title, "now", area |
| Women-only, for anybody who is not a verified woman | Nothing | Nothing |
| Blocked or hidden, either way | Nothing | Nothing |

---

# D. Communities and events

## 14. The Communities tab and page (AA, AB)
1. On top, tonight's event at its café. Nothing tonight: the next one. Not verified: the area and "Verify to see where".
2. Then later this week, your communities, "Most visited this month", others to discover.
3. Following, joining, invite links, asking for a community, announcements and reports stay as built.
4. **Most visited this month:** the top three, with "See all", once three communities have had guests that month (default). It counts people who came to events, scanned or marked by hand. Hosts never count. Somebody who comes to three events counts three times. It shows nowhere else in the app. No season, no XP.
5. Somebody who organises one community still lands on its page when they open the tab.

## 15. Posting an event (AC to AG)
1. An approved organiser or co-host taps "Post an event": title, any café, day and time, places 4 to 60, description, who can come (open, you approve each person, women only), walk-ins, repeats. A missing café: "Tell us".
2. A price shows only to hosts the team allows. It is set before the event is posted, so nobody is told about a free event that then costs money.
3. **At a café with a punch card:** "Send to Juniper". The café has 48 hours, on its counter phone or the owner's phone. Accepted: it is live and followers are told. Declined or no answer: "Pick another café". The café can give a double punch.
4. **At a café without one:** "Post event". It is live at once and followers are told. There is no tick, and no line about having arranged it with the café. (Default: the team gets a notice of each one.)
5. Changing the time or café of a live event sends a new request only where there is a punch card. The rest of the rules for changes stay as built.
6. Hours that are not confirmed never stop an event.
7. The team can cancel one event in the admin, for example when a café without a card objects. Everybody going is told.
8. A café that joins keeps the events already posted there, and its owner sees them.

## 16. Getting a place
As built, with "Going" fixed at the bottom of the page and the line "You get a ticket for the door."
1. Free and open: tap "Going".
2. You approve each person: "Request to join", then the host answers.
3. Full: the waitlist, which moves by itself.
4. Paid: the person pays the host outside the app and sends a screenshot. The host taps "Received" or "Not received". All rules of D127 stay.
5. "Cancel my place" until the start.
6. Not verified: "Verify to see where", and the server never sends the café.

## 17. The ticket and the door (J to S)
**Guest**
1. "Open my ticket" is on the event page and on Home. It is not in the wallet, which is for punch cards. The code is made when the ticket opens and is replaced every 2 minutes. It works once. It is white, never pink.
2. After the scan their phone says "You're in".

**Host or co-host, on their own phone.** Never the barista, never the counter phone.
3. "Scan tickets" on their event, from 30 minutes before the start until the end. (Default: a reminder at the start.)
4. A good scan shows the guest's picture and full name, and the scanner is ready for the next one without a tap. If host and guest blocked each other, the ticket works and the host sees "Guest with a ticket", with no name or picture.
5. Other answers: already used, with the time; a ticket for another event; a code that is out of date; a punch card instead of a ticket; payment not confirmed. For the last one the guest is in, and the host can look at the proof.
6. **A paid place the host has not answered:** 1 hour before the start the guest gets the ticket anyway.
7. **Walk-ins:** when they are on, "Walk in" is on the café's page and the event from 30 minutes before the start, if there is room. It gives a place and a ticket at once, and the total goes up.
8. **No camera, or a guest with a dead phone:** mark them by hand. **No internet:** mark them later, inside the time below. There is no list that waits on the phone.
9. **Marking by hand:** during the event, and until 24 hours after it ends. The screen shows the real time, for example "until tomorrow, 11 pm" for an event that ends at 11 pm. Only people who had a place. It counts the same as a scan. The app records which it was, so the team can see misuse. (Default: one reminder after the event if guests were not scanned.)
10. Hosts have no ticket, take no place and are not counted. Places they hold in their own events today are given up. Nobody scans themselves.

**After the event**
11. Guest: "You were there", or "We didn't see you there. If you came, ask the host to mark you."
12. Being scanned or marked gives the white tick on the person's page and counts for the community. No XP, no punches.

## 18. Double punch at an event
1. The café with a punch card chooses it when it accepts, as today.
2. Once the host has scanned a guest's ticket, that guest's drinks at that café get two punches each until the event ends. The barista scans the punch card as always and does nothing extra. Their screen says "Here for the October read, 2 punches each."
   **Waiting for the owner:** a limit for each guest and event. Suggested: the first 3 drinks count double. Without one, an order of 20 drinks gives 40 punches.
3. Punches given before the host's scan are not changed. Marking by hand gives no double punches.
4. The barista's undo takes back all the punches of that order. It never touches the attendance.

---

# E. Punch cards

## 19. Getting and using punches (DA to DD, DK)
1. "Show my card" opens the code, in pink, every 30 seconds a new one. It works without internet, as built.
2. The barista scans it, sets the drinks and confirms. The customer's phone shows the punches added.
3. A first scan makes the card: "Your Grove Coffee card is ready."
4. **Full card:** "Get my free drink" or "Keep it for later". The card starts again at 0 at once, or with the drinks left over from the same order, as built. The reward waits as its own row on Home, in the wallet and on the card, for 90 days. The one at the café you are at comes first, then the nearest.
5. **Getting the drink:** the reward's code, which the barista scans or types in.
6. **Sharing an order's punches with friends** stays, within 24 hours and once. Its way in is on the punch card and after the punches are added.

---

# F. The rest of the app

## 20. Home (CA to CG)
Home shows one thing first, as a small scene with the café. The first of these that is true:
1. You are checked in: that café, "You're here until 4:30 pm", "I've left", your card, and Start or Open your hangout.
2. A friend is out: "Sana is at Grove Coffee".
3. Your event tonight, with "Open my ticket".
4. A free drink that is ready.
5. The nearest café. On the first day: "Your first coffee is 4 minutes away", with "Add a friend".

Below it: rewards, your event, your cards. Nothing about XP, challenges or ranks.

## 21. Your page, other people's pages, settings
- Your page is the redesign approved on 26 Dec (7.22), with the gear leading to Settings. XP and rank are gone from every page.
- Settings keeps every row the app needs: friends' hangouts and your own as notification switches, blocked people, show my name in communities, a code from the team, Manage café for an owner, another sign-in, help, export, terms, delete.
- Default: "Café visits" on a person's page counts scans, check-ins and events, at most one for each café and day. The number is kept for each person, so it does not fall when old check-ins are deleted.

## 22. Notifications
New ones: a friend started a hangout; somebody asks to join yours; a café you asked for has a punch card; the host's reminder to scan; marking by hand is open; for the team, an event at a café without a card. Gone: XP, seasons, challenges. A check-in never sends one.

**Not on the server yet** (checked on 29 Dec 2026 against the test database; board 7.9 will have the full list):

| Notification | Piece |
|---|---|
| "Juniper now has a punch card", to everybody who asked | 2 |
| "Your hangout is in 2 hours" (only events have a reminder today, `event_soon`) | 4 |
| A friend started a hangout | 4 |
| A hangout ended because its starter left. Ending one by hand already tells the people in it (`end_hangout`); "I've left" does not exist yet | 4 |
| The host's two reminders: to scan, and to mark by hand | 5b |
| For the team: an event at a café without a card | 5a |

Somebody asking to join a hangout is already told (`ask_hangout`).

## 23. The counter phone and staff
- Stays: names and PINs, scan, drinks, redeem, undo, event requests for the owner. Adding a customer by phone number stays switched off.
- Gone since 26 Dec: one-time cards and checking in event guests. Keep it that way.
- Changes: the new look of "Set the drinks", no XP line, and the double punch line (flow 18).
- Turning counter mode off (your audit finding 3). Default: a warning before a phone somebody is signed in on becomes the counter, and an owner's PIN on the counter phone turns it off.

## 24. The team's admin
- Add a café without a punch card, and later give it one. That moment resets the visits and tells everybody who asked.
- See: how many asked for a card at each café, missing cafés people named, events at cafés without a card, guests marked by hand.
- Allow a host to set a price, as today.

## 25. Verification
As built: a picture, a short live video, a person who decides. It must work on a real phone: the owner's crashes while the video is being sent (your audit finding 1). Nobody can join an event or a hangout without it, so it comes first.

---

# What stays exactly as it is

Sign-in, verification rules, women-only rules, chat, blocking and reporting, deleting an account, paid event rules, communities' roles, the word filter, limits, crash reports off, and the invented-data rules. XP, seasons, challenges and the Leaderboard stay in the code and the server keeps counting; nobody sees them.

**On the way out, do not lose:** the ways in to friends, messages, sharing punches, blocked people, the team's code and Manage café. The first drafts of the new screens had dropped them.

# Your seven open questions of 26 Dec, answered

1. Unanswered payment proof gives the ticket 1 hour before the start: yes.
2. A community with one organiser: the question is gone. Hosts are not counted and have no ticket.
3. Hiding "Allow friends to see you're here" near a hidden event: no. Friends see the café and nothing about the event.
4. Every café on the map: nearest first, search, reviews and ranks for all: yes.
5. "I've arranged this with the café": no tick and no line.
6. The line opens one list. See flow 3.
7. Somebody only a host scanned: the white tick yes, the right to review no.

# Rules that change

For `CLAUDE.md`, `spec/index.html` and `docs/DECISIONS.md`. The PM writes these, except the design rules, which come with Design's pull request.

- Events at any café (was: partner cafés only).
- The host scans, or marks by hand (was: only the barista; organisers never mark attendance).
- A check-in within 30 days allows a review at a café without a card (D150 said a check-in never does; the owner changed it the same day).
- Hangouts have two ways in, and one that is on now shows its café to friends (changes D98 and D130).
- Communities are ranked by guests in a month, not in a season (changes D74 and D149's "scanned in" to "scanned or marked").
- The café list is nearest first (was: rank order).
- The host sees the guest's full name at the door (changes D98, where it shows only on the page).
- A friend who is not verified sees the café of a hangout that is on now (an exception to D124, for friends only).
- Somebody not verified sees that events and hangouts exist, without the place (changes D125 for Explore).

# Points in the code that will bite

Your own notes in `LAUNCH-CHANGES.md` still hold. These matter most:
- "Live" means "has a punch card" in 23 functions. A café needs its own switch for that, before anything else in parts A and D.
- A title that names a café without a card would give its place away to people who are not verified.
- Attendance hangs on a barista's visit today. It must stand by itself, and stay when a punch is undone.
- `explore_cafes` stops at 1,000 rows, and load tests used 60 cafés.
- The place of a hangout is given to nobody but the starter and accepted people today. Friends of a hangout that is on now are a new case: put it in the one function that decides, never in a screen.
- Store reviewers cannot be organisers, so they cannot see the host's scan. They need a way before the store test.

# The café list

The owner put it on hold on 26 Dec: names were wrong or misspelled, some places are not cafés, and Google Maps opened on coordinates instead of the name. Build with the sample cafés; some of them may be switched to "no card" on the test database. Ask nobody for a list and load nothing new until the owner says so. Do send Google Maps the café's name with its position.

# The pieces

One at a time. Each ends in one merged pull request, green checks, its flows passed, and a preview on the owner's phone. Report, then wait for the next piece. Do not start two together.

| No. | Piece | Flows | Done when |
|---|---|---|---|
| 1 | What is broken now: the verification video, the way out of counter mode, the cut-off button on the notification question. Then the first real notification ([PR #275](https://github.com/MZYXPLX/caffe/pull/275)), because hangouts that start now depend on it | 22, 23, 25 | The owner sends a video from their own phone without a crash, and gets one real notification |
| 2 | Cafés: every café with or without a punch card, the app opens on Explore, page and sheet, search, list, missing café, "Show my card" | 1, 2, 4, 5, 24 | A café without a card can be found, opened and asked for a card |
| 3a | Check in, friends at a café, Friends and Messages in the new look, reviews and visits at a café without a card | 6, 7, 8 | Two phones: one checks in, the other sees it, and stops seeing it after "I've left" |
| 3b | Home, Your page and Settings | 20, 21 | Every Home of the sheet can be reached |
| 4 | Hangouts now and planned, the line above the map and its list | 3, 9 to 13 | Two phones: start now, ask, accept, chat, leave |
| 5a | Posting at any café, the price before posting, cancelling one event in the admin, the Communities tab | 14, 15, 16 | An event is posted at each kind of café |
| 5b | Tickets, the door, by hand, double punch, the ranking | 14, 17, 18 | From a ticket to "You were there", at each kind of café |
| 6 | Punch card screens, notifications and staff in the new look; sharing punches | 19, 22, 23 | The full loop from first scan to free drink |
| 7 | Everything together: 360 px, the largest text, old words, all flows on Android and iPhone, the website drafts, the store build | all | The owner does their one audit |

After the audit: its fixes, then the final polish list (`FINAL-POLISH.md`), then production and the stores, which need the owner's own word each time.

**A flow is only finished when** the odd cases work too: not signed in, not verified, no internet, a blocked person, a full event, a phone in the wrong place.
