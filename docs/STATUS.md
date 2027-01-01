# Status

Last updated: 1 Jan 2027

Keep this page short and true. Only the PM edits it. Earlier versions: `archive/status-2026-12-24.md`, `archive/status-2026-12-23.md` and `archive/status-2026-12-17.md`.

## Where we are

- **Phase:** Phase 1, screens first (D51). The app is called Commotion (D1); repo, app ids and internal keys keep the old name.
- **The design changed** on 17 Dec 2026 (D64 to D72). Find any screen by number in `design/BOARDS.md`.
- **Done:** M0 to M3 (setup, components, accounts, loyalty server) and S0 (phone previews).
- **In `main` in the new design:** shared parts and café icons (N1), Explore map (N2), café (N3), check in and wallet with check in at an event (N4, 9.4), counter and staff (N5), sign in and Home (N6a), communities and events (N7), café owner 14.1 to 14.9 (N9b, with the fixes of [PR #68](https://github.com/MZYXPLX/caffe/pull/68)), organiser 13.1 to 13.12 (N9a), leaderboard and challenges 11.1 to 11.6 (N8, [PR #53](https://github.com/MZYXPLX/caffe/pull/53), judged on the phone 20 Dec), the map's cyan following the real challenges ([PR #70](https://github.com/MZYXPLX/caffe/pull/70), judged on the phone 20 Dec), Going on the community page ([PR #86](https://github.com/MZYXPLX/caffe/pull/86), judged on the phone 21 Dec). On 18 Dec the owner confirmed on the phone the map's smoothness ([PR #73](https://github.com/MZYXPLX/caffe/pull/73)) and one café per swipe ([PR #74](https://github.com/MZYXPLX/caffe/pull/74), D95). The rest has not been judged on the phone as a whole.
- **In `main` since 23 Dec:** profile, notifications and Delete account (N6b), offline, permission and error screens (N10), the organiser area, announcements and the community board, all reading the server.
- **Then:** S5, the owner walks every flow and gives one change list; after that M5 onward connects the screens to real services.

## How we work now (D96, D134, D138)

One PM session, with three or four helpers inside it at a time, each in its own worktree. A job ends in one pull request. Its flows run once, when the job is finished, by the label `flows`; the other checks run once for every push. The PM merges on green checks and passing flows, updates the test database and sends a preview; the owner judges batches on their phone (D103, D116). iPhone runs wait until the Android version is merged. The PM writes `SESSIONS.md` itself, because a helper's entry there makes every open pull request clash.

## Current task

**1 Jan 2027: pieces 1 to 6 are done. Piece 7, hardening, is the last (PM 20).** It no longer waits for anything: piece 5b, tickets and the door, is on `main`, on the test database and in the Android preview "tickets-and-the-door" (1 Jan, from a1a5f5af). At most three helpers in all (the owner, 1 Jan). No helper waits for GitHub: it pushes, reports the run and ends.

| Piece | Pull requests |
|---|---|
| 2, cafés with or without a punch card (D158 to D160) | [#293](https://github.com/MZYXPLX/caffe/pull/293), [#295](https://github.com/MZYXPLX/caffe/pull/295), [#296](https://github.com/MZYXPLX/caffe/pull/296), [#305](https://github.com/MZYXPLX/caffe/pull/305), [#306](https://github.com/MZYXPLX/caffe/pull/306), [#294](https://github.com/MZYXPLX/caffe/pull/294), [#298](https://github.com/MZYXPLX/caffe/pull/298) |
| 3a, check in and friends at a café (D161, `contracts/check-in.md`) | [#308](https://github.com/MZYXPLX/caffe/pull/308) (server), [#313](https://github.com/MZYXPLX/caffe/pull/313) (screens), [#312](https://github.com/MZYXPLX/caffe/pull/312) (steady tap-through), [#314](https://github.com/MZYXPLX/caffe/pull/314), [#316](https://github.com/MZYXPLX/caffe/pull/316) |
| 3b, the server: two piles of photos, the numbers on a page, what Home asks, who sees a picture (D162, `contracts/people.md`, `contracts/home.md`, `PRIVACY-CHECK-IN.md` as a draft) | [#320](https://github.com/MZYXPLX/caffe/pull/320) |
| 3b, the screens: Home, Your page and other people's pages, Settings | [#324](https://github.com/MZYXPLX/caffe/pull/324), which holds [#318](https://github.com/MZYXPLX/caffe/pull/318), [#321](https://github.com/MZYXPLX/caffe/pull/321), [#322](https://github.com/MZYXPLX/caffe/pull/322), [#323](https://github.com/MZYXPLX/caffe/pull/323), [#325](https://github.com/MZYXPLX/caffe/pull/325), [#326](https://github.com/MZYXPLX/caffe/pull/326) and [#327](https://github.com/MZYXPLX/caffe/pull/327) |
| 5a, events: posting at any café, the Communities tab, who reads what of an event, cancelling one in the admin (D170 to D174, `contracts/posting-events.md`, `contracts/events-access.md`) | [#336](https://github.com/MZYXPLX/caffe/pull/336); repairs from the pictures [#342](https://github.com/MZYXPLX/caffe/pull/342) and [#343](https://github.com/MZYXPLX/caffe/pull/343) |
| A check of the app's very first start, once in each full run | [#319](https://github.com/MZYXPLX/caffe/pull/319) |
| 4, hangouts: start one now, plan one, ask and answer, the chat, the Hangouts tab, the line above the map (D163, `contracts/hangouts.md`) | [#334](https://github.com/MZYXPLX/caffe/pull/334), which holds the server [#331](https://github.com/MZYXPLX/caffe/pull/331) and the app [#329](https://github.com/MZYXPLX/caffe/pull/329), [#330](https://github.com/MZYXPLX/caffe/pull/330), [#332](https://github.com/MZYXPLX/caffe/pull/332), [#333](https://github.com/MZYXPLX/caffe/pull/333) and [#335](https://github.com/MZYXPLX/caffe/pull/335); repairs from the pictures [#337](https://github.com/MZYXPLX/caffe/pull/337), [#338](https://github.com/MZYXPLX/caffe/pull/338), [#340](https://github.com/MZYXPLX/caffe/pull/340) |
| 5b, tickets and the door: the guest's ticket, the host's scanner, marking by hand, the double punch, "Most visited this month" (D190 to D199, `contracts/door.md`) | [#381](https://github.com/MZYXPLX/caffe/pull/381), and [#385](https://github.com/MZYXPLX/caffe/pull/385): the invented world is whole on every day of a month |
| 6, punch cards, sharing the punches of an order, the counter, every notification, no internet and loading (D180 to D183, `contracts/pushes.md`) | [#339](https://github.com/MZYXPLX/caffe/pull/339); last looks from the pictures [#355](https://github.com/MZYXPLX/caffe/pull/355) |
| 7, hardening, so far: what the app keeps and for how long, with the stores' privacy forms (D200, `WHAT-WE-KEEP.md`); the admin tried in a browser on every page, and where it can be hosted (`ADMIN-HOSTING.md`); nothing unfinished in the store version (`contracts/store-build.md`); the store reviewers' login and notes (D201) | [#347](https://github.com/MZYXPLX/caffe/pull/347), [#352](https://github.com/MZYXPLX/caffe/pull/352), [#353](https://github.com/MZYXPLX/caffe/pull/353), [#351](https://github.com/MZYXPLX/caffe/pull/351), [#354](https://github.com/MZYXPLX/caffe/pull/354) |
| 7, photo piles and everything that moves: a photo let go glides on while the next is in the hand, smooth edges for tilted photos, each movement follows the finger and can be caught | [#356](https://github.com/MZYXPLX/caffe/pull/356), [#359](https://github.com/MZYXPLX/caffe/pull/359), [#364](https://github.com/MZYXPLX/caffe/pull/364), [#371](https://github.com/MZYXPLX/caffe/pull/371) |
| 7, small phones and the largest text, every screen without events | [#363](https://github.com/MZYXPLX/caffe/pull/363), [#365](https://github.com/MZYXPLX/caffe/pull/365), [#366](https://github.com/MZYXPLX/caffe/pull/366), [#368](https://github.com/MZYXPLX/caffe/pull/368) |
| 7, the keyboard covers nothing on Android (25 of 43 fields were behind it) | [#373](https://github.com/MZYXPLX/caffe/pull/373), [#377](https://github.com/MZYXPLX/caffe/pull/377) |
| 7, every flow on the simulated iPhone, and what failed there | [#346](https://github.com/MZYXPLX/caffe/pull/346) |
| 7, how many people the server holds (`LOAD.md`): a Friday evening of 300 phones, and its repairs | [#361](https://github.com/MZYXPLX/caffe/pull/361), [#367](https://github.com/MZYXPLX/caffe/pull/367) |
| 7, the last security review, first part: names, daily limits, an open chat reads itself again when a signal is lost, small copies of profile pictures | [#358](https://github.com/MZYXPLX/caffe/pull/358), [#369](https://github.com/MZYXPLX/caffe/pull/369), [#372](https://github.com/MZYXPLX/caffe/pull/372) |
| 7, the new profile polaroid (D204) | [#370](https://github.com/MZYXPLX/caffe/pull/370), [#374](https://github.com/MZYXPLX/caffe/pull/374), [#378](https://github.com/MZYXPLX/caffe/pull/378) |
| 7, a double tap opens a page once; whole journeys as flows, and what they found | [#375](https://github.com/MZYXPLX/caffe/pull/375), [#376](https://github.com/MZYXPLX/caffe/pull/376), [#380](https://github.com/MZYXPLX/caffe/pull/380) |

**Not there yet, on purpose:** the ticket and the event screen's own look (5b; until then "Ticket" opens the event's page), help on WhatsApp and "Is this your café?" (hidden until there is a number).

**How fast it starts:** after [PR #316](https://github.com/MZYXPLX/caffe/pull/316) the longest standstill at the first start is 550 ms on an emulator. Not measured on a real phone.

**A new PM starts here.** Besides this page, the notes `pm-19-handover.md` and `pm-20-handover.md` in Brainstorm's shared notes folder says how the work ran, and `pm-tools/side-by-side.md` there says who owns which numbers and files.

**The boards** are on the owner's computer, in `C:/Claude Shenanigans/commotion-launch-designs` (`INDEX.md` first). They are approved, but private until the owner says the official sheet may be saved: do not copy boards or pictures into this repository. Where a board and `LAUNCH-FLOWS.md` disagree on behaviour, the flows win; on looks, the board wins.

**How the pieces come.** The owner's brainstorm session, called "Brainstorm", sends one piece at a time (D151). Since 29 Dec it no longer waits for the owner between two pieces: "Keep development going Until project is complete and ready for my final reveiw". After a piece is merged and in a preview, report to it and wait for the next. **Only the owner can say yes** to production, spending, store uploads, a native build, anything public, and deleting real data. For every other question take the simplest sensible answer, build it, and add it to the list below.

**`CLAUDE.md` and `spec/index.html`:** Brainstorm brings both in line with the launch plan, in a pull request of its own. Leave them alone until it is merged; until then `LAUNCH-FLOWS.md` wins.

| Piece | What, in short | The PM's time |
|---|---|---|
| 1 | The verification video, the way out of counter mode, the cut-off button on 18.3, the first real notification | 1.5 to 3 hours |
| 2, done | Cafés with or without a punch card, opening on Explore, page, search, list, "Show my card" | 4 to 5 |
| 3a, done | Check in, friends at a café, reviews and visits at a café without a card | 3 |
| 3b, done | Home, Your page, Settings | 5 |
| 4, done | Hangouts now and planned, the line above the map | 4.5 to `main` |
| 5a, done | Posting events at any café, the Communities tab | 6 to `main` |
| 5b, done | Tickets, the door, by hand, double punch, the ranking | 7 to `main`, over two days |
| 6, done | Punch card screens, notifications and staff in the new look | 2 to 3 |
| 7 | Everything together, Android and iPhone, the store build | 3 to 4 |

### For the owner's final review

On their own phone:
- A new verification video (Home, your initials, the gear, the row about their check) is sent without the app closing. If it fails, the next opening of "Verify it's you" offers "Copy the report", and it is fixed then.
- Whether the first notification came (29 Dec, 1:28 pm UTC, 6:28 pm in Lahore).
- What needs two real phones: a scan, friends, a shared punch, a chat; a check-in: one phone checks in, the other sees it, and stops seeing it after "I've left" (tried on the test server with two invented accounts); a hangout: one phone checks in and starts one, the other finds it above the map, asks, is accepted, writes in the chat, and the first taps "I've left" (tried the same way); later a ticket at the door.
- An evening at the door, with two phones: one person says Going and opens the ticket, the host scans it from 30 minutes before the start, and the ticket changes to "You're in". The same ticket again says "Already used". Then a drink at the counter: 2 punches.
- A new profile picture: sent, approved, and then seen in a list and on your page.
- The keyboard on the iPhone and on Android: nothing you type is covered.
- A friend's code read by the camera, with the light on; vibration; how smooth the map feels with friends on it.

Choices made while building, which they can change:
- "Most visited this month" counts a guest once for each event. Somebody who goes to three evenings of one community counts three times, and a host with five friends could push the number up. The other way is once a day for a community; it is written and can be switched on (D198). In the first days of a month the list is away until three communities had guests.
- The double punch is for the first 3 drinks of a guest who was scanned, not for one marked by hand, and its extra punches cannot be shared (D197).
- A guest whose payment is not confirmed gets in, and the host reads it on the scan (D199).
- Somebody who blocked the host gets in without a name (D195).
- "Top rated" and "Popular" need 10 cafés in the area, with a card or without. "Popular" counts the last 30 days, like the visits on the café's page.
- Search shows at most 50 cafés by name, best first. An area always shows every café.
- A person can name 20 missing cafés a day.
- The notification "Juniper now has a punch card" has no switch: it comes once, to somebody who asked for the card.
- Names and limits (piece 7): "Commotion" cannot be somebody's name; the words of the team (admin, support) are refused for people only, not for a hangout's title; ten reviews or changes to a review a day.
- Hiding works one way: somebody you hid does not see where you are at a café, and you see nothing of theirs; they are not told.
- A banner inside the app stays 6 seconds, a short message at the foot 4 seconds, as the boards say.
- A photo of your page that was sent but never put on the page stays until the account goes.
- Events (D170 to D174):
  - Ten postings for each community in 24 hours; a run counts once. Weekly makes four dates, as before.
  - "Tonight" from 5 pm, "Today" before. Somebody not verified always reads "Today", because "Tonight" would tell them the hour.
  - For somebody not verified the area is the neighbourhood where at least three cafés are, else its group, else the city; a title that names the café becomes "An event by" and the community's name.
  - "Later this week" also shows to somebody who has joined nothing. The board of that screen leaves it out.
  - Hosts take no place at their own events and see "Manage this event" instead.
  - "Going" on the map opens the event's page, because a price has to show first.
  - The other hosts hear when one of them posts or moves an event. When the team cancels one, only the hosts read the reason.
  - A locked screen shows no place and no name of a person, with two exceptions from the board: the reminder to somebody who is going ("Margin Notes at Juniper, 9 pm"), and a café's answer to a host.
- Ranks stay per exact neighbourhood (Gulberg III); the groups (Gulberg) are for search and "near you".
- "Top rated" in the list ranks the whole city, as `LAUNCH-FLOWS.md` says; board 8.21 ranks one area. A searched area has a ranking of its own.
- From an hour's walk on a café shows the distance ("8 km") instead of minutes, and the button says only "Route" (with PR 306).
- With the largest text the banner on the map says only "Location is off.", so that it does not cover the café in front.
- The map starts again at the nearest café after a move of more than 500 m.
- Without internet the list, the map and search show the 80 cafés the phone saved last.
- A check-in lasts 2 hours at most, five cafés a day. Two check-ins at one café on one day are one visit.
- Visits on a café's page count up to yesterday, not up to this minute, so that nobody can see when somebody arrives.
- What others can still notice: that a new review appears, and a café turning busy with its tenth person in an hour. Somebody who signs out without internet stays visible to friends until the 2 hours are over.
- Without a photo a person is one letter. Your friend code is on pure white, so that cameras read it. A closed hangout chat leaves the list.
- "Check in" on a café's full page goes back to the map, where the question comes.
- Distances from an hour's walk on are in a straight line, in whole kilometres.
- The numbers on somebody else's page (visits, cafés, events, hangouts) move once a week, on Monday morning. On your own page they count up to yesterday. With daily numbers a friend could see that you were out yesterday although you chose "Not now".
- After the check-ins are deleted (30 days) the app still remembers how many visits a person made and which cafés they have been to, without a day or time. Only they can ask for it, and it goes with the account.
- Small pictures of people in rows show the picture checked by video, or initials. Photos of the piles show only on the page.
- Photos people already had: the first three are in Coffee, the rest in Activities.
- A page shows the area in general ("Gulberg"), never "Gulberg III".
- Several friends out: Home shows who checked in last, and "1 more friend is out".
- An event counts as "tonight" on Home from that morning until it ends.
- On the first day Home shows the nearest café, also for somebody who came with a community's invite.
- A friend's page has a "Message" button at the foot; the board has none.
- "Only people in your hangouts" for your page still lets your friends open it, and the screen says so.
- With location off a punch card offers "Show my card", because the code works without location; the café's sheet offers Route.
- The people's leaderboard no longer answers the app. XP and seasons go on counting, and it can be opened again. The communities' ranking is not touched.
- Punch cards and sharing (D180): an order is shared once; a friend who cannot get punches from the café is not in the list, without a reason.
- The counter (D181): the 4 digits of a reward when the camera cannot read it (no board shows them); the owner's PIN turns counter mode off on the counter phone too, though board 15.2 says only on their own phone; the hours in the app never stop a reward.
- The wallet's pages have no tab bar, though board 10.3 draws one. Without internet a card says "Saved, 5:14 pm" and not "Reward ready" (D183).
- **Double punch at an event:** the first 3 drinks of each guest (piece 5b).
- Hangouts, who reads what (D163):
  - An area is named only with at least 3 cafés, else its group, else the city.
  - After "Not now" at check in and then a women-only hangout, only friends who are verified women see her at the café.
  - Yours in the tab shows the place, never from a saved copy.
  - Who is going to one that is on now is shown only to the people in it.
  - Somebody you blocked may already be in a hangout that is on now. The app does not say so; your request is never answered.
  - For outsiders one that has ended is "This hangout isn't available. It may be over."
- Hangouts, the line above the map: the phone picks its own area. Signed out there is no line. With no known area it says "3 hangouts in Lahore this week."
- Hangouts, the notices: "Ayesha started a hangout" leaves the list when the hangout or the friendship ends, and its push waits 30 minutes at most for a phone without internet. The start sheet says "Your friends get a notification with the café." also to somebody without friends.
- Hangouts, without internet: one that is on now disappears, also for somebody on their way there.
- Hangouts, leaving: "I can't make it" does not ask first; planned ones keep "Leave". "Still coming?" is not built.
- Hangouts, the chat: the starter has no Route in it. When the team ends a hangout its chat closes at once; when the starter is banned or suspended it stays open for 24 hours. Reports are answered in 24 hours, as the rules say; the board says 3 days.
- The banner "asks to join" does not show over the screen of that same hangout.
- Hangouts on a short phone or with large text: the title, the filters and the line above the map go while the start sheet is open, so that the café stays in view. In the list, "Verify to join" then comes before its sentence.
- "Today" instead of "Tonight" for events in the list of people who are not verified. "Closed at that time" shows for today only. "Show all cafés" (21.4) has no search.

### For the one native build, near the end

Any of these sooner stops preview updates from reaching the installed app, so they go in together, with the owner's word:
- [PR #279](https://github.com/MZYXPLX/caffe/pull/279), the phone's own first picture;
- `/c/` out of `LINK_PATHS` in `app/app.config.ts`, with its test;
- the submit settings in `app/eas.json` and the `version` described in `STORE-RELEASE.md`;
- `expo-video`, to play the verification video on Android again (D157).

### Still true from piece 1

Everything of piece 1 is merged and on the owner's phone ([PR #275](https://github.com/MZYXPLX/caffe/pull/275), [PR #287](https://github.com/MZYXPLX/caffe/pull/287), [PR #288](https://github.com/MZYXPLX/caffe/pull/288), [PR #290](https://github.com/MZYXPLX/caffe/pull/290)); only the owner's test is left.

- **The owner has no PIN on the test database,** so they should not make their own phone the counter yet: it could only be turned off in Manage café on another phone, or by the PM. A PIN is set with `set_staff_pin` (`supabase/README.md`); the owner types it themselves, never in chat.
- A first "Going" that asks "Show your name?" skips the notifications question; it waits for the next punch or the next Going.
- No flow uses the real camera, so nothing would catch a new fault in it; a lasting check needs the saved test phone made again with a front camera (piece 7).

### Known and left from piece 6

- A phone with a wrong date (not only a wrong hour) can hide a reward that is ready. Clock put right while the phone sleeps without internet: its codes are wrong until it is online again.
- Nobody tells the team about somebody who guesses a reward's digits; a counter phone has 10 wrong tries in 15 minutes. The same digits typed twice within 30 seconds can open the customer's last visit in place of the reward.
- Somebody who gives a reward away by sharing keeps its "ready" notice in the list.
- "Show your ticket at the door" and the host's two reminders come with piece 5b.
- The opening logo that stayed for 90 seconds in a test (flows 39, 35 and 33): Android killed the app as it started, because the test had cleared its data a second before. 64 of 1,159 such starts, none of 1,145 ordinary ones. The repair of the test is in [PR #382](https://github.com/MZYXPLX/caffe/pull/382). A person meets it only when the app hangs for good, is swiped away and opened again about a second later.
- The counter's camera was only seen with a black picture: the emulator has no camera.

**Until later pieces:** until tickets exist (5b) nobody can be marked as attending an event, the double punch does not apply, and the community ranking is not shown.

**Small things left by piece 4:**
- A phone whose clock is wrong shows a hangout that is on now too early or too late (piece 7).
- Before the launch, and whenever cafés are added: the query in `supabase/README.md` that finds cities where only one or two cafés have no area to show. In the test database there is none.
- The server still gives the café to a friend who was declined; the app does not show it on that page.

**Small things left by the server part:** groups of areas are corrected by SQL (`supabase/README.md`), without a page; `cafe_month_check_ins` is still counted but no longer read; the app reads café scores as rows, so 1,000 reviewed cafés is the limit there.

**What the owner did on 24 and 25 Dec:** Google Cloud (parts A and E1), Firebase (B), and Supabase C1 to C7. Checked from here: both Vault secrets are there and right, the sign-up check runs (seen at the first real sign-in), public Realtime channels are refused, only `thecommotion.app` may ask for a deletion, 310 refused words are in (English; the Urdu list comes later). C4 cannot be seen from here. C8 waits for a running admin.

**Their account on `caffe-dev`** (the only Google account there) is the owner of one sample café and a verification reviewer (`scope` all). Staff earn no punches at their own café, so a scan there needs another account as the customer. Reviewing needs the admin, which has never run anywhere but a computer.

**On `main`**
- The whole server of jobs 1 to 8 and 10 to 13 ([PR #227](https://github.com/MZYXPLX/caffe/pull/227), paid events [PR #234](https://github.com/MZYXPLX/caffe/pull/234)), a deleted account out of everyone's sight at once ([PR #246](https://github.com/MZYXPLX/caffe/pull/246)), and the word filter on everything people write in public ([PR #248](https://github.com/MZYXPLX/caffe/pull/248)).
- The app's screens for verification, events (who sees what, women-only, walk-ins), friends and shared punches, printed one-time cards, and the café owner's side checked end to end: joined and tested together, 21 of 21 flows ([PR #244](https://github.com/MZYXPLX/caffe/pull/244)).
- Speed, and a loading outline of its own for every screen ([PR #236](https://github.com/MZYXPLX/caffe/pull/236)).
- Google and Apple sign-in in the app with the owner's client ids, the new app id and every native package so far ([PR #229](https://github.com/MZYXPLX/caffe/pull/229), [PR #220](https://github.com/MZYXPLX/caffe/pull/220), [PR #242](https://github.com/MZYXPLX/caffe/pull/242)).
- The chosen logo (D137, [PR #241](https://github.com/MZYXPLX/caffe/pull/241)); drafts of the store listings (`STORE-LISTINGS.md`, [PR #247](https://github.com/MZYXPLX/caffe/pull/247)).
- Paid event screens ([PR #249](https://github.com/MZYXPLX/caffe/pull/249)), chat and hangouts, with every finished part open in the store version ([PR #252](https://github.com/MZYXPLX/caffe/pull/252), 24 of 24 flows), the hangout screens and person page compared with their 47 boards ([PR #257](https://github.com/MZYXPLX/caffe/pull/257), 24 of 24), and communities on real data: following, alerts, organisers' photos and mark, invite links ([PR #259](https://github.com/MZYXPLX/caffe/pull/259), 25 of 25).
- The review of the whole server before launch, with its corrections ([PR #254](https://github.com/MZYXPLX/caffe/pull/254)); a friend's link asks before adding, and communities and events can be reported ([PR #256](https://github.com/MZYXPLX/caffe/pull/256)).
- The last native parts: the start crash out, crash reports built in and switched off, only the permissions the app uses ([PR #251](https://github.com/MZYXPLX/caffe/pull/251)), and the iPhone's sentences for location and photos ([PR #260](https://github.com/MZYXPLX/caffe/pull/260)).
- The checks run once per change ([PR #243](https://github.com/MZYXPLX/caffe/pull/243)), and all flow runs share one prepared phone that only `main` keeps ([PR #250](https://github.com/MZYXPLX/caffe/pull/250)).
- Daily limits in plain words and 18 or over asked once ([PR #263](https://github.com/MZYXPLX/caffe/pull/263)); an invented set of cafés and people for the store reviewers' project, with the notes for them ([PR #265](https://github.com/MZYXPLX/caffe/pull/265)); the plan for the production server, and a read-only check for a finished one ([PR #262](https://github.com/MZYXPLX/caffe/pull/262)).
- **Load test** ([PR #266](https://github.com/MZYXPLX/caffe/pull/266), `supabase/load/`, started by hand in `load.yml`): 60 counters scanning, an event of 40, 300 people opening the app within a minute, chat, and the close of a season. It found slow plans, corrected by `20270116100000_load_fixes.sql`: opening Home went from 1.5 s (slowest 10 s) to 15 ms (slowest 36 ms) at the server, errors from 18 to 0, and every punch, XP and place added up. Measured on GitHub's machines, not on a hosted project.
- **Speed on a cheap phone** ([PR #261](https://github.com/MZYXPLX/caffe/pull/261), `speed.yml` repeats the measuring): half the modules before the first screen, no missed frames on the pass, the map with 61 cafés opens in 0.6 s instead of 1.4 s. Measured on a slow emulator, not on a real phone; eight checks by hand are in `e2e/README.md`, "Speed".
- **Pictures of people** are downloaded once while the app is open and are only in memory; what older versions left on the phone is emptied once ([PR #268](https://github.com/MZYXPLX/caffe/pull/268), [PR #269](https://github.com/MZYXPLX/caffe/pull/269)).
- **iPhone** ([PR #258](https://github.com/MZYXPLX/caffe/pull/258), [PR #267](https://github.com/MZYXPLX/caffe/pull/267)): it builds, starts and goes back by a swipe on a simulated iPhone, and the keyboard, sheets and lists of times stay clear of the island and the home bar. All 25 flows have passed there since 24 Dec, see below. Apple's review rules are compared with the app in `STORE-LISTINGS.md`.
- **Chat stays at the newest message** ([PR #270](https://github.com/MZYXPLX/caffe/pull/270)): closing the keyboard could leave the list one keyboard too high. The cause is proved by tests that run the library's own code, and flow 17 passed 3 of 3. Not tried on an iPhone.

**The test database, `caffe-dev`,** has every migration of `main` up to `20270222100000` and the functions `delete-account`, `send-pushes`, `chat-photo`, `payment-proof` and `community-photo`. 106 of its invented people are verified. Four of its 43 cafés have no punch card since 30 Dec, so that asking for one can be tried; a card is given back in the admin, on the café's page. The two Vault secrets and the owner's word list are in since 25 Dec.

**The owner's phones** have the version "photos-and-start" since 31 Dec, from `main` at `11833026`: Android update group `3a114579`, iPhone in Expo Go `ba58ffb1`. The Android phone has the test app since 25 Dec: EAS build `6bde56e1`, made from `24d02e98`, runtime `b0dd1ba5`. `google-services.json` is on EAS for the preview and production environments, and a copy for the fingerprint must lie in `app/` before `npm run publish:preview` (git ignores it; `docs/PREVIEWS.md`). The app starts on invented people: **Preview** at the very bottom of Home, then **Real data**. **On their iPhone** they use Expo Go since 31 Dec, with a link of its own that is not in this repository ([PR #349](https://github.com/MZYXPLX/caffe/pull/349), branch `p7-expo-go`).

**Open work**

| Work | Job | Where it stands |
|---|---|---|
| The phone's own first picture (6.17) | design | [PR #279](https://github.com/MZYXPLX/caffe/pull/279), draft; changes the native part, so it goes in with the next build (**piece 7**, unless one is needed sooner) |
| Website drafts, printed QR card and counter sign | 9 | [PR #213](https://github.com/MZYXPLX/caffe/pull/213); not live, not printed. The owner reads them, then a lawyer. Since 31 Dec without one-time cards and XP, and with what check in shares. Nine passages on tickets wait for piece 5b |

**Both phones, the last full runs:** all 44 flows pass on the Android emulator and on the simulated iPhone on the app of `11833026` ([run 52952176145](https://github.com/MZYXPLX/caffe/actions/runs/52952176145), one flow at a second try because of the logo above; [run 52952177272](https://github.com/MZYXPLX/caffe/actions/runs/52952177272), flow 24 at a second try because the simulator took a touch away). What is newer, [#377](https://github.com/MZYXPLX/caffe/pull/377) and [#380](https://github.com/MZYXPLX/caffe/pull/380), passed on Android; on the iPhone flows 11 and 50 passed with it. `51-out-tonight`, a whole evening with an event, waits on `p7-journeys-waiting` for piece 5b.

**Never checked anywhere:** a real Apple sign-in; a push seen on a phone; the verification video on a real phone; two real phones scanning each other or chatting; a printed card read by a camera; a real photo sent through any of the three photo functions; people's pictures from the internet on an iPhone. The owner has only just begun with the screens of 23 and 24 Dec on a real phone. On a real iPhone the app has only run inside Expo Go (31 Dec, with Google sign-in): the finished iPhone app, with its own keys, notifications and Apple sign-in, has not.

**Links wait for the domain.** `thecommotion.app` is not bought yet, and the name can be read in this repository. Until it is the owner's: send no invite, one-time role link or card link, and print no QR code, because whoever buys it would receive the codes in them. The same goes for signing in: when a return address is not on Supabase's list, Supabase sends the person to its Site URL, which is this domain (seen on 31 Dec with Expo Go; the address is on the list now).

**Rules in force:** four failures of one test or flow, then stop and note it (D106); two jobs in a row that fail their checks, then stop and report (D134). Nothing heavy beside the emulator. Real café and community names only in the test database, never in this repository (D105). The owner is still asked first about production, anything public or paid, and accounts only they have (D116). The new build with sign-in and the iPhone build have their word (D120, D132). Never ask for a secret in chat.

### Known and left from piece 5b

- A café that gets its punch card after an event was posted has no screen to add a double punch to that event.
- Home with the largest text on a phone of 360 by 640: the button of "checked in" (7.1) and of "somebody new" (7.2) is below the edge, and a line can end in a loose dot ("1 min walk ·").
- The sample on the test database fills last month only when it is asked to: when a new month begins, run `select private.sample_month_events(1);` there.
- "Most visited this month" is empty on the test database until evenings of January have passed. From about 4 January the same line fills it.
- `CLAUDE.md` still says the door is not built. It changes only on the owner's own word, together with [#299](https://github.com/MZYXPLX/caffe/pull/299).
- For the store reviewers (piece 7) the scanner needs a community they host, an event that is always on, and a guest with a ticket on a second login. The place is marked `PIECE 5B` in `supabase/review/load.sql`.
- The flow for friends out tonight (`51-out-tonight`) is to be written anew with the ticket (piece 7).

## Next

1. The nine pieces of `LAUNCH-FLOWS.md`, one at a time; then the owner's one audit and its fixes.
2. Run the admin for the owner, on a computer first, so that they can join the team (C8) and approve a verification.
3. With a second phone: a scan at the counter, friends, a shared punch, a chat.
4. Preview updates again from `main`, with a short list of what to try. The store listings' pictures. Before those pictures, the final polish in `FINAL-POLISH.md` (the owner, 26 Dec 2026).
5. Production needs the owner's word: about US$25 to US$35 a month for Supabase, and a host for the admin website (for example US$20 a month at Vercel).
6. Open questions for the owner: may events be held outside a café's opening hours (D73 is a default; rule in `app/src/lib/eventHours.ts`); the gaps in the website pages; the store category; whether evidence in a child safety report is kept longer than the 30 days (the page promises it, the code does not do it; for the lawyer).

## Known issues

- **Rare crash at start on the Android 14 emulator:** Android's memory checker fell over while the JavaScript engine runs on a stack of its own. Switched off in the app ([PR #251](https://github.com/MZYXPLX/caffe/pull/251)): 0 of 40 starts crashed against 4 of 40 before. The old test app still has it.

- **Chat, two rare leftovers** ([PR #270](https://github.com/MZYXPLX/caffe/pull/270)): when the way to the newest message falls together with the keyboard opening, the list dips for a moment before it returns; and somebody who scrolls up after that and then closes the keyboard is moved too far, once.
- **Pictures on a small Android phone:** about 160 faces fit in memory. Large page photos push out faces that are not on screen, and those download again.

**New design**
- **Tests time out on the owner's computer** when several test runs go at once (the gallery and other heavy screens pass 5 seconds). Trust CI, or run the failing file again with `--testTimeout=60000`.
- **Not checked in the design:** screens other than the map at 360px and at the largest text, and how fast the new map runs on a real phone. Workers check the first two as they build; the last needs the owner's phone.
- **The design sheet's Motion page** still shows the old follow-the-finger map rule. D95 and `CLAUDE.md` are right.
- **The repo's copy of the design sheet** is of 25 Dec 2026 ([PR #273](https://github.com/MZYXPLX/caffe/pull/273)). It does not have boards for verification, friends, chat between friends, paid events or one-time cards. `design/audit-2026-12-24.md` lists 263 findings about the sheet, most not fixed.
- **Old branches and folders are gone** since 25 Dec (the owner's word). On the owner's laptop, `.git/deleted-branches-25-dec.txt` has every name and commit, and `.git/old-folders-25-dec/` the few unsaved leftovers.

**Carried over, still true**
- **A scanned code lasts 30 to 60 seconds** (one window either side). A barista who takes longer sees "That code is out of date" and scans again. Watch in S5 and the pilot (M6).
- **Simulated barista edge cases, untested:** if the phone is locked while the barista waits for the next code, the scan may still go through on the expired pass; with "The phone's own" location the map can jump to the front when two cafés swap places (look again in M7).
- **Reward lines and D48.** Rewards are used at any café of the brand. Where a board says punches can only be redeemed at one café, use the brand wording.
- **Short café names for the counter:** the real `card_state` and `counter_staff` must send a short name ("Grove card"), and `brands` has no `short_name` column yet. Add it in M5; until then the app shows the full name.
- **Grove has 8 slots in the server seed;** the sheet and invented data use 6. Match them when M5 connects the screens.
- **Local Supabase will not start** on the owner's machine until `SEND_SMS_HOOK_SECRET` is set in the local env. CI runs the database tests. `supabase db push` hits the same check; give that one command a throwaway value (`v1,whsec_` and 32 random bytes in base64).
- **The repository is public.** Never commit secrets or real people's data.
- **Google's sign-in screen stays on Testing** until the website is live; it must be published before the launch (`SETUP-KEYS.md`, brand verification). **Staging uses the dev database:** a production project is needed before Google's 14-day test.
- **The debug APK** is arm64 only, on purpose.

## Risks

- **Accounts and store reviews.** Android cannot open to everyone before about 19 Jan 2027 (D133), and Apple's approval has no stated time. Apple may ask for more than a word filter in chat, and neither store names a screenshot as proof of payment.
- **Verification by hand.** Nobody can join an event or hangout while no reviewer is there; the owner covers 12 to 10 pm.
- **Apple sign-in on Android** stops if its key is not renewed every 6 months.
- **Café adoption at the counter.** The loop only works if baristas scan most orders in busy hours. The pilot tests this.
- **Organiser follow-through.** Launch needs 8 or more communities running at least one event a month.
- **Map speed.** The new map draws far more than the old one. If it cannot hold 30 frames a second on a mid-range phone, simplify the streets before anything else.

## Blocked on the owner

- **What the app needs from the owner, with dates:** `ACCOUNTS.md`, section 4. Most urgent: buying `thecommotion.app`, the Apple developer account (US$99 a year) and the Google Play account with its testers.
- Reading the website drafts ([PR #213](https://github.com/MZYXPLX/caffe/pull/213)), and the Urdu list of refused words.
- **The 18 questions on board 1.4** and the store-rule questions are settled as defaults (D115, D117), except the store category; the owner can change any.
- A WhatsApp number for help (7.10) before production.
- A lawyer on the name (`docs/BRAND-NAME.md`), the verification videos and payments between users.
- Main is not protected on the free plan, so "only the PM merges" is by agreement.
