# Session log

One entry per working session, newest first. Keep each entry to a few lines: what changed, what was decided, what is next. Use the same shape every time.

## 31 Dec 2026 and 1 Jan 2027, PM 19 (piece 5b: tickets and the door)

- **Merged:** [#381](https://github.com/MZYXPLX/caffe/pull/381) (the whole piece: 14 migrations, the contract `door.md`, screens, admin, flows `40` to `44`) and [#385](https://github.com/MZYXPLX/caffe/pull/385). On the test database, and in the Android preview "tickets-and-the-door" (update group 79a0ac98, from a1a5f5af).
- **Decided:** D190 to D199. Having been at an event stands alone now, apart from visits, punches and XP.
- **Proved:** from the ticket to "You were there" at a café with a card and one without, in flows, in the small database and on the test server (51 steps, rolled back). One ticket at two hosts at the same moment: one in, one "Already used", 20 times out of 20. A scan takes about 29 ms on a busy evening.
- **Found by the review:** the door itself held; three older functions beside it said who was in. Repaired with tests before the merge.
- **Found by the calendar:** on 1 January 32 tests went red on every branch. The invented world was whole only from the 14th of a month. It is checked for every day of a year now.
- **Two things worth keeping:** look at the picture beside the board early, in groups, while the rest is being built; and start flows and pictures on branches of their own, because a push to the piece's branch stops them.
- **Lost time:** the usage limit once, the internet once, one evening's stop on the owner's word.
- **Next:** piece 7, everything together, with PM 20.

## 31 Dec 2026 and 1 Jan 2027, PM 20 (piece 7: hardening, so far)

- **Merged:** [#346](https://github.com/MZYXPLX/caffe/pull/346), [#347](https://github.com/MZYXPLX/caffe/pull/347), [#351](https://github.com/MZYXPLX/caffe/pull/351), [#352](https://github.com/MZYXPLX/caffe/pull/352), [#353](https://github.com/MZYXPLX/caffe/pull/353), [#354](https://github.com/MZYXPLX/caffe/pull/354), [#356](https://github.com/MZYXPLX/caffe/pull/356), [#358](https://github.com/MZYXPLX/caffe/pull/358), [#359](https://github.com/MZYXPLX/caffe/pull/359), [#361](https://github.com/MZYXPLX/caffe/pull/361), [#363](https://github.com/MZYXPLX/caffe/pull/363), [#364](https://github.com/MZYXPLX/caffe/pull/364), [#365](https://github.com/MZYXPLX/caffe/pull/365), [#366](https://github.com/MZYXPLX/caffe/pull/366), [#367](https://github.com/MZYXPLX/caffe/pull/367), [#368](https://github.com/MZYXPLX/caffe/pull/368), [#369](https://github.com/MZYXPLX/caffe/pull/369), [#370](https://github.com/MZYXPLX/caffe/pull/370), [#371](https://github.com/MZYXPLX/caffe/pull/371), [#372](https://github.com/MZYXPLX/caffe/pull/372), [#373](https://github.com/MZYXPLX/caffe/pull/373), [#374](https://github.com/MZYXPLX/caffe/pull/374), [#375](https://github.com/MZYXPLX/caffe/pull/375), [#376](https://github.com/MZYXPLX/caffe/pull/376), [#377](https://github.com/MZYXPLX/caffe/pull/377), [#378](https://github.com/MZYXPLX/caffe/pull/378), [#380](https://github.com/MZYXPLX/caffe/pull/380). What each is for stands in the table of `STATUS.md`.
- **What looked right in pictures and was not:** the photo piles. The owner found them broken by swiping quickly. Since then every movement is played with a scripted finger and measured frame by frame (`e2e/motion.mjs`), not photographed.
- **What only the whole run found:** a banner that emptied the app six seconds after it came, because one callback was not marked for the screen's own thread. A lint rule looks for that now.
- **The keyboard on Android** lay over 25 of 43 fields, because the app draws from edge to edge and the window no longer shrinks. Nobody had typed in every field before.
- **The server** holds 300 phones on a Friday evening on the smallest paid plan, and breaks between 300 and 600 (`LOAD.md`). The free plan does not carry the pilot.
- **The logo that stayed for 90 seconds** in two full runs was the test itself: 2,300 starts in a row showed that Android kills an app whose data was cleared a second before.
- **Whole journeys** as flows (`50` to `55`) found what single flows had not: a café left open for the next person on the phone, and two or three equal notices for one full card.
- **Lost time:** the usage limit twice, the internet three times, a day's stop on the owner's word. Work that was pushed often lost nothing. About 30 of the 52 hours that helpers were alive went by waiting for GitHub; since 1 Jan a helper ends instead and is woken.
- **Versions on the owner's phones:** "quick swipes", "smooth edges", "new-polaroid", "photos-and-start" (Android `3a114579`, iPhone `ba58ffb1`).
- **Cost so far:** about 7 million helper tokens.
- **Left:** the café's box, sheet and page as one surface (D203); the strip "Sample data" in Expo Go ([#349](https://github.com/MZYXPLX/caffe/pull/349)); Android 12 and 13, where others report a crash when the app is left while its logo shows; and everything with events, after piece 5b.

## 31 Dec 2026, PM 17 (piece 5a: posting events at any café, the Communities tab)

- **Merged:** [#336](https://github.com/MZYXPLX/caffe/pull/336): the server (nine migrations), posting and managing an event, the Communities tab, the event's page for who may and who may not know where, and one event cancelled in the admin. All 34 flows passed on the last commit, with the app, database and admin checks; 24 and 32 at the second try, because one emulator stopped drawing while the app opened. Repairs from the pictures: [#342](https://github.com/MZYXPLX/caffe/pull/342) and [#343](https://github.com/MZYXPLX/caffe/pull/343).
- **The second look paid off again:** a helper who had not built the server found nine ways to learn where an event is without being verified. All were closed before the merge.
- **A test that waited for itself:** the database check stood at "in progress" for 40 minutes and looked slow. `alter table` in a test file keeps the table locked until the file ends, and a second connection in the same file waited for it. It is a file of its own now, and gives up after 20 seconds.
- **What the flows found in the app:** the Communities tab came back empty on Android when it had become shorter behind another page.
- **What the pictures found:** "20" broken in two and titles cut with the largest text, the map's event card without its button on a small phone, and a street darker than drawn. Brainstorm, beside the boards: lines joined by dots broke inside a part ("86 / members"); they break between the parts now.
- **Lost time:** GitHub started no checks for about two and a half hours on 30 Dec, and the internet dropped three times.
- **Test database:** `20270126100000` to `20270126172000`; the same cafés, visits, punches, people, events and reviews before and after. Three hosts gave up their places at events to come, and 21 old notices about events went away from people who may not know them, both as decided; posting at both kinds of café, finding, joining, moving and cancelling tried with invented people in 53 steps, rolled back.
- **Preview:** update group `50222317`, from `bb002a4c`, with the repairs and piece 6. Before it `1f889289`, from `9a8e82ce`, right after the merge.
- **Cost:** about 3,040,000 helper tokens (posting 154,000, who reads what 297,000, the app's data 255,000, the tab 230,000, hosts 324,000, the event's page 258,000, the admin 190,000, leak review 139,000, its repairs 284,000, the script for the test server 127,000, joining and flows 121,000 counted, pictures of the tab 336,000, of the hosts 328,000), as the tool counted them.
- **Next:** piece 5b, tickets and the door (PM 19). See `STATUS.md`, "Current task", and `pm-17-handover.md` in the shared notes.
## 31 Dec 2026, PM 18 (piece 6: punch cards, sharing, the counter and notifications)

- **Merged:** [#339](https://github.com/MZYXPLX/caffe/pull/339): the wallet and the cards, sharing the punches of an order, the counter in the new look, the list of notifications, the question for them, no internet and loading, and the server for all of it. All flows passed on the last commit ([run 52876405651](https://github.com/MZYXPLX/caffe/actions/runs/52876405651)), with the app, database and admin checks.
- **Beside piece 5a,** which went to `main` first. Trying the join on a branch before that found five small conflicts early; the real join had none. Its new rule that dates are read in Lahore's time found three places here that read the phone's.
- **The second look paid off again:** a helper who had not built it found that a name in a shared punch told a person that somebody had hidden them, that a lost answer at the counter could leave the barista not knowing whether a drink was counted, and that a phone with a wrong clock gave codes nobody could scan. All are closed. Still open: see `STATUS.md`, "Known and left".
- **What the flows found in the app:** on a phone 640 high the line "Adds 2 punches" lay under the Add button, and the PIN pad covered the dots and the message about a wrong PIN.
- **The last looks** ([#355](https://github.com/MZYXPLX/caffe/pull/355)): about 100 pictures beside their boards. They found one more fault in the app: coming back to "Location is off" with the location on could close the page that a notification had just opened.
- **The preview page** opens one part by a link (`/preview?part=...`), so most flows take about half the time.
- **Lost time:** the internet dropped twice and stopped every helper; nothing was lost.
- **Test database:** `20270128100000` to `20270128160000`; counts the same before and after; the whole loop (first scan, a share on the way, the free drink) tried with two invented people, 24 of 24 steps, rolled back.
- **Preview:** update group `ded7206d`, from `86598cf4`, with the last looks. Before it `adaf3552`, from `c1546c57`, right after the merge.
- **Cost:** about 2,980,000 helper tokens (counter 286,000, cards 349,000, server 238,000, sharing 311,000, notifications and states 277,000, names 272,000, app review and its repairs 183,000, flows 233,000, card pictures 277,000, counter pictures 263,000, last card looks 292,000), as the tool counted them.
- **Next:** piece 5b (tickets, the door, the ranking), then piece 7.

## 31 Dec 2026, PM 16 (piece 4: hangouts)

- **Merged:** [#334](https://github.com/MZYXPLX/caffe/pull/334), with the server [#331](https://github.com/MZYXPLX/caffe/pull/331), the app's data [#329](https://github.com/MZYXPLX/caffe/pull/329), starting one [#332](https://github.com/MZYXPLX/caffe/pull/332), the page and the chat [#330](https://github.com/MZYXPLX/caffe/pull/330), the tab and the form [#333](https://github.com/MZYXPLX/caffe/pull/333), the line above the map and Settings [#335](https://github.com/MZYXPLX/caffe/pull/335). All 31 flows passed at the first try on the last commit, with the app, database and admin checks. Repairs from the pictures: [#337](https://github.com/MZYXPLX/caffe/pull/337), [#338](https://github.com/MZYXPLX/caffe/pull/338) and [#340](https://github.com/MZYXPLX/caffe/pull/340) (four points Brainstorm found beside the boards).
- **The second look paid off again:** a helper who had not built the server found that friends of the starter could read which café a guest was at, that a block with a guest made the hangout vanish for that person, and that "the city" can mean one café. Another found twelve faults in the joined app. All are closed but one, a phone with a wrong clock (piece 7).
- **What the flows found in the app:** in the test build the clock went back after 5 pm, so nobody was out in the evening; and the banner "asks to join" lay over the start screen.
- **Lost time:** GitHub started none of our checks from about 17:00 to 19:40 UTC on 30 Dec, a fault on their side.
- **Test database:** `20270125100000` to `20270125130000`; counts the same before and after; start, ask, accept, chat and leave tried with three invented people, rolled back.
- **Preview:** update group `217dc8b0`, from `6f6bdc38`, with the repairs. Before it `7992c35f`, from `9049baec`, right after the merge.
- **iPhone:** the simulator, skipped since piece 3a, ran on `main`: 27 of 31 flows passed ([run 52839645206](https://github.com/MZYXPLX/caffe/actions/runs/52839645206)). Of the other four, 21, 27 and 29 passed in a second run with repairs and 26 failed ([run 52869919502](https://github.com/MZYXPLX/caffe/actions/runs/52869919502)). The branch `p4-iphone` went to piece 7 unmerged; the reasons are in `STATUS.md`.
- **Cost:** about 4,430,000 helper tokens (server 289,000, data 334,000, start 180,000, page and chat 302,000, tab and form 302,000, line and Settings 344,000, leak review 338,000, its repairs 254,000, joining 331,000, app review 188,000, its repairs 246,000, database tests 147,000, flows 207,000, pictures 697,000, iPhone 274,000), as the tool counted them.
- **Next:** pieces 5a and 6 run beside each other (PM 17 and PM 18). See `STATUS.md`, "Current task", and `pm-16-handover.md` in the shared notes.

## 30 Dec 2026, PM 15 (piece 3b: Home, Your page and Settings)

- **Merged:** the server ([#320](https://github.com/MZYXPLX/caffe/pull/320)), the screens ([#324](https://github.com/MZYXPLX/caffe/pull/324): Settings [#318](https://github.com/MZYXPLX/caffe/pull/318), pages [#321](https://github.com/MZYXPLX/caffe/pull/321), Home [#322](https://github.com/MZYXPLX/caffe/pull/322), joined [#323](https://github.com/MZYXPLX/caffe/pull/323), flows [#325](https://github.com/MZYXPLX/caffe/pull/325), looks [#326](https://github.com/MZYXPLX/caffe/pull/326) and [#327](https://github.com/MZYXPLX/caffe/pull/327)), and a check of the app's very first start ([#319](https://github.com/MZYXPLX/caffe/pull/319)). All 29 flows passed at the first try on the last commit; the first full run had five failures.
- **The second look paid off again:** a helper who had not built the server part found that numbers that move every day tell a friend that somebody was out yesterday, and that the hidden leaderboard let anybody watch a person's XP move at a scan. Both are closed.
- **What the flows found in the app:** on Android no photo could be dragged on Edit your page, and a punch card opened at its café offered the route instead of "Show my card".
- **What the pictures found:** words broken in the middle at the largest text, and on a short phone the choice of pile under the buttons.
- **Test database:** `20270124100000` to `20270124130000`; counts the same before and after; tried with two invented people, rolled back.
- **Preview:** update group `4c01a7ba`, from `1bd06241`.
- **Mind this:** two runs of `android-flows.yml` on one branch cancel each other, also a push during a run. Pictures get a branch of their own.
- **Cost:** about 2,500,000 helper tokens (server 293,000, leak review 330,000, Home 226,000, pages 209,000, Settings and first start 181,000, joining 353,000, flows 222,000, pictures of Home and Settings 353,000, of the pages 329,000), as the tool counted them.
- **Handover:** to a fresh PM for piece 4. See `STATUS.md`, "Current task", and `pm-15-handover.md` in the shared notes.

## 30 Dec 2026, PM 14 (piece 3a: check in and friends at a café)

- **Merged:** the server ([#308](https://github.com/MZYXPLX/caffe/pull/308)), the screens ([#313](https://github.com/MZYXPLX/caffe/pull/313): check in [#311](https://github.com/MZYXPLX/caffe/pull/311), Friends and Messages [#309](https://github.com/MZYXPLX/caffe/pull/309), [#310](https://github.com/MZYXPLX/caffe/pull/310)), the six fixes of piece 2 ([#306](https://github.com/MZYXPLX/caffe/pull/306)), and the steady tap-through ([#312](https://github.com/MZYXPLX/caffe/pull/312)). All 26 flows passed; flow 25 at its second run, after it learned to scroll past "Omar is here".
- **A second look before the merge paid off:** a helper who had not built it found that a review gave the exact time and that the map's numbers moved when one person arrived. Both are closed, and test 222 now asks every function open to the app's roles before and after a check-in with "Not now".
- **Why flows failed now and then:** Android's opening animation could get stuck at the first start, and every tap of Maestro then took 10 seconds. It became more frequent when the app began to open on the map.
- **Test database:** `20270123100000` to `20270123130000`; counts the same before and after; tried with two invented accounts, rolled back.
- **After it:** the chat keeps its place ([#314](https://github.com/MZYXPLX/caffe/pull/314)) and a quicker first start ([#316](https://github.com/MZYXPLX/caffe/pull/316)). The cause of the slow start was not the number of drawings, as #312 guessed, but the graphics chip preparing for each kind of shape; measuring first showed it.
- **Preview:** update group `f53093b6`, with those two. Before it `5fc10152`, piece 3a, and `a808b80e`, the six fixes.
- **Cost:** about 1,670,000 helper tokens (server 316,000, review and corrections 281,000, Friends and Messages 283,000, check in screens 148,000, steady tests 156,000, six fixes 192,000, chat and first start 292,000), as the tool counted them.
- **Handover:** to a fresh PM for piece 3b. See `STATUS.md`, "Current task", and `pm-14-handover.md` in the shared notes.

## 30 Dec 2026, PM 14 (piece 2: the screens)

- **Merged:** [PR #305](https://github.com/MZYXPLX/caffe/pull/305), with the base ([#300](https://github.com/MZYXPLX/caffe/pull/300)), the café's sheet and page ([#301](https://github.com/MZYXPLX/caffe/pull/301)), the map ([#302](https://github.com/MZYXPLX/caffe/pull/302)), list and search ([#303](https://github.com/MZYXPLX/caffe/pull/303)) and the joining of all ([#304](https://github.com/MZYXPLX/caffe/pull/304)); and the admin's tour in a browser ([#298](https://github.com/MZYXPLX/caffe/pull/298)). All flows passed; "14-person-page" at its second try (it missed the 5 second Undo bar, a screen this piece does not change).
- **Looked at:** the new screens on the emulator, beside their boards, at normal and largest text. The boards stay private, so the pictures are not here.
- **Test database:** `20270122100000`; four sample cafés without visits lost their card so that asking can be tried.
- **Preview:** update group `20df4ded`, from `e92f6fd5`.
- **Cost:** about 956,000 helper tokens (base 83,000, map 210,000, café 255,000, list and search 179,000, joining 110,000, admin tour 119,000), as the tool counted them.
- **Next:** piece 3a. See `STATUS.md`, "Current task".

## 29 Dec 2026, PM 14 (piece 2: the server part)

- **Merged:** the punch card switch ([PR #293](https://github.com/MZYXPLX/caffe/pull/293)), asking for a card and giving one ([PR #295](https://github.com/MZYXPLX/caffe/pull/295)), search, areas, visits and missing cafés ([PR #296](https://github.com/MZYXPLX/caffe/pull/296)), and the map that could lose its front café after a filter ([PR #294](https://github.com/MZYXPLX/caffe/pull/294)). Every one passed its checks and all Android flows. [PR #285](https://github.com/MZYXPLX/caffe/pull/285), the store release guide, was merged by Brainstorm on the owner's word.
- **Test database:** eight migrations, `20270119100000` to `20270121140000`. Checked before and after: 43 cafés, all with a card, and the same visits, punches, people, events and reviews.
- **Preview:** update group `25817f7f`, from `9a0aa377`. Little to see yet: the map's data and its front café.
- **Changed by Brainstorm:** the screens no longer wait for Design's pull request, the pieces follow each other without the owner in between, and small choices go on one list in `STATUS.md` for the owner's final review.
- **Cost:** about 610,000 helper tokens (switch 103,000, card requests 309,000, search 116,000, map 114,000), as the tool counted them.
- **Next:** the screens of piece 2. See `STATUS.md`, "Current task".

## 29 Dec 2026, PM 13 (handover before piece 2)

- **Brainstorm accepted piece 1** and sent piece 2, the server part first. PM 13 hands over instead of starting it: its steps had grown to about 246,000 tokens each.
- **Written down for the next PM:** the order of the jobs, what does not fit yet, and which notifications the server lacks. Three points corrected in `LAUNCH-FLOWS.md`: the ticket is not in the wallet, the café's name and handle open the full page, the missing notifications.
- **Still with the owner:** the test of the video, whether the first notification showed, and their own yes for `CLAUDE.md`, `spec/index.html` and [PR #285](https://github.com/MZYXPLX/caffe/pull/285).
- **Next:** see `STATUS.md`, "Start here".

## 29 Dec 2026, PM 13 (piece 1: what was broken)

- **Merged:** the verification video ([PR #288](https://github.com/MZYXPLX/caffe/pull/288)), the way out of counter mode ([PR #287](https://github.com/MZYXPLX/caffe/pull/287)), the cut-off button with flows 08 and 09 and notifications in the Android test app ([PR #275](https://github.com/MZYXPLX/caffe/pull/275)).
- **The video's cause was not the first suspect.** Skia's video player is left out of an app made for Android 7 and up, and asking for it closed the app after every filming. Found by running the real camera code on GitHub's emulator; no flow uses it.
- **Test database:** `20270118100000_counter_off.sql` and `20270118110000_owner_pin_known.sql`. The first real notification was sent and Firebase accepted it.
- **Found at the end:** the owner has no PIN, so the way out would have refused them. Manage café now says "You have no PIN yet" above the code ([PR #290](https://github.com/MZYXPLX/caffe/pull/290)).
- **On the owner's phone:** update group `c02d29df`. No new build. About 740,000 helper tokens (video 322,000, counter 314,000, notifications 106,000).
- **Left:** the owner's test of the video, and their word on whether the notification came. Then piece 2, when it is sent.

## 29 Dec 2026, PM 12 (the launch flows read; handover)

- **Merged after the entry below:** [PR #284](https://github.com/MZYXPLX/caffe/pull/284), the removals.
- **The owner approved the launch screens** and has the rest built one piece at a time (D151). PM 12 read every flow against the code; the clashes are settled in `LAUNCH-FLOWS.md` and D152 to D155. One is open with the owner: how many drinks get double punches.
- **Into the repo:** the flows, the decisions behind them, the owner's findings and the final polish list. [PR #280](https://github.com/MZYXPLX/caffe/pull/280) is closed; a newer update replaced it.
- **Handed over** because this session's steps had grown to about 312,000 tokens each.
- **Next:** piece 1. See `STATUS.md`, "Current task".

## 26 Dec 2026, PM 12 (the owner's launch changes; the removals)

- **The hold on merging is lifted.** Merged on the owner's word: [PR #272](https://github.com/MZYXPLX/caffe/pull/272), [#273](https://github.com/MZYXPLX/caffe/pull/273), [#277](https://github.com/MZYXPLX/caffe/pull/277) and [#278](https://github.com/MZYXPLX/caffe/pull/278).
- **The launch changes** are recorded as D144 to D150. What the code says about each is in `LAUNCH-CHANGES.md`, with seven questions the owner has not answered.
- **The removals, asked for first:** one-time cards and the barista's event screens out, the Leaderboard and XP hidden ([PR #284](https://github.com/MZYXPLX/caffe/pull/284), which joins #282 and #283). All flows pass. On the test database, and on the owner's phone as update group `ff19df82`, with the notifications switch of [PR #275](https://github.com/MZYXPLX/caffe/pull/275) on.
- **Next:** see `STATUS.md`, "Start here".

## 25 Dec 2026, PM 12 (the app matched to the owner's design changes)

- **Built by two helpers, nothing merged:** [PR #277](https://github.com/MZYXPLX/caffe/pull/277) (deleting an account, Profile, Help, the counter phone) and [PR #278](https://github.com/MZYXPLX/caffe/pull/278) (the logo on Explore, sign-in and the opening screen), 25 of 25 flows each; [PR #279](https://github.com/MZYXPLX/caffe/pull/279) (the phone's own first picture) waits for the next build. About 405,000 helper tokens.
- **On the owner's phone, on their word:** an update of the two joined with the notifications switch ([PR #280](https://github.com/MZYXPLX/caffe/pull/280), update group `e98bdde9`). In that joined version flows 08 and 09 stop at the question about notifications; the other 23 pass.
- **Seen only on a computer and an emulator:** the real Google sheet, smoothness and the opening screen on a real phone are for the owner to judge.
- **Next:** see `STATUS.md`, "Start here".

## 25 Dec 2026, PM 11 (the new test app, first real sign-in, tidying; handover)

- **Tests on the audit version `24d02e98`:** 25 of 25 flows on Android, none at a second try; 25 of 25 on a simulated iPhone, over several runs because GitHub had few Macs free.
- **The new test app** (EAS build `6bde56e1`) is on the owner's phone. The first real Google sign-in worked, and the server's sign-up check ran with it. The owner did Firebase and Supabase C1 to C7; their account is the owner of one sample café and a reviewer.
- **Notifications** are on in that app by an update from [PR #275](https://github.com/MZYXPLX/caffe/pull/275), not merged. No real one has been sent yet.
- **Tidied, on the owner's word:** 65 stale branches on GitHub, 221 on the laptop and 137 helpers' folders deleted, after looking at what each held. [PR #274](https://github.com/MZYXPLX/caffe/pull/274) merged (records only).
- **Next:** see `STATUS.md`, "Start here".

## 24 Dec 2026, PM 11 (day: speed, load, iPhone and pictures; ready for the owner's audit)

- **Merged:** the iPhone's back swipe, keyboard and sheets (#258, #267), production plan and check (#262), limits in plain words (#263), the reviewers' set (#265), the load test and its corrections (#266), speed on a cheap phone (#261), `expo-image` (#268), people's pictures in memory only (#269), the chat that stays at the newest message (#270).
- **Test database:** up to `20270116100000`. The answers of the changed functions were compared before and after, over 23,000 of them, and were the same.
- **Found on the way:** opening Home would have taken up to 10 seconds with 300 people in a minute; in a test with 100 faces, 184 picture files stayed on the phone after closing the app; in a chat, closing the keyboard could move the list away from the newest message.
- **Next:** the owner's audit, then the new test app as soon as the Firebase file is there. See `STATUS.md`.

## 24 Dec 2026, PM 11 (night and morning: all Android code of jobs 1 to 13 on main)

- **Merged:** paid event screens (#249), chat and hangouts (#252, with #240), the last native parts (#251), the security review (#254), friend links that ask and reports of communities and events (#256), hangout screens as on their boards (#257), communities on real data (#259), the iPhone's sentences (#260), ten minutes for each flow (#255).
- **Test database:** up to `20270115120000`, and `chat-photo`, `payment-proof` and `community-photo` deployed. Every count was the same before and after each push.
- **Found on the way:** the grey outlines never showed on a phone with animations switched off; the chat moved by the keyboard's height after it had been open once; a friend's link added somebody without asking; the page with the terms could be left without accepting them.
- **iPhone:** the app builds and starts on a simulator for the first time. The back swipe and the keyboard needed corrections (#258, running).
- **Next:** see `STATUS.md`. The new test app waits for the owner's Firebase file.

## 24 Dec 2026, helper (the review of the whole server before launch)

- **Done, on `security-review`:** the last version of every function people can call, with the checks they use, every table and storage rule and every edge function was read, and the admin's sign-in and actions and the app's links and stored secrets. Migration `20270113100000_security_review.sql` closes gaps in who reads visits and organisers, keeps the test login away from checking people, keeps sign-ins with Google and Apple only, and sets limits a day. The size check of a picture reads one picture in a file.
- **Checked:** test 170 and the edge function tests, on GitHub. Two calls at the same moment are run by the older tests 114, 129 and 131 for shares, hangouts and printed cards; for the rest the locks and unique keys were read.
- **Left:** `chat-photo` and `payment-proof` need deploying again. What the owner sets before launch went to the PM.
## 24 Dec 2026, PM 11 (night of 23 to 24 Dec: the screens joined)

- **Merged:** the client ids and corrected set-up steps (#242), the logo (#241), paid events on the server (#234), checks once per change (#243), one shared test phone (#250), deleted accounts out of sight at once (#246), store listing drafts (#247), and in one joined version (#244) verification, events, friends, printed cards, the café owner's side and the word filter (#226, #230, #237, #238, #245, #248). 21 of 21 flows and every check passed on `9570f54`.
- **Test database:** 14 migrations more, up to `20270112100000`, and the function `payment-proof`. Every count was the same before and after; no open table, no private function a stranger can call.
- **Why the flows kept stopping:** GitHub keeps 10 GB, one prepared phone is 4.3 GB, and each pull request kept its own. Only `main` keeps it now. A pull request that clashes with `main` gets no checks at all, which must never count as green.
- **Found on the way:** a perk that failed to save could never be set again; only the first of two event requests could be opened; the verification video could hang on "Getting ready"; a rare crash at start on Android 14 (see Known issues in `STATUS.md`).
- **Running when this was written:** paid event screens (#249), chat (#240), hangouts, the last native parts, the security review.
- **Waits for the owner:** Firebase (morning of 24 Dec), then the new test app.

## 23 Dec 2026: who sees an event, women-only events and walk-ins (branch `job7-events-app`)
## 24 Dec 2026, helper (friends and shared punches, joined with main)

- **Done:** `main` merged into `job10-friends-app`. A friend's link opened while signed out goes through sign-in as the team's links do. Each page has its outline. Of friends and shares the phone keeps only the lines of a card's history, removed at sign-out; whether an order can still be shared is never shown without internet. After somebody scans your code the list behind it is read again. The spare link `/go/friend/` is gone: the build takes `/f/` itself.
- **Checked:** see pull request 230 for the checks and the flows. Nothing was seen on a phone, and no two phones have scanned each other.
- **Left:** hidden in the first version, as the other people features are. The website has no page under `/f/` for people without the app.

## 23 Dec 2026, helper (friends and shared punches, the app)

- **Done:** branch `job10-friends-app`, on `job4-foundation` and `job10-friends-server`. Friends from Profile (my code, scan, list, remove), a friend's code as a link, sharing an order's punches from the check-in success screen and the card, and where punches came from in the card's history. Live source, simulated source with a scan for one phone, boards under "Friends" and "Share punches" on `/preview`, flow `e2e/flows/16-friends.yaml`.
- **Checked:** type check, lint and the tests it touches. The flow has not run yet, and nothing was seen on a phone.
- **Left:** links to `/f/` do not open the app yet, because the build only takes `/c` and `/go`. All of it is hidden in the first version, as the other people features are.

## 23 Dec 2026, helper (one new build for sign-in, pushes, verification and chat)

- **Done:** branch `job4-foundation`. New app ids (`app.thecommotion`, `.staging`, `.dev`), the iPhone half of the config, EAS profiles for both platforms, preview updates to both platforms, and every native package the coming jobs need, with no screens. What is in the build is in `docs/contracts/native.md`.
- **Checked by:** the Android APK job and a new iPhone simulator workflow that also runs the tap-through. Results are in the pull request.
- **Do not merge until the PM says so:** the installed test app gets no preview updates after it.
- **Needed before the build:** the Google client ids, `google-services.json` and real app icons (`docs/PREVIEWS.md`, "Before a build").
## 23 Dec 2026, helper (printed one-time cards, the screens)

- **Done, on `job13-cards-app`:** the counter's scanner tells a printed card from a customer's pass by itself. Scan, set the drinks, switch on; switch off and on again the same day; a "Printed cards" list with undo for 10 minutes. The customer opens the card's link or scans it from Wallet and gets the usual success, and the history says "from a printed card". Every refusal in plain words, both sides on one phone in the simulated world, boards on `/preview` (16.20 to 16.24, 9.10 to 9.13) and the flow `18-printed-card`.
- **Not checked:** nothing was seen on a phone, and no real camera has read a printed card.
- **Links:** `src/app/c/[code].tsx` is the printed card now. Job 3 moved the community invite to `/i/`, and a card's link opened while signed out goes through its sign-in.
- **After the pause:** merged with `main`. On the scanner the undo of the last punch now sits above "Printed cards": below it, it fell off a small phone's screen (flow 07 found this).
- **Table code:** the admin no longer prints a code for tables with the café's name; job 9's print in `web/print/` works in every café. The one-time cards stay, and have no icon beside the code. A drawn sheet was read by two readers: jsQR read 48 of 48 codes, ZXing 46; the two it missed it also missed without the card around them.
## 24 Dec 2026: the chosen logo brought into the app (branch `logo-into-app`)

- Done: merged `claude/commotion-logo-design-78d479` into a branch from `main`. All seven pictures in `app/assets/` are the chosen logo, including the notification icon (the mark replaces the cup from the sign-in job). The logo decision is D137, since `main` uses D135 and D136.
- Left out: the branch's `design/logo/` row in the table in `CLAUDE.md`, which a helper does not edit. The PM can add it.
- Left: check on the built app how the icon, splash and notification icon look; check the mark against registered logos before launch.
## 23 Dec 2026, helper (job 8: paid events, the server)

- **Done:** branch `job8-paid-events-server` (234): migrations `20270105100000` to `20270105190000`, the edge function `payment-proof`, the admin page Paid events and the page of a reported payment, `docs/contracts/paid-events.md`. An allowed organiser sets a price, a refund rule and where to pay; a place is held for 24 hours, or 10 minutes while the event is on, while the person pays outside the app and sends a picture; three unpaid places at once at most; the host answers; refunds are written down by both sides. Commotion never holds money. The data export has a person's payments.
- **Tests:** 141 to 146 and the function's own. They found two faults: the waitlist's loop broke "Going" for every event, and a cancelled event told people with a held place twice. Tests 20, 22, 23, 24, 28, 31 and 35 no longer depend on whether a scheduled job runs in the middle of them.
- **Not checked:** nothing on a hosted project, on a phone or in a browser, and no real picture through the function.
- **Left:** the app's screens; the notice kind `payment` and the screens `payment` and `eventPayments` in the app's push code; deploying `payment-proof` (`supabase/README.md`, "Paid events"); a lawyer's look at the points in the pull request.

## 23 Dec 2026, helper (job 3, fourth helper: checks read, and what the verification offer sees)

- **Done:** branch `job3-signin-app`, pull request 229. The hidden test login now compares the review database's host with production's, so a trailing slash or a capital letter cannot let production through. New tests follow every path the root layout sees after the buttons: Home never comes up between signing in, the name and a link, which the offer in 226 depends on.
- **Outlines:** merged with the loading outlines from `main`. The pages of this job that wait have their own: a one-time link, the owner's counter phone, Add another sign-in and the last step of Delete account. The profile's outline shows the sign-ins too. The counter set-up reads nothing any more, so its outline and the one of the owner's check on the counter phone are gone.
- **Flows:** the first run on GitHub passed 12 of 15. The three red ones were not faults of the app. 06 tapped the line that says who is on the phone, which read the same as the button; the preview page now adds "no number" to it. 11 signed in with the Apple account that Ayesha had added a minute earlier, so it rightly opened hers; the flow starts a new world first. 15 signed the owner out with her own page open, which rightly asks for a sign-in; the flow leaves that page first.
- **Left:** nothing was seen on a phone and no real Google or Apple sign-in has happened. The results of the checks and of each flow are in the pull request.

## 23 Dec 2026, helper (job 3, third helper: the last red test, and ready to join the verification screens)

- **Done:** branch `job3-signin-app`, pull request 229. The one red test was wrong, not the app: the invite reads again by itself when the connection is back, so "Try again" was already gone. Two tests replace it, one for each way back. A `/go/` link counts as a link through sign-in, like the other four.
- **Changed:** the season result's list of screens it waits on is back to one line, and web links are left out through `isLinkPath` instead. The verification branch (226) adds `/verify` to that same line, so the two now join without a clash there.
- **Left:** six other files still clash with 226 when the two are joined (imports, the generated database types, two tests and two flows); how to settle each is in the pull request. Real Google and Apple keys, a real phone and the review database's two values are still open. Nothing was run on this laptop: checks and flows are read from GitHub.

## 23 Dec 2026, helper (job 3 taken over: links kept through sign-in)

- **Done:** branch `job3-signin-app`, pull request 229. The earlier helper's last commit is pushed: an invite that no longer works says so, and all four kinds of web link (`/c/`, `/f/`, `/i/`, `/l/`) are kept through signing in. The foundation branch is merged in again; the flows use its keyboard step, which also works on an iPhone.
- **Changed:** sign-in no longer opens `/verify` itself. The verification screens offer the check themselves over the screen a new person came to, so opening it here as well would have shown it twice and lost the way back to a link (`app/src/lib/afterSignIn.ts`).
- **Left:** as in the entry below. Nothing was run on this laptop: lint, type check and tests are read from CI.

## 23 Dec 2026, helper (job 3: the app half of Google and Apple sign-in)

- **Done:** branch `job3-signin-app`. The two buttons on both platforms in place of the number and the code, the terms and the name after them, "Add another sign-in", deleting with a fresh sign-in in the app and on `web/delete-account`, one-time links (`/l/<code>`, or typed in Profile), community invites on `/i/<code>`, the counter phone set up with a short code from Manage café, and the hidden test login. The number and code screens and "Add a customer" are still in the repo behind `app/src/lib/phoneCodes.ts`. The simulated world has a Google and an Apple button that need no account.
- **Worth knowing:** every phone is registered at sign-in now, an owner's too, or no push would reach them.
- **Left:** the client ids and the review database's two values (pull request). Nothing was tried with real Google or Apple keys, and the tap-through flows were rewritten but not run.

## 23 Dec 2026, helper (one new build for sign-in, pushes, verification and chat)

- Done: the app side of `docs/contracts/events-access.md`. Somebody who is not verified reads an event's title, community, day and area, with "Verify to see where"; no times or cafés are kept on the phone; women-only events; approval and walk-ins when proposing; a warning when the words name the café; "Walk in" on the café's page and the event; the organiser's notice; "Not on the list" at the counter. The simulated world plays all of it: boards A1 to A15 and "How you stand" on the preview page. New flow `19-event-access`.
- Left: nobody has seen it on a phone. The server side is on `job7-events-server`.
- Results of the checks are on the pull request.
- **Done:** branch `job4-foundation`. New app ids (`app.thecommotion`, `.staging`, `.dev`), the iPhone half of the config, EAS profiles for both platforms, preview updates to both platforms, and every native package the coming jobs need, with no screens. What is in the build is in `docs/contracts/native.md`.
- **Checked by:** the Android APK job and a new iPhone simulator workflow that also runs the tap-through. Results are in the pull request.
- **Do not merge until the PM says so:** the installed test app gets no preview updates after it.
- **Needed before the build:** the Google client ids, `google-services.json` and real app icons (`docs/PREVIEWS.md`, "Before a build").
## 23 Dec 2026, helper (one-time cards, the server and the print sheets)

- **Done:** branch `job13-cards-server`. Printed cards for bills paid at the table: a barista switches one on, a customer scans it once, that day. Tables, the counter's and the customer's functions, the team's batches, tests 130 to 132, and in the admin a batch, its A4 sheet, withdrawing one, and the plain code for tables and the counter. Contract: `docs/contracts/one-time-cards.md`.
- **How it is recorded:** through `private.record_visit_core`, called as it is, with a new `visits.method`, `card`. `staff_undo_visit` works unchanged.
- **Left:** the counter and customer screens, the web page and app link for `/c/<code>`, and `/get`.
- **To choose:** in the pull request (thrown away after one day, no attendance, three cards in a week for the flag, an hour at least).
## 23 Dec 2026, helper (an outline for each screen)

- **Done:** branch `job2-skeletons`, stacked on `job2-speed`. Every screen that waits for data has its own grey outline instead of one shared list: it shows after 150 ms, is drawn from the screen's own styles, and is heard once. How to make one is in `docs/contracts/outlines.md`.
- **To look at it:** on `/preview`, "Outlines while a screen loads" has every screen as its outline and loaded.
- **The rule:** a new page goes in `app/src/components/outlines/registry.tsx`, with its outline or the reason it needs none, or a test fails.
- **New for tests only:** `yoga-layout`, to compare where an outline and its screen land at 360 wide and at 200% text.
- **Found by measuring:** lines came out 0 high beside a baseline, a page longer than the phone squeezed its lines, and all reviews, search, the pass, the profile and one challenge moved as they loaded. Fixed, and so are the names on the community board at 200% text, which had no height.
- **Left:** the steps of signing in keep their spinner until the sign-in job draws theirs. Nobody has looked at the outlines on a phone. What a person or an event may or may not have (a perk, a community you share, a long name) still moves what is under it.

## 23 Dec 2026, helper (the server jobs as one: the chat, the events and the hangouts in)

- **Done:** `server-joined` also holds the chat (225), the events (228) and the hangouts (233), and with the events the speed job (224), which they were built on. The seven alone are green at `cecd3ac`. Migration `20270104110000`: the data export has the person's chats, and gives an event's title as the person may read it. Migration `20270104120000`: a person can no longer read the internal key of their notices, which held the café of an event for an organiser who is not verified. Migration `20270104130000`: the export has the person's hangouts. Migration `20270104140000`: the number going, the places left and the perk of an event are for the server's functions only; the export says of an event that is not available any more only that the person answered one, and when; the counter does not name an event for women over somebody who is not on its list, and says "Not on the list". The app knows the notice kind `hangout`, and a kind it does not know shows its words and opens nothing. The flows bring the test menu's buttons to the middle before a tap. Tests 111 and 140 follow the events' rules.
- **Worth knowing:** twelve functions and one constraint are defined by two or more of the new migrations; the list, and what each last version holds, is in the pull request. The chat's and the events' 13 migrations were read line by line; the hangouts' four were checked where they meet the others. A new column on `public.notifications` is not readable by the app until it is granted.
- **Left:** on no hosted database. The steps for the test database and what the owner sets in Supabase are in the pull request.

## 23 Dec 2026, helper (the server jobs as one)

- **Done:** branch `server-joined`: 215, 216, 217, 219, 221, 222 and 223 on top of `job1-joined`. Migration `20270104100000` and test 140 close what the jobs left between them: the data export has verification, friends, terms and sign-ins; the Team page takes somebody off the team or off the verifications and keeps who did it; an account with only a friend's punches keeps the café's figures when it is erased; a push says nothing about a verification.
- **Worth knowing:** `docs/contracts/README.md` lists the contracts and every error code. The long test of shared punches (112) runs 30 seeds, one of 400 steps and the others of 120, and names the seed that fails. They all passed with a fault still there: an order shared twice with a friend who had collected the newer of two rewards left them punches after its undo. `staff_undo_visit` is corrected, with that case and 100 seeds of it in the same test. Test 140 also checks every table for row level security, every function for a fixed `search_path`, and the list of what somebody signed out can call.
- **Left:** the migrations are on no hosted database. The order of steps and the findings of the review are in the pull request.

## 23 Dec 2026, helper (job 3: the admin's half of Google sign-in)

- **Done:** branch `job3-signin-admin`, on top of `job3-signin-server`. The team signs in to the admin with Google, everybody else is signed out with a reason, and one-time links for owners, organisers, co-hosts and the team take the place of phone numbers. A new page, Team. Banned and deleted accounts are marked in the staff and organiser lists. The phone code form stays, shown only while the server's switch is on.
- **Worth knowing:** the first member of the team comes from one line of SQL, see "The first member of the team" in `admin/README.md`, which also lists the addresses Google and Supabase need.
- **Left:** a try with real Google keys and a database that has the migrations.

## 23 Dec 2026, helper (job 3: the server half of Google and Apple sign-in)

- **Done:** branch `job3-signin-server`. The contract is `docs/contracts/sign-in.md`. Migrations `20261227100000` to `20261227150000`, tests 80 to 85, and an edge function `delete-account` that also ends the link with Apple. The terms with 18 or over, one-time links for owners, baristas, organisers, co-hosts and the team, a code that sets up the counter phone, deletion by a fresh Google or Apple sign-in, phone codes behind one switch, and test logins that never reach the team.
- **Worth knowing:** adding a second sign-in looks like a fresh sign-in in Supabase's token, so one that was added less than a day ago does not count for deleting. Built on the erase and ban branch: `delete_my_account` is `private.require_fresh_sign_in()` and then its `private.archive_account`.
- **Left:** the app and admin screens, the web page, and the owner's keys (`supabase/README.md`, "What the owner enters"). Nothing was tried against real Google or Apple keys, and the migrations are on no hosted database.
## 23 Dec 2026, helper (job 12: hangouts, server)

- **Done:** the server half of hangouts, on branch `job12-hangouts-server`, which stands on `job11-chat-server` with `job6-verification-server` merged in. Contract: `docs/contracts/hangouts.md`. Starting, changing and cancelling; asking, answering, removing and leaving; the place as a secret of the server; women-only; blocks, suspensions, bans, lost verification and deleted accounts; the group chat; notices; reports, and "End hangout" on the team's People reports page.
- **Checked:** pgTAP tests 125 to 129 in CI, with two sessions at once for the last place. Not checked: any of it on a phone, because the screens are not built.
- **Left:** the app's screens; `private.my_hangouts_data` into `my_data()`; the notice kind `hangout` and its two screens in the app's push code. The choices the owner can change are in the pull request.

## 23 Dec 2026, helper (job 11: chat, server)

- **Done:** the server half of the chat (D129), on branch `job11-chat-server`, which stands on `job10-friends-server` with `job5-pushes` merged in. Contract: `docs/contracts/chat.md`. One to one between friends and groups for the hangouts job; messages, photos, answers, reactions, sent, delivered and read with a switch, typing, unread counts, mute, deleting, paging, limits; one push per chat without words. Live over one private line for each person, sent by the database without any text. An edge function takes the hidden details out of every photo. Reports copy the message and up to 5 around it; the team opens the copy, which is logged, and nothing else. The admin page People reports shows it.
- **Fixed after:** a reported photo, in a chat and on a person's page, shows again only when the team dismisses the report. Before, suspending or banning somebody over it brought it back (`private.photo_held`, replaced in `20270101160000_reported_photos.sql`).
- **Checked:** pgTAP tests 120 to 124 and the function's tests in CI. Not checked: Realtime between two real phones, and the photo function on the hosted project.
- **Left:** the chat screens; `private.my_chat_data` into `my_data()`; the kind `message` in the app's push code; deploying `chat-photo` and switching off public access in Realtime (`supabase/README.md`, "Chat").

## 23 Dec 2026, helper (friends and shared punches, the server)

- **Done:** branch `job10-friends-server`, migrations `20261231100000` to `20261231140000`, tests 110 to 114, contract `docs/contracts/friends.md`. Friends by a code that lasts 5 minutes, with limits on wrong tries and new friends; sharing an order's punches with friends, with a preview that names the reward that goes away; the barista's undo takes shared punches back; three new flags for the team, with their words in the admin.
- **Checked:** a test that runs 400 random visits, shares, undos and redeems and counts every punch after each, and one that runs pairs of them at once in two sessions (`dblink`), which is the first test here of a lock.
- **Worth knowing:** the migrations and pgTAP also run in PGlite, a Postgres inside Node, on a machine where local Supabase does not start: stubs for `auth` and `cron`, and the real PostGIS and pgTAP. A file takes a few seconds.
- **Left:** the app's screens; `private.my_friends_data` has to be added to `my_data()`; the pages under `/f/` on the domain.

## 23 Dec 2026, helper (job 5: real pushes)

- **Done:** branch `job5-pushes`. Every notification also goes into an outbox, and the new edge function `send-pushes` carries it to Expo: urgent kinds within seconds of the commit, the rest at the next minute. Migrations `20261228100000` and `20261228110000`, tests 90 to 92. The app gives the server its token, shows a push that arrives while it is open as a banner, opens the right screen on a tap, and leaves nothing behind at sign-out. How another job adds a kind: `docs/contracts/pushes.md`.
- **Words:** a push never says where an event is or repeats what somebody wrote. The list keeps the whole of it, but a new event there now names its neighbourhood, not its café.
- **Left:** `PUSHES_WORK` is still false. It needs remote notifications in `app.config.ts`, the Firebase and Apple keys, the set-up steps in `supabase/README.md` ("Pushes"), and a real push on both phones. Only tried against a stand-in for Expo.
- **Worth knowing:** an owner's phone gets a token only once it shows a code or they tap Turn on notifications, because a phone an owner signs in on may be the counter.

- **Android tap-through:** 14 of 14 flows pass on GitHub with the new id and packages. **iPhone:** waits until the Android version is merged. The simulator app compiled once; whether each package answers, and the flows, are not proven.
- **Next:** the PM's steps for the first Android build are in `docs/PREVIEWS.md`, "The first Android build with the new id, in order".
## 23 Dec 2026, helper (deleted accounts erased after 30 days, and bans)

- **Done:** branch `job1-erase`. Two new nightly steps erase accounts deleted 30 days ago and their photos; only nameless visits, punches, rewards and attendance stay. The team can ban a person from the People reports page; after the erase only a keyed hash of their sign-in stays. The app, the web page and the docs say it. Contract: `docs/contracts/erase-and-ban.md`.
- **For the sign-in job:** `private.is_banned_identity` before an account is made, and `private.archive_account` as the new body of `delete_my_account` after its own check.
- **Needed on each hosted project:** the vault secrets `project_url` and `service_role_key`, or photos wait (`supabase/README.md`).
- **Not checked:** deleting a real file through the storage service, and a banned token against the real API. Both need a hosted project.
## 23 Dec 2026, helper (job 7, follow-up: a neighbourhood with one café)

- **Done:** on `job7-events-server`. Where a neighbourhood has fewer than two live cafés, somebody who may not see the café reads the city instead: `private.area_tells` decides, `private.shown_area` and `private.gives_away` use it, in every event function, notice and announcement. Every refusal for an event that is not there or not available now has the same words, `owner_event_perk` and `owner_set_event_perk` too.
- **Tests:** 26 (the perk), 104 (one café, two, a second that is a draft, on hold or in another city), 106 (a walk-in at a women-only event, and every function that takes an event's id against one that is not there), 107 (the scan), 108 (notices and pushes).
- **Left:** `my_data` still gives event titles as written (it belongs to `server-joined`). A notice keeps the words it was written with when a café leaves later.

## 23 Dec 2026, helper (job 7: who sees an event and who may come, the server)

- **Done:** branch `job7-events-server`. The contract `docs/contracts/events-access.md`, migrations `20261230100000` to `20261230150000`, tests 104 to 109. The server says where an event is to verified people only. Women-only events do not exist for anybody else, "18 and over" is gone, walk-ins and approval are switches of their own, and the scan checks in only who may come.
- **Admin:** Verification has a list of verified people, where the team takes an approval back or corrects whether somebody is a woman, with a note.
- **For other jobs:** nobody but the team reads `events`, `event_rsvps` and `event_attendance` directly any more. Ask `private.event_access` and `private.may_attend`.
- **Not checked:** the admin page in a browser, and anything on a hosted project.
- **Left:** the app's screens: "Verify to see where", the walk-in button, approval and walk-ins when proposing, the warning about a café's name, and "Not on the list for this event" at the counter. Paid events are the next job.

## 23 Dec 2026, helper (job 6: verifying people, the server and the admin page)

- **Done:** branch `job6-verification-server`. The contract `docs/contracts/verification.md`, migrations `20261229100000` to `20261229140000`, tests 100 to 103, and the page Verification in the admin with a role of its own, the reviewer.
- **Files:** the video goes with the decision. The database keeps a list of what has to go, asks storage for it in the same transaction with the vault secrets of the erase job (PR 215), and a row leaves the list only when storage no longer has the file.
- **Not checked:** the admin page in a browser, and a real upload and a real delete in storage, which need a hosted project.
- **Left:** the app's screens, the set-up in `supabase/README.md` under "Verifying people", and `my_data()`, which should add `private.verification_data`. There is no button to take an approval back.

## 23 Dec 2026, helper (one-time cards, the server and the print sheets)

- **Done:** branch `job13-cards-server`. Printed cards for bills paid at the table: a barista switches one on, a customer scans it once, that day. Tables, the counter's and the customer's functions, the team's batches, tests 130 to 132, and in the admin a batch, its A4 sheet, withdrawing one, and the plain code for tables and the counter. Contract: `docs/contracts/one-time-cards.md`.
- **How it is recorded:** through `private.record_visit_core`, called as it is, with a new `visits.method`, `card`. `staff_undo_visit` works unchanged.
- **Left:** the counter and customer screens, the web page and app link for `/c/<code>`, and `/get`.
- **To choose:** in the pull request (thrown away after one day, no attendance, three cards in a week for the flag, an hour at least).

- **Done:** branch `job1-erase`. Two new nightly steps erase accounts deleted 30 days ago and their photos; only nameless visits, punches, rewards and attendance stay. The team can ban a person from the People reports page; after the erase only a keyed hash of their sign-in stays. The app, the web page and the docs say it. Contract: `docs/contracts/erase-and-ban.md`.
- **For the sign-in job:** `private.is_banned_identity` before an account is made, and `private.archive_account` as the new body of `delete_my_account` after its own check.
- **Needed on each hosted project:** the vault secrets `project_url` and `service_role_key`, or photos wait (`supabase/README.md`).
- **Not checked:** deleting a real file through the storage service, and a banned token against the real API. Both need a hosted project.
## 23 Dec 2026, helper (speed of screens, D122)

- **Done:** branch `job2-speed`. A screen shows its kept copy at once and refreshes quietly; a first open is a grey outline that says "Loading". Reads that waited for each other run together: Home, the wallet, communities, a café, a community and an event page each ask in one wave. The next tab's data is read once the current one has settled.
- **The rule:** `app/src/data/copies.ts` takes places left, who is going, an event's button, reward state, the tick and verification out of every copy by the name of the field. A read with a copy does not compile until each of those can be null, so a new screen cannot forget it.
- **Fixed on the way:** the copies of the person page stayed on the phone after signing out.
- **To look at it:** two boards on `/preview`, Connection "Slow" and "Slow, first open".
- **Left:** the server functions that would save more requests are listed in the pull request. No migration was written. Nobody has looked at it on a phone.

## 23 Dec 2026, helper (job 6: verifying people, the app)

- **Done:** branch `job6-verification-app`. The screen `/verify` with the offer, the picture, the private question, the live video with its turns, sending and the answers; one gate for other screens (`app/src/lib/verify/gate.ts`); a row on Profile; the offer once after signing in. 28 boards, V1 to V28 on `/preview`, as these screens are not on the design sheet. New flow `15-verify`.
- **Not tried on a phone:** filming while the phone reads the face, playing the video back, and which way an iPhone counts a turn. A test build shows the angle under the picture.
- **Next:** events and hangouts call the gate.

## 23 Dec 2026, helper (one new build for sign-in, pushes, verification and chat)

- **Done:** branch `job4-foundation`. New app ids (`app.thecommotion`, `.staging`, `.dev`), the iPhone half of the config, EAS profiles for both platforms, preview updates to both platforms, and every native package the coming jobs need, with no screens. What is in the build is in `docs/contracts/native.md`.
- **Checked by:** the Android APK job and a new iPhone simulator workflow that also runs the tap-through. Results are in the pull request.
- **Do not merge until the PM says so:** the installed test app gets no preview updates after it.
- **Needed before the build:** the Google client ids, `google-services.json` and real app icons (`docs/PREVIEWS.md`, "Before a build").
## 23 Dec 2026, helper (job 6: verifying people, the server and the admin page)

- **Done:** branch `job6-verification-server`. The contract `docs/contracts/verification.md`, migrations `20261229100000` to `20261229140000`, tests 100 to 103, and the page Verification in the admin with a role of its own, the reviewer.
- **Files:** the video goes with the decision. The database keeps a list of what has to go, asks storage for it in the same transaction with the vault secrets of the erase job (PR 215), and a row leaves the list only when storage no longer has the file.
- **Not checked:** the admin page in a browser, and a real upload and a real delete in storage, which need a hosted project.
- **Left:** the app's screens, the set-up in `supabase/README.md` under "Verifying people", and `my_data()`, which should add `private.verification_data`. There is no button to take an approval back.
## 23 Dec 2026, helper (set-up keys guide)

- **Done:** branch `setup-keys` adds `docs/SETUP-KEYS.md`: the owner's steps for Google sign-in keys and Firebase, with an outline for Android clients, Apple and Google Play.
- **Left:** detail part C; screen names to be confirmed on the owner's first run.

## 23 Dec 2026, helper of PM 11 (the owner's new direction in the records)

- Done: D119 to D134 in `DECISIONS.md`; the rules in `CLAUDE.md` and `spec/index.html`; the fourteen jobs in `MILESTONES.md`; `ACCOUNTS.md` rewritten without Meta, which is in `archive/meta-whatsapp-setup-2026-12.md`; `STATUS.md` for the jobs now running.
- Left: `docs/SETUP-KEYS.md` comes from another helper. The design sheet still draws phone sign-in. Clashes with older rules that the owner did not name are in the pull request.

## 23 Dec 2026, helper (three screen faults from the sweep on PR 207)

- **Done:** branch `job1-screens`. `components/ScreenScroll.tsx` is the scroll container of a whole screen: a strip of bg as tall as the top inset covers what slides behind the phone's clock. Every page that scrolled under the clock uses it, and a test fails if a new one does not. The café page, a card's page and the check-in success keep their picture whole at the top.
- **Also:** "Location is off" (5.9) puts Turn on under its words with large text, and the card stays clear of it; the leaderboard switch (11.2) gives each word its own width once text is larger than usual.
- **Worth knowing:** in the banner words stop growing at 150%, as the rest of the top of the map does. With the "Sample data" band on, the band stands behind the clock and the strip is not drawn.
- **Left:** a look on a phone. Nothing was looked at on a screen.

## 23 Dec 2026, helper (small screens, the largest text, and everything in one head)

- **Done:** branch `m13-small-screens` joins PR 201, 202, 205 and 206. The first version's screens were looked at 360 wide with the font at 200%, with a new script, `e2e/small-screens.mjs`. The web deletion page was looked at in Chrome against a stub, at 360 and 1280 wide.
- **Fixed:** on Android 14 and later every Lora section title lost the bottom of its g and y with large text (`app/src/lib/androidTextSize.ts`); the café sheet had no room for the café's name when you are there; broken or squeezed words on Home's challenge, Approve people, Propose an event and the Communities bar; wrapped report reasons and host cafés touched their lines; the success headline ran over the café. Web page: one focus ring, and a wrong code puts you back in the field.
- **Boards 10.3 and 10.4 (D117):** the first version already draws them without the tab bar. The whole app still shows it there, as it does on 10.1 and 10.2, where the wallet is still a tab.
- **Flows:** 14 of 14 passed at the first try on `27964b6` (2200 s with the build). Only documents changed after it.
- **Left, not fixed (building is paused, D118):** in PR 207.
- **Worth knowing:** `community_shown_members` in the last migration keeps both changes (hidden communities and blocked people); tests 52 and 62 cover them. Saving the emulator's snapshot timed out once, so its folder is set aside as `e2e-aside-20261223-pm`.

## 23 Dec 2026, helper (the account deletion web page, and the words after D114)

- **Done:** `web/delete-account/`: the page Google Play asks for, so a person can delete without the app (number, code, what goes, tick, delete, signed out, nothing stored), with its README and 8 `node --test` tests, not in CI. The app no longer says that deleting erases the data.
- **Left:** the owner fills the gaps (developer name, why the copy is kept, days of safety copies), copies `config.js` and puts the project URL in the CSP, and hosts it. Not tried against a real project or looked at in a browser; flow 11 not run.
- **Worth knowing:** based on `j3-community-requests-app`, so that one merges first.

## 23 Dec 2026, helper (M12: what was left of admin and trust)

- Done: branch `m12-trust`, stacked on `j3-community-requests-app`. The admin has a Flags page, hides and shows communities, undoes a decline for breaking the rules, says when a café has no owner, and sets a café's building, colour, short name, description and public number, which took SQL before. Migrations `20261225100000` to `20261225120000`, tests 50 to 52.
- New flags, looked for once a night, so a scan does no extra work: one barista and one customer on 5 of the last 7 days, late check-ins at an event, an organiser's colleagues at an event. At most 50 customers a day are added by number at one café; the counter phone says so.
- Hiding a community cancels its coming events in the same step.
- Left: photos and community marks (there is no file storage yet), and adding a person to the team, still need a developer. The migrations are on no hosted database. The admin pages were not looked at in a browser.

## 23 Dec 2026, helper (J5: the person page, the app)

- **Done:** boards 7.12 to 7.32 with the way in from Profile, and for D117 Block with People you blocked, and the terms with the 18 or over confirmation before a first photo (`useMeetingGate` in `components/people/MeetingGate.tsx`, ready for hangouts). Simulated and real data. All of it is left out of the first version. Boards for every state on `/preview`; flow `14-person-page.yaml` is new. The branch also holds `j5-people-server`.
- **Photos:** picked with the phone's own picker, cut to 4:5 and made 1080 by 1350 with Skia before they are sent. No new package and no new permission.
- **Checked:** type check, lint and tests in CI only. Not checked: flow 14 has never run, picking and cropping a real photo, dragging photos, or anything on a phone or a hosted database.
- **Left:** a tap-through run, the request behind a page (7.15) on the server with hangouts, and the owner's look. Differences from the boards are in the pull request.

## 23 Dec 2026, helper (J5: the person page and safety, server and admin)

- **Done:** branch `j5-people-server`: migrations `20261225200000` to `20261225230000`, tests 60 to 62, the admin's People reports page, and the contract `docs/contracts/people.md` for the app and for the hangouts server job. It has the person page, photos in a private bucket, terms with 18 or over, blocks, reports, suspension, a word filter, the data export and the archive.
- **Until hangouts exist** a page opens for nobody but its owner. The hangouts job replaces `private.hangout_tie` and `private.hangouts_been_to`, and pages open.
- **Chosen here:** photos are read through a storage policy with the page's own check; the owner of a photo held back after two reports is not told; the switch has a third value, `private`, that no board draws; notices about a removed photo have no target yet.
- **Left:** the app's screens, the migrations on `caffe-dev`, and the team's real word list, which must stay out of this repo. No local database was used: the tests ran in CI.

## 23 Dec 2026, helper (J3: asking for a community, the app)

- **Done:** boards 12.1 and 12.2 (the + and the line), 12.15 to 12.21, 13.1 (landing and "View all communities") and 13.13, on simulated and real data, in the first version too. The draft is kept on the phone. Boards for every state on `/preview`; flow `13-ask-community.yaml` is new. The branch also holds `j3-community-requests-server` and `d114-archive-account`; their migrations must be on a server before the + shows there.
- **Reads:** opening the Communities tab asks one thing more (`my_community_request`, beside the others). App start is unchanged: 13 and 26 requests.
- **Checked:** all thirteen flows passed on the joined head `e57bc30` (2401 s), with CI green, the archive test 46 included. Not checked: anything on a phone or against a hosted database.
- **Left:** the owner's look on the phone. Differences from the boards are in [PR #198](https://github.com/MZYXPLX/caffe/pull/198).

## 23 Dec 2026, helper (J3, asking for a community: server and admin)

- Done: branch `j3-community-requests-server`: `20261224170000_community_requests.sql` (send, see and withdraw a request; the team's queue, approve and decline; the two notices; requests in the data export), test 47, and the admin's Community requests page. The Communities rules in `CLAUDE.md` and `spec/index.html` have the owner's three answers of 23 Dec.
- Left: the app's screens (another branch), the migration on `caffe-dev`, and `private.community_requests` in the account archive of D114.
- Worth knowing: a declined notice opens a new target, `{screen: 'communityRequest'}`. No local database was used: the tests ran in CI.

## 23 Dec 2026, helper (D114: deleting an account archives it)

- Done: branch `d114-archive-account`. Migration `20261224160000`, tests `46_archive_account`; test 34 leaves the archive out of "nothing of them is left". What the app shows and asks is unchanged.
- Every row a deletion takes or rewrites is written to `private.archived_accounts` first, found from the foreign keys. `private.restore_account(id)` puts it back from the SQL editor, tells nobody, and lists what no longer fits. How to use it is in `supabase/README.md`.
- Not put back: open sign-ins and phone codes (the person signs in again), and a place at an event that has filled up since.
- Left: the migration is on no hosted database yet. The owner decides how long archives are kept, and whether the wording in the app and on the account deletion page changes; the sentences are listed in the pull request.

## 23 Dec 2026: PM 10, the wider first version merged

- **Done:** flow 08 run once more, unchanged, on the owner's word: passed (271 s). [PR #192](https://github.com/MZYXPLX/caffe/pull/192) merged as `dd7cd2b` with everything built since the last preview. The 14 database changes were tried on `caffe-dev` without saving, then applied; sample announcements and past community events loaded; one preview update sent.
- **Checked on `caffe-dev`:** row counts and XP before and after, and the main reads as a test customer. Not checked: the first run of the scheduled jobs, and anything on a phone.
- **Left:** the owner's phone check, and the open questions in `STATUS.md`.
- **Worth knowing:** `e2e/run.mjs` needs a real copy of `app/node_modules` in the folder it runs from.

## 23 Dec 2026, helper (everything that waits, in one head)

- Done: branch `all-23-dec`: pull requests 170, 172, 173, 174, 176 to 183 and 187 to 190 with `main`. It replaces them as the one to merge.
- Where 187, 188 and 190 met: the leaderboard keeps its fixed top bar and long list, with the "No internet" line between them; a past month is not kept for offline. A phone that has heard its account moved to another phone shows no code from then on, also offline and after it was closed; one that has not heard still shows it, and the counter refuses it.
- Board 18.10 has its server side: migration `20261224150000`, tests `45_oldest_app_version`, one row the team sets by hand (`supabase/README.md`). It comes with the question the app asks at its start anyway. The counter phone shows the board on the name list only.
- A former organiser's announcement reads "An organiser" alone.
- Left: flow 08 of the tap-through was not run; it waits for the owner (D106). The other eleven pass; 07 and 12 needed a second run, because their new steps looked below the fold and tapped a card instead of its button.

## 23 Dec 2026, helper (D10: what the server review left open)

- Done: branch `d10-review-followups`, stacked on `d9-server-review` (pull request 189). Migration `20261224140000`, tests `44_review_followups`; tests 04, 31 and 35 follow the new rules.
- One phone per person: signing in on a new phone stops the old phone's codes. For an owner it happens when their new phone first opens a code, because they also sign in on the counter phone. A phone that has been replaced says so in place of the code and offers to sign in again.
- Shifts end with a new PIN or a removal. A former organiser's announcement says "An organiser". Asking to join again tells the organisers once a day.
- Speed: the map reads this month's check-ins from counts kept with each scan. The daily job runs in six steps of their own, and the next month's season opens the day before.
- Sign-in settings: phone confirmations on, email off, new local codes. "Hosted sign-in settings" in `supabase/README.md` lists what the hosted projects need.
- Left: the migration is on no hosted database yet; the hosted settings are the owner's to set in the dashboard; what happens to a counter phone when the owner who set it up leaves is a question for the PM.

## 23 Dec 2026, helper (D9: the server read once more)

- Done: branch `d9-server-review`, stacked on `j2-people-list` (pull request 187). The server code was read again by somebody who had not written it; the findings went to the PM.
- Tightened: the counter has limits on wrong tries, kept on the server. The answers keep their shape, so the app needs no change. Migration `20261224130000`, tests `43_review_fixes`.
- Left: the PM decides on the other findings. The migration is on no hosted database yet.

## 23 Dec 2026, helper (J2: the people list, and the perk at the counter)

- Done: branch `j2-people-list`, stacked on `d-first-version-all` (pull request 183).
- People (11.1, D99): under the top three the list scrolls, up to 49 above and 50 below, and opens at your row with two rows above it. Only the rows near the screen exist, at heights known beforehand. The line over it counts the people in the list, as drawn: "43 above you, 50 below". `season_board` already fitted D99 and is unchanged; the app asks nothing more.
- With large text or a short phone there is no room for a list under the top three, so they scroll with it. The top bar and the switch now stay put on all three views, except Communities and Challenges with large text.
- A past month of people opens with `/leaderboard?show=people&season=2026-11`. No screen links to it, because no board draws a way in.
- The perk at the counter (17.1): `counter_answer_event` takes a perk and saves it with the acceptance, one transaction, on the whole run of a repeating event. An older app that sends none still works. Migration `20261224120000`, tests `42_counter_event_perk`. Flow 07 accepts a request with a perk at the end.
- Left: the migration on the test database before the preview update, or the counter cannot answer requests; the tap-through of flows 07 and 08; how the scrolling feels, on a phone.

## 23 Dec 2026, helper (J8: permissions, offline and errors)

- Done: branch `j8-states`, stacked on `d-first-version-all` (183). Page 18 except 18.3: one connection hook (`app/src/lib/connection.ts`), shared parts (`app/src/components/states`), and every screen group uses them in place of its own spinner and error line. Boards 18.1, 18.2, 18.4 to 18.10, and the no-internet cases of 8.8 and 8.11.
- The phone keeps the last Home, wallet, map, communities and leaderboard of the person signed in, in secure storage, and forgets them on signing out. A failed read no longer replaces what is on screen.
- The check-in code opens with no internet from every path, also on a cold start with a session past its hour: the phone's own id and secret make it. `__tests__/live-offline.test.tsx` proves it with every request failing.
- Back online, only the screen that shows reads again, once; the others read when they show. A normal cold start still asks 13 times.
- Home no longer asks the phone for location. Explore does, once, with our own screen first (18.1).
- The preview page has a Connection switch (Online, No internet, Never opened, Server down, Old version). Flow `12-offline.yaml` uses it; it has not run yet.
- Left: 18.10 shows only from the preview switch until the server sends the oldest version it accepts; the App Store page has no address yet; faults are not reported to the team before Sentry; cafés do not light up front to back as the map arrives (18.8).
- Stopped at: pull request open, not merged, tap-through not run.

## 23 Dec 2026, helper (everything that waits, in one head)

- Done: branch `d-first-version-all` is `d-first-version-joined` (pull request 180, all eleven flows passed on `9ca3ffd`) with the server side of notifications, settings, export and deleting an account (179), the scheduled jobs (182) and the admin's communities page (181).
- The owner's decision of the day (D111): the bell with its list, and Delete account from Profile, are open in the first version. Help, hangouts, chat and the person page stay closed.
- Pushes do not work yet. `PUSHES_WORK` in `app/src/lib/firstVersion.ts` is false in every build: no push switches on Profile, no alerts on a community's page and settings, no sentence that promises a push, and 18.3 never opens, so the phone is never asked. The list in the app fills all the same. True brings it all back. `pushes-off.test.tsx` reads every word of those screens, and the tests of the hidden parts run with it on.
- Not shown on Profile in the first version: photo, home neighbourhood, Export and the Terms row, which is still a placeholder. The only owner of a café or only organiser of a community is told to message the Commotion team, with no button, since Help is closed.
- Found, not changed: Back from what a notification opened inside the tabs (a reward, a card, a community) shows Home first and then the list. It is the tabs' own rule and the same in the whole app.
- Tap-through: flow 08 expects the bell and Delete account; flow 09 no longer meets 18.3; flow 11 deletes a throwaway person in the whole app and in the first version.
- Left: the migrations on the test database, in this order, together with the preview update: `20261223140000`, `150000`, `160000`, `170000`, `180000`, `190000`, `200000`, `210000`, `220000`, then `20261224100000`.
- Stopped at: pull request open from this branch, not merged. If it is not wanted, 180 is the smaller tested head.

## 23 Dec 2026, helper (the first version, joined: 170, 172, 173, 174, 176, 177 and 178 in one head)

- Done: branch `d-first-version-joined` holds the profile and account screens (174, with 170, 172 and 173 in it), the first version's tabs and tools (177), the two admin pages (176), the daily job and the review terms step (178), and main.
- Where they met: in the first version Profile has the name, the number, the two switches, Your café and Sign out, and nothing of notifications, Help, photo, home neighbourhood or Your data. The question about notifications (18.3) does not open there. Announce, Announcement posted and Edit page promise no push and offer no picture there, on the invented world too.
- The terms step is in `CLAUDE.md` (Reviews) and in the build spec.
- Tap-through: flow 10 is new (a first review, the terms step, Not now, Accept and post, an edit). Flow 09 expected two tabs in the first version and now expects four. Flow 08 also checks Profile and the closed links. Flow 11 is new: Profile, Notifications, Help, Delete account and Sign out in the whole app.
- Left: put the migrations `20261223140000`, `150000`, `160000`, `170000` and `180000` on the test database in that order, together with the preview update.
- Stopped at: pull request open from this branch, not merged.

## 23 Dec 2026: pull request 174 through the tap-through

- Merged pull request 172 and `main` into `c8-profile-screens`. Flow 09 now answers 18.3 at the second Going.
- All nine flows pass: 01 to 08 on b717d65, 09 on 13a46ef (only the 09 flow file differs).
- Noted: on the 360x640 emulator, Not now on 18.3 is below the fold, so the page has to be scrolled.
- Left: the owner judges the screens on the phone.

## 23 Dec 2026, helper (D6: the scheduled jobs the server still lacked)

- Done: migration `20261223210000_scheduled_jobs.sql`, test 35. The daily job also deletes notifications older than 30 days and tells people about a reward that ends in 7 days and a season that ends in 2. A second job, every 15 minutes, writes down lapsed event requests and reminds the people going 3 hours before an event. `supabase/README.md`, "The scheduled jobs", says how to see, run and stop both.
- How: the notices are written whatever the switches say, as all the others are; the switches are for the pushes. Rewards need no step to expire. A lapsed request tells the organisers and co-hosts, in the owner's words (migration `20261223220000_lapsed_request_notice.sql`); a new time or café that lapses leaves the event as it was.
- Left: sending pushes. The daily notices are written at 00:15, so a sender should hold them until the morning.
- Stopped at: branch `d6-scheduled-jobs`, stacked on pull requests 178 and 179, not merged.

## 23 Dec 2026, helper (C8: notifications, settings and deleting an account, server half)

- Done: migrations `20261223190000_notifications.sql` and `20261223200000_delete_account.sql`, tests 33 and 34. The server writes notifications as things happen, keeps the switches and the home neighbourhood, says when 18.3 is due, exports a person's data, and deletes an account after a fresh code. The app reads all of it on real data (`app/src/data/live/account.ts`); Home and Explore ask nothing more.
- Deleting: everything of the person goes. Visits, punches, rewards and attendance stay as figures on an empty account with no name or number, because a café's week and the community board count them. A staff row of theirs stays as "Former staff".
- Not told yet, since they need a scheduled job: a reward that ends in 7 days, a season that ends in 2 days, an event that starts in 3 hours. The daily job should also call `delete_old_notifications()`.
- Left: sending pushes (the app stores no token yet), a photo (nowhere to upload it), the unread count on Home (no board draws one). Not tried against a real server or on a phone.
- Stopped at: branch `c8-profile-server`, stacked on pull requests 174 and 172, not merged. Its two migrations go on the database before an app that reads it.

## 23 Dec 2026, helper (C8: profile, account and notifications, app half)

- Done, on the simulated world: Profile with photo, home neighbourhood, notification switches, Help and Your data (7.3, 7.4); Delete account in three steps with the code (7.5 to 7.7); Notifications with their kinds, unread dots and what each opens, kept for 30 days (7.8); Help (7.10); the check before signing out (7.11); Ask for notifications after the first punch or Going, once more after a full card (18.3). All are on `/preview`.
- Real data: name, hide from the leaderboard, show my name, Your café and Sign out work as before, and the two switches now save at once. The rest says it is not connected yet and shows no invented rows. The first version (D100) reaches nothing new.
- The seam for the server is `AccountSource` in `app/src/data/types/account.ts` and `Notice` in `app/src/data/types/notifications.ts`.
- From the saved branch `n6b-profile`: the switches, when 18.3 asks, the losses and the 30 days, rewritten for today's structure. Left behind: season and event reminders sent by the simulated clock, which belong to the server.
- Left: the server half; the row to your own page (7.22) with the person pages; hangout notifications with hangouts; the Terms and Privacy pages; a real WhatsApp number. No tap-through yet.
- Stopped at: branch `c8-profile-screens`, pull request open, not merged.

## 23 Dec 2026, helper (C6: announcements, Edit page and the community board, in the app)

- Done: on real data a community's page shows its announcements; an organiser posts one a day, deletes it, and edits what the community is, About and the WhatsApp link. The Leaderboard's Communities view reads the server's board. The calls are in `app/src/data/live/communityNews.ts`.
- How: what real data cannot do stays hidden: the push promises, the door QR, and in Edit page the mark and the photos. "Announce it" on an event shows only once the café has accepted it. A community's page asks the server one more thing, beside its first reads, and so do the organiser's screens; Home and Explore ask nothing more.
- Then: `announcement_reach` also says which events have a message due (cancelled, or a new time or café accepted). Linking one opens the button when the day's announcement is used, from Announce it on the event or the link on 13.3; everything else stays closed until tomorrow.
- Left: no board draws a way to a past month's community board, so it opens only from `/leaderboard?show=communities&season=2026-11`. The tap-through.
- Stopped at: branch `c6-communities-rest-live`, pull request 172, not merged. It is the combined head of 170, 172 and the event perk (173). It needs migrations `20261223140000` and `20261223150000`, in that order, on the database it reads.

## 23 Dec 2026: what organisers write, and the community board (C6, server)

- Done: migration `20261223140000_community_news_board.sql` and test 28. Organisers edit their page (what it is, About, WhatsApp link), post one announcement a day and delete it; everyone signed in reads them on the community's page. The community board by city and month is counted from `event_attendance` while a month runs and frozen when the season closes. Two sample functions, `private.sample_announcements` and `private.sample_community_board`, to call after a load.
- Left: the app half (`announce`, `deleteAnnouncement`, `editPage`, `board` and `announcements` in the live source), photos on the page (nowhere to upload them yet), following, and the push when an announcement goes out.
- Stopped at: branch `c6-communities-server`, stacked on pull request 168. The hosted test database has not been touched.

## 23 Dec 2026, helper (the event perk works)

- Done: migration `20261223150000_event_perk.sql`. An event's double punch is a field of the event that customers, organisers and the counter read, and the scan gives it: every drink of the scan that checks someone in is punched twice, on a ledger row of its own (`event_perk`). Later scans at the event are a normal visit. XP, the drinks allowed per scan and the flag for large orders count drinks. Undo, repeats and a card that fills in the middle come out right. Test 29 is new.
- App, on real data: the perk shows on the event page, the community page and the organiser's event; the counter counts the double punch before Add and after; board 9.4 (checked in at an event) opens on real data for the first time, with one request once a visit lands.
- Also: the counter's line before Add and its undo question are right when a scan fills a card started before a change of slots. The server sends the slots of the next card and of each card that filled.
- Left: the counter phone still cannot set a perk (17.1). Not tried against a real server or on a phone.
- Order: the app asks for the new field, so the migration goes on `caffe-dev` before a preview update from this branch.
- Stopped at: branch `event-perk`, stacked on pull request 168; pull request open, not merged.

## 23 Dec 2026, helper (D1: the first version opens its tabs)

- Done (D110): the first version's tabs are Home, Explore, Communities and Leaderboard, with every screen they reach, Manage café for an owner and the organiser's area for its organisers. The ticket for the wallet is in each tab's top bar, and Back from the wallet goes to the tab it was opened from. Still closed: hangouts, chat, the person page, notifications, invite links, reports of a community and Help.
- New: "Launch day" on the preview page starts the simulated world with 4 cafés, none ranked, 5 people with XP, one challenge and one community (`app/src/data/sim/seed/launch.ts`). `launch-day.test.tsx` opens every customer screen in 7 nearly empty worlds, at 390 wide and at 360 wide with 200% text.
- Changed for few cafés and people, in the screens so both sources have it: no "Top cafés" or "Best ranked" with nothing ranked, New cafés under a line, no "1 of 1", no hint toward cafés that are not there, no empty podium steps, how many others are under the top three, a line when a challenge needs more cafés than there are, and words for no challenges and no communities.
- Left: the flow 08 tap-through has not been run. Announce, Edit page and the community board on real data come with pull request 172, which needs no change here. The long people list of D99 is not built.
- Stopped at: branch `d1-first-version-tabs`, pull request open, not merged.

## 23 Dec 2026, helper (B5: communities in the admin)

- Done: a Communities page in `admin/`, in the nav. The list shows kind, area, members as a number and who runs each. Create and edit cover every field the table has except photos and the mark. Organisers are added by +92 number, switched between organiser and co-host, and removed; the last one only after a clear warning.
- Server: one migration, `20261224100000_team_communities.sql`, adds `team_add_organiser` (also makes the person a member) and `team_remove_organiser`. pgTAP file `40_team_communities`.
- Found: `communities` has no way to hide one, no usual café and no city, so none of these are on the page. A new community shows in the app as soon as it is created, before it has an organiser.
- Left: photos and the mark still need an upload. The migration is not on the test database yet.
- Stopped at: branch `b5-admin-communities`, stacked on `d3-admin-pages`, waiting for the PM.

## 23 Dec 2026, helper (D3 and D4: review reports and challenges in the admin)

- Done: two pages in `admin/`, both in the nav. Review reports: open reports grouped by review with the time left of the 3 days, Dismiss and Remove (with a confirm step), and the last 50 answered with who and when. Challenges: this month's and later ones with how many people finished, a form to create one, and a switch to turn one on or off.
- Server: one migration, `20261223160000_team_pages.sql`, adds `team_review_reports`, `team_dismiss_reports` and `team_challenges`. Removing still uses `team_remove_review`. pgTAP file `30_team_pages`.
- Found: a person whose review the team removed can never review that café again (`CF023`), and there is no way to undo a removal. `challenges` has no column for who made or switched one.
- Left: the admin site is not hosted, so the team runs it on a computer. The migration is not on the test database yet.
- Stopped at: branch `d3-admin-pages`, waiting for the PM.

## 23 Dec 2026, helper (D2 and D5: the daily job and the review terms)

- Done: `pg_cron` runs `private.daily_job()` at 00:15 in Lahore. It closes ended seasons, opens the month in every city with a live café, and brings café scores up to date, since a review weighs less as it ages. A step that fails does not stop the others and is written to `private.daily_job_log`; `supabase/README.md` says how to see the runs, run it by hand and stop it.
- Done: before a first review, Post opens a sheet with four rules and "Accept and post". The server keeps who accepted which version, and `post_review` refuses without it (`CF025`). A new version, one row in `private.review_terms`, asks everyone again. The same in the simulated world.
- Left: the owner's word on the wording (in the pull request); the Terms and Privacy pages; `CLAUDE.md` and the build spec do not mention the step yet. No tap-through: no flow in `e2e/flows` posts a review.
- Stopped at: branch `d5-review-terms`. The migrations and the preview update go out together: an app without the step cannot post a first review once the server asks for it.

## 22 Dec 2026, helper (C7: Manage café on real data, app half)

- Done: `app/src/data/live/owner.ts`: on real data an owner opens Manage café from Profile (one row for each live café they own, 7.4), and sees the week or the first week, reviews, punch card and staff names; icon and colour saves with its 30 days. Home asks nothing more; Profile asks one thing more.
- New for both worlds: Profile had no "Manage" row at all, so the simulated world has it now too. The first version (D100) does not open the owner's area, so it shows no row there.
- Then joined with the event flow (164, 167) and the hidden people (166) on this branch: the Events row on 14.1 counts the requests waiting and opens the one to answer first, and 14.3 is answered on the owner's own phone. The perk is saved after the event is accepted, for every event of a repeating one; if it fails, the event stays accepted and the screen says so.
- Left: nobody but the owner can read an event's perk on the server, and the scan does not give it, so customers do not see it yet. The counter phone cannot set one (`owner_set_event_perk` needs the owner signed in). No second try for a perk that did not save. Not tried against a real server or on a phone.
- Stopped at: branch `c7-owner-live`, pull request 168, the combined head: it holds 163, 164, 165, 166, 167 and 169.

## 22 Dec 2026, helper (C7: the café owner's area, server half)

- Done: migration `20261223110000_owner_area.sql`, test 26 and the generated types: which cafés I own, Manage café (the week's numbers, reviews, look, punch card, staff), icon and colour with its 30 days, and the event perk stored and read. Functions and errors are in `supabase/README.md`, "The café owner's area".
- Found: board 14.1 says opening hours, photos, staff and the punch card are changed by the Commotion team, so an owner has no function for them. The rule that a started card keeps its number of slots (10.3) is not on the server: the counter functions read the brand's slots at each scan. It needs building before the team changes a brand's slots.
- Left: the app half (`emptyOwner` in `app/src/data/live/reviews.ts`), the count of waiting event requests on 14.1 (from the event requests job), the scan giving the double punch, and the perk when the counter phone accepts (17.1).
- Stopped at: branch `c7-owner-server`, pull request open, not merged.

## 22 Dec 2026, helper (C6: the life of an event, in the app)

- Done: events on real data follow the server's functions of pull request 164. The event button shows its seven states, and Going on a full event says which place on the waitlist it gave. Organisers see their events and propose, change, cancel and answer people who ask to join. The café's requests are read and answered with the owner's own sign-in or with their PIN shift on the counter phone. Home shows the next event the person is going to.
- How: `app/src/data/live/eventLife.ts` holds the calls. Screens leave out what the server does not have (perks, pushes, Announce, Edit page, the door QR) when `whole` is false; `eventLife` says the rest is there. The time picker knows the café's hours for each day of the week on real data.
- Changed: a Home load asks the server one more thing (the next event), sent with the first reads.
- Left: the organiser's area is not in the first version's list of screens (`lib/firstVersion`), so production does not open it; the way into Manage café is pull request 163's; a declined change of time is not told to the organiser until there are pushes; the tap-through.
- Stopped at: branch `c6-events-live`, stacked on `c6-events-server`; pull request open, not merged.

## 22 Dec 2026, helper (C6: the life of an event, on the server)

- Done: migration `20261223100000_event_life.sql`. Organisers propose, change and cancel events and answer people who ask to join; the host café's owner accepts or declines on their own phone or with their PIN shift on the counter phone; a request lapses after 48 hours without any job; a full event has a waitlist that moves up by itself. Tests in `25_event_life.test.sql`, and the function list in `supabase/README.md`.
- Changed: `rsvp_going` on a full event now joins the waitlist instead of refusing, so test 12 changed with it.
- Left: the app half; pushes (no table for them yet); a walk-in at an event that needs approval is still let in by the counter; perks and announcements.
- Stopped at: branch `c6-events-server`.

## 22 Dec 2026, helper (hidden people keep their place on the leaderboard)

- Done (D108): migration `20261223120000_hidden_on_board.sql`. A person hidden from boards is ranked and counted like anyone else, this month and in closed months. Others get their place, XP and `hidden: true`, with no name and no id; they see themselves as before. The app shows "A Commotion member" with the plain ring, and the row opens nothing.
- Closed months: hidden people take their place, everyone behind them moves down one for each, and the number of people and the top XP count them. `season_results.on_board` is gone: the setting as it is now decides whether a name shows, in old months too.
- Rule text changed in `CLAUDE.md` and `spec/index.html`.
- Left: the tap-through, which the PM arranges, and the migration on the hosted database.
- Stopped at: branch `hidden-on-board`.

## 22 Dec 2026, helper (only the nearest needed cafés are cyan)

- Done: on real data a challenge turns cyan only the nearest cafés still needed, as many as are left to do (D107), not every café that could count. A neighbourhoods challenge takes one café, the nearest, in each of the nearest neighbourhoods left. With location off the order is the map's own, best ranked first. The map, lists, search, café page and challenge page (11.4) agree. The rule's wording is in `CLAUDE.md` and `spec/index.html`.
- How: `app/src/lib/challengeCafes.ts` is the one rule for both worlds and every kind of challenge; the challenge page lists every café it marks, no longer three at most. The server already sends the steps left. Home and Explore ask the server no more often. The kind of a challenge comes from Home's read. The challenge page also reads the ranks; a list, search or café page opened before Explore also reads the city, beside its own read.
- Left: the tap-through on the combined head, which the PM runs. No flow looks for a challenge mark.
- Stopped at: branch `cyan-nearest`.

## 22 Dec 2026, helper (a started card keeps its slots)

- Done: migration `20261223130000`. A punch card holds its own number of slots (`cards.slots`) from its first punch until it is full; the next card takes the brand's number of that moment. One helper, `private.punch_card`, puts every drink on a card: scans, add by phone, attendance and the sample world. Undo gives a card back the number it had, read from the ledger. Test 27 is new.
- App: the wallet, card, pass, Home and the punch landing show the card's own number, also in "6 punches = 1 free drink". The new card after a full one can have another number. No extra request.
- Left: on the counter phone, for the one scan that fills a card started before a change, the line before Add and the undo question still count both cards with one number; the result and the card after an undo are right. The server would have to send the other number.
- Order: the app asks for the new column, so the migration goes on `caffe-dev` before a preview update from this branch.
- Stopped at: branch `card-keeps-slots`, pull request open, not merged.

## 22 Dec 2026, helper (a café looks the same everywhere)

- Done: on real data every screen draws a café with the server's own building and colour (D65), as Explore did already: Home, Wallet, the punch card, the check-in and reward codes, the punch landing, Communities, community and event pages. Before, those screens made one up from the café's id. The two columns are part of the café reads they already do, so no screen asks the server more often.
- How: `cafeOf` in `app/src/data/live/map.ts` is the one place that puts the look on a café row, with `parseCafeLook`, moved from the counter's file to `app/src/lib/cafeIcon`. The look from the id stays for a row with no building and for the simulated world.
- Left: the owner's area, organiser pages, counter invites and hangouts are not connected to the server yet; each needs the look when it is.
- Stopped at: branch `cafe-looks-everywhere`, stacked on pull request 156.

## 22 Dec 2026, helper (tap-through: steadier finds and boot)

- Done: in `e2e/` only. Flows now wait for the preview page and its glide to end, then find things there with `common/preview-find.yaml` (slow swipes, 60 s limit, centred, then once more from the top if not found; both shown in the output). Flow 01 did not wait for the page at all before scrolling. An emulator that stays offline 90 s from the snapshot is stopped with its qemu process, the snapshot is renamed aside and it starts cold; giving up stops it too.
- Tested: the boot change with a copy of the snapshot and short limits (cold start, and giving up); no qemu process left either time.
- Stopped at: branch `e2e-steady`, stacked on pull request 156.

## 22 Dec 2026, helper (C4: leaderboard and seasons, app half)

- Done: `app/src/data/live/leaderboard.ts`: on real data the people board, past seasons, the season result (opening by itself once, then marked seen), Home's leaderboard part and "XP behind" on the punch landing read the server. The three boards now tell loading, a failed read (with Try again) and nothing yet apart. After saving the profile the screens read again, so hiding from the leaderboard shows at once.
- Home asks the server one more thing, at the same moment as its other reads; the loading guard counts it.
- Left: the server has no community board (11.2), so that view says it has not started. The scrolling list of 11.1 (D99, J2) is not built: the screen still shows the person between two neighbours. Not tried against a real server or on a phone.
- Stopped at: branch `c4-leaderboard-live`, stacked on pull request 148.

## 22 Dec 2026, helper (sample world: reviews, finished season, challenges, PINs)

- Done: migration `20261222270000` with `private.sample_pins`, `sample_season`, `sample_challenges` and `sample_reviews`. `sample_load` runs them last; each also works on a world that is already loaded and keeps a test account's history. `sample_visit` now moves challenges as a real visit does. `sample_unload` and `sample_unadopt` take all of it away. Test 24 is new; tests 20, 22 and 23 changed where a fact changed (scores and last season's places now move with the sample world, challenge XP). Read "Reviews, seasons and challenges" in `supabase/README.md`.
- Found: `explore_cafes` (migration `20261222200000`) still returns null ratings and ranks and 0 reviews for every café, from before `cafe_scores` existed. The map, lists, search and café page read it, so they go on showing "New" until it reads `cafe_scores`. Not in this job, so not changed; test 14 checks the nulls.
- Left: run the four calls on `caffe-dev` after the merge. Announcements are not in the loader yet.
- Stopped at: pull request open, not merged.

## 22 Dec 2026, helper (C5: challenges on real data, app half)

- **Who:** a helper for PM 11, on branch `c5-challenges-live`, stacked on `c5-challenges-server` (pull request 120).
- **Done:** with real data on, the Challenges view, one challenge and Home's challenge read the server, in `app/src/data/live/challenges.ts`. Progress, done and the XP paid are the server's own. A function gives the cafés that count, ready for the map.
- **Then:** brought up to date on the loading fix and the reviews (pull request 148). The cafés that count toward an active challenge are cyan on the map.
- **Left:** nothing in the app. Not tried against a real server or on a phone.

## 22 Dec 2026, helper (C3: reviews and ranking, app half)

- Done: `app/src/data/live/reviews.ts`: on real data, all reviews of a café, writing and editing one, reporting one, hiding a person, and the owner's reviews, reply and report read and write the server. `withReviews` puts ratings, ranks, scores, tags and the latest reviews on Explore, the lists, search and the café page; it was joined here once 144 merged. No screen changed.
- Left: what the server does not give yet, listed in the pull request. Not tried against a real server or on a phone.
- Stopped at: branch `c3-reviews-live` pull request 148 open.

## 22 Dec 2026, helper: slow loading on real data (branch `fix-slow-loading`, on top of C2's `c2-explore-live`)

- Cause, reproduced in a test with the real Supabase client and a stand-in phone and network: every Home read asked Android for location again, also where it was allowed; Android opens and closes a prompt for that, and the return to the app read Home again. With a position that takes 5 seconds, Home alone made 504 requests and showed nothing for over 10 seconds; now 14, and Home shows within a second.
- Done: location is requested only when it is not allowed yet; one reading of the position is shared and used again for a minute; a late one sets off one re-read; a return reads again only after 2 seconds away; the session found at launch no longer counts as a sign-in; `useData` shows the first answer while a newer read runs. Home asks the server 7 times in two waves (was 9 in three).
- Choice: Home still waits for the position, 0.8 seconds at most (was 1.5), because the nearest café goes in at the top and would push the rest down.
- Left: not tried on a real phone against the real server. Round trips that could go on the Communities pages are listed in the pull request.

## 22 Dec 2026, helper (B2: pull request 126 brought up to date with main)

- Done: merged `main` (Sample data band, A3, B3, stricter `e2e/run.mjs`). The one conflict was the flow count in `e2e/README.md` (now nine). No conflict in app code. `tsc`, lint and `staff-attendance.test.tsx` pass.
- Tap-through on the merge commit `7fae8cf` (one run, no failures, 9 of 9 in 1365 s): 01 74 s, 02 32 s, 03 132 s, 04 110 s, 05 226 s, 06 207 s, 07 108 s, 08 156 s, 09 151 s. 377 of 377 `app/src` modules from that checkout.
- Left: nothing from the brief. No test is left failing.
- Stopped at: pull request open, not merged.

## 22 Dec 2026, helper (B2: attendance at the counter, tap-through, pull request 126)

- Done: flow `07-counter-event` (check in with a drink, undo, check in without a drink, scan again) and the shared step `common/scan-next-code.yaml`. Fixed: the summary said a person already checked in was not checked in.
- Tap-through on `68053df`, one run, seven of seven: 01 67 s, 02 32 s, 03 128 s, 04 96 s, 05 120 s, 06 129 s, 07 96 s. An earlier run on `c7e7dac` was 4 of 7 (03, 04, 06 ran out of time, with the emulator from `--keep` left up beforehand and about 1 GB of memory free); the three passed on the next run with no change.
- Left: nothing from the brief. No test is left failing.
- Stopped at: pull request open, not merged.

## 22 Dec 2026, helper (B2: attendance at the counter, app, part one)

- Done: the counter phone reads the events on now from `staff_scan` and shows them on the event scan screen (17.2 to 17.4). A check-in goes through the four-argument `staff_record_visit`, any other visit through the three-argument one. The done screen, undo and each refusal say what happened to the check-in. New: a choice when two events are on at once, which no board draws.
- Left: the emulator flow and the pull request (part two). `staff_scan` does not send head counts, places left, the perk, approval only events, or whether this person will get event XP, so the screen leaves those out.
- Stopped at: branch `b2-counter-events`, pushed, no pull request.

## 22 Dec 2026, helper: C2, Explore and the café page on real data (branch `c2-explore-live`)

- Done: `app/src/data/live/explore.ts` answers the Explore map, the ranked lists, search, the café page and "Turn on" location from `explore_cafes`, `search_cafes` and `cafe_page`. A waiting reward comes from the server's `reward_ready`, popular from its `is_popular`; both are optional fields on the app's café, and the simulated world works them out as before. Opening hours, the clock and event times are Lahore's.
- Choices: the map holds every live café in the city, nearest first. With location off the order is by name, as there are no ranks yet, and the bar names Lahore, as the server knows no home neighbourhood. Walk times are a straight line at the simulated world's pace until D25's routing service.
- Left: reviews, ranks, challenges and photos (listed in the pull request). Home, Wallet and Communities still draw a café's look from its id, not the server's building. Not tried against a real server.

## 22 Dec 2026, helper: looks and opening dates for the sample cafés (branch `c2-sample-looks`)

- Done: `private.sample_dress_cafes(seed)` gives every sample café a building, a paint, a `live_at` before its first visit (about one in eight is new) and, where the list has one, a short name. `sample_load` calls it last. Test 23 covers it.
- Left: the PM runs `select private.sample_dress_cafes(1);` once on the test server after the merge, on the owner's word. Not run there yet.

## 22 Dec 2026, helper (C5 brought up to date as a chain)

Brought up to date as a chain (114, 115, 120): merged `main`, C3 and C4.
Both sides of each conflict were kept; nothing in what the job does changed.

## 22 Dec 2026, helper (C5: challenges, server half)

- **Done:** migration `20261222230000_challenges.sql`: `challenges` and `challenge_progress`, the three kinds the app has (neighbourhoods, new cafés, early check-ins), progress and the single XP payment in the visit's transaction, taken back by undo, the team's two functions and the three reads for 11.3, 11.4 and the map. Three invented challenges in the seed, pgTAP test 19, the README section "Challenges".
- **Left:** the app half, the sample loader's challenges and "challenges done" on past seasons; all three are described in the pull request.
- **Stopped at:** pull request open, not merged. Nothing was pushed to a hosted database.

## 22 Dec 2026, helper (C4 brought up to date as a chain)

Brought up to date as a chain (114, 115, 120): merged `main` and C3.
Both sides of each conflict were kept; nothing in what the job does changed.

## 22 Dec 2026, helper: C4, leaderboard and seasons, server half

- **Did:** migration `20261222220000_leaderboard_seasons.sql`: the people board in one call, hiding from boards, closing a season with frozen results, past seasons, and the result that opens once. Tests 17 and 18, seed people with XP, `supabase/README.md`. No app code but the generated types.
- **Left:** the app half; something to call `close_ended_seasons()` once a day; the community board and challenges are other jobs. The choices for the PM are in the pull request, first among them that hidden people take no place, where board 11.1 shows them as "A Commotion member".

## 22 Dec 2026, helper (C3 brought up to date as a chain)

Brought up to date as a chain (114, 115, 120): merged `main`.
Both sides of each conflict were kept; nothing in what the job does changed.

## 22 Dec 2026, helper (C3 sync with main)

`main` (with C2, Explore) was merged into C3; the README keeps both sides' sections.
The database types were regenerated from CI's output. Nothing in what C3 does changed.

## 22 Dec 2026, helper (C3: reviews and ranking, server)

- Done: migration `20261222210000_reviews_ranking.sql` (`reviews`, `review_replies`, `review_reports`, `hidden_people`, `cafe_scores` and their functions), pgTAP tests 15 and 16, eight invented reviews in the seed, the README section and the generated types. Docker was not running, so the tests ran in CI only.
- Left: the migration is not on caffe-dev, the daily recompute is not scheduled, C2's functions do not read the scores yet and no screen is connected. The choices for the PM are in the pull request.
- Stopped at: branch `c3-reviews-server`, pull request open.

## 22 Dec 2026, helper: B3 part two, communities on the emulator (branch `b3-communities-live`, on top of A3)

- Done: `a3-first-shell` and `main` merged in (no conflicts). New flow `e2e/flows/09-communities.yaml`: join, Going, the name question once, Cancel, leave, with the counts checked before and after, in the whole app and in the first version. Flow 08 follows the two tabs. No fault found in part one's code; no app code changed.
- Tap-through: 8 of 8 passed on `b4e9176` in 891 s: 01 63 s, 02 31 s, 03 125 s, 04 99 s, 05 124 s, 06 130 s, 08 152 s, 09 150 s. The run before was 6 of 8 on the same commit: Maestro could not reach `adb` on the laptop at the start of 04 and 09 (connection timed out), before the app was tapped. A fresh emulator cleared it.
- Left: waitlist, Follow, announcements, past events, approval and perks have no live source yet, so they are hidden or empty. Not tried against the real test server. Pull request 132 (A3) goes in first.

## 22 Dec 2026, helper: B3 part one, communities and events on real data (branch `b3-communities-live`, on top of A3 and B1)

- Done: `app/src/data/live/communities.ts` answers the Communities tab, a community, an event, join and leave, Going and Cancel, and the one answer about showing your name. Communities is the second tab of the first version (`COMMUNITIES_TAB` in `app/src/lib/firstVersion.ts`), with a community, its settings and an event; the tab bar shows on both tabs.
- What the server does not have is hidden through one flag, `whole` on `CommunitiesSource`: Follow, alerts, reports, organiser tools, the waitlist, event check-in and links to café pages. The same parts are hidden on invented data while the first version is on. With it off, the invented world is unchanged.
- Left (part two): a tap-through flow, the emulator run, the pull request. The migration of B1 has to be on the test server first.

## 22 Dec 2026, helper: A3 part two, the first-version shell (branch `a3-first-shell`)

- Done: `main` merged in (no conflicts). A scan at another branch of a chain now shows the success screen, under the branch that scanned, on real data and in the simulated world, with a unit test for each. New flow `e2e/flows/08-first-version.yaml`: "First version" on, Home with no tabs, four hidden links land on Home, ticket, card, code, back, then off and the five tabs return.
- Tap-through on `87c454e`, 7 of 7 passed in 765 s: 01 80 s, 02 31 s, 03 129 s, 04 97 s, 05 123 s, 06 135 s, 08 150 s. Flows 01 to 06 needed no change.
- Left: a new person with no card and location off has no way to their code; "Manage café" has no way in. The branch fix has not been tried against the real server.

## 22 Dec 2026, helper: A3 part one, the first-version shell (branch `a3-first-shell`, on top of A2)

- Done: Home reads the person's own name, cards, rewards and the nearest live café on real data; parts with no server source are not drawn. One switch, `app/src/lib/firstVersion.ts`: always on in production, "First version" on the preview page elsewhere, remembered. With it on, Home is the only tab (bar hidden), the wallet is the ticket in the top bar with a pink dot, and every other screen is refused by an allowlist (`FirstVersionGate`), links included.
- The code: Check in on Home within 150 m; with location off, on the person's card (board 8.5).
- Left (part two): a tap-through flow with the switch on, the emulator run, the pull request. A new person with no card and location off has no way to their code. "Manage café" has no way in today, with or without the switch.

## 22 Dec 2026, helper (C1c: a sample history for a test account)

- Done: migration `20261222250000_sample_adopt.sql` (`private.sample_adopt` and `private.sample_unadopt`: visits, cards, a reward, XP, two communities and two events for an account that already exists), pgTAP test 22 and the README part.
- Left: nothing has run on the hosted test database. The PM runs the call for each test account on the owner's word. The choices for the PM are in the pull request.
- Stopped at: branch `c1c-sample-adopt`, pull request open.

## 22 Dec 2026, helper (C1b: the Sample data mark)

- Done: `is_test_database()` (migration `20261222240000_test_database_flag.sql`, pgTAP test 21) and a "Sample data" band at the top of every screen while the app reads the test database (D105): `lib/sampleData.ts` for when, `components/SampleDataFrame.tsx` for the band, mounted once in the root layout.
- Left: the migration is not on caffe-dev; until it is, a test build with real data on shows the band anyway. No emulator run and no phone yet; what to look at is in the pull request.
- Stopped at: branch `c1b-sample-mark`, pull request open.

## 22 Dec 2026, helper (tap-through and a linked node_modules)

- Found, with the bundler alone: a linked `app/node_modules` can make one checkout build another's screens. The link by itself was fine with an empty bundler cache (own screens). But two checkouts linked to the same folder, sharing the cache (`%TEMP%\metro-cache`): the second bundle held all 372 `app/src` modules of the first. With a real copy of `node_modules` the bundle held its own screens, also with the cache the linked build had used.
- Done: `e2e/run.mjs` refuses a linked `node_modules`, stops if the bundle holds another checkout's `app/src`, prints the bundle's hash and module count, keys the kept APK also on the script and the installed packages, and takes `--fresh`.
- Left: not run on the emulator (another helper had it). Not checked: whether preview updates published from a linked worktree were affected; they use the same bundler, so publish only from a real `node_modules`.
- Stopped at: pull request open, not merged.

## 22 Dec 2026, helper (C2: Explore and the café page, server half)

- Done: migration `20261222200000_explore.sql` (a building and a paint for every café, when it joined, short name, description and phone; `explore_cafes`, `search_cafes` and `cafe_page`), pgTAP test 14, looks for the seed's cafés, the README section and the generated types.
- Left: the migration is not on caffe-dev, and the app does not read these functions yet. Ratings and ranks wait for C3, challenges for their own job. The choices for the PM are in the pull request.
- Stopped at: branch `c2-explore-server`, pull request open.

## 22 Dec 2026, helper (A2 part two: redeem tap-through)

- Done: `main` merged in; `05-redeem` now also checks that no read-out digits show (D101). Full run 6 of 6 (672 s).
- Seen: the run before was 5 of 6: `01-sign-in` hit its 20 s scroll limit on the Preview page. It passed alone and in the next full run; the flow is unchanged.
- Found: with `app/node_modules` as a junction the tap-through showed screens from outside this branch. A real copy of `node_modules` and a reinstall of the app fixed it.
- Stopped at: pull request open, not merged.

## 22 Dec 2026: A2 part one, redeem by scanning on real data (branch `a2-redeem-scan`, on top of A1)

- The live source now answers `redeemPass` (the check-in pass's payload, for a ready reward of your own) and `watchRedeem` (asks every 2 seconds whether it is redeemed). No server change.
- D101: the four read-out digits are gone from the redeem screen and the simulated world. The counter side had no way to type them.
- Left (part two): merge `main` once A1 is in, check `e2e/flows/05-redeem.yaml`, run the tap-through, open the pull request.

## 22 Dec 2026, helper (A1 tap-through, pull request 93)

- Done: `main` merged into the branch; `05-redeem` and `03-check-in` scroll the longer Preview screen through one shared step with a longer limit (`e2e/flows/common/preview-barista.yaml`); no check changed. Two full runs after the fix, both six of six.
- Found: the fault was the flow's time limit, not the app: the first full run failed in `03-check-in` with "Simulated barista" just come into view.
- Left: nothing from the brief.
- Stopped at: pull request open, not merged.

## 21 Dec 2026, helper (A1 the customer's real code, wallet and card)

- Done: the app's first real data source, `app/src/data/live/` (pure mapping in `map.ts`, server reads in `source.ts`): the check-in code from this phone's secret (`caffe1:<device_id>:<code>`, the TOTP moved to `app/src/lib/totp.ts` and shared with the simulated world, server vectors in a test), Wallet and a card from the person's own rows, and the punch landing by asking the server every 2 seconds. Production always reads it; dev and staging get a "Real data" choice on the preview page, remembered, which also moves sign-in to the test server and restarts the app. Everything else is `emptySource`.
- Left: redeem (A2), Home and the tabs (A3). Known limits in the pull request: no barista names, no walk time or Route on the real card, no "places ahead" on the punch landing. Owner checks it on two phones.
- Stopped at: pull request open, preview update published, waiting for the owner.

## 22 Dec 2026, helper (C1: loader brought up to date with B2)

- **Done:** pull request 107 has `main` with B2 in it. The loader's migration is now `20261222190000_sample_data.sql`, after B2's. `private.sample_visit` had drifted: a visit with 0 drinks used up one of the day's two check-ins for XP and opened a card. Both now follow `private.record_visit_core`. It also takes an event and writes the attendance and its XP. New `private.sample_attendance` gives each community one past event, with the scans of those who came. Test 20 compares three event visits with the counter's own.
- **Left:** the load into `caffe-dev`. Café buildings, paints and `live_at` come with C2.
- **Stopped at:** pull request 107, for the PM. Nothing was loaded anywhere.

## 22 Dec 2026, helper (C1 step two: sample data loader)

- Done: migration `20261222150000_sample_data.sql` with `private.sample_load` and `private.sample_unload` (cafés, 150 people and the owners, two months of visits with punches, rewards and XP, communities with events), refused unless a database is marked by hand; `supabase/sample/make-call.mjs`; pgTAP test 20; the README section "Sample data". No real name is in the repo.
- Left: the PM marks caffe-dev and runs the call. Attendance, reviews, challenges and announcements each add a section when their tables exist.
- Stopped at: branch `c1-sample-data`, pull request open.

## 22 Dec 2026, PM 9: three helpers, Parts A and B, and the full app on the server (D105)

- **Did:** started as PM 9 from PM 8's handover. Ran up to three helpers at once (D104). Merged B1 ([PR #100](https://github.com/MZYXPLX/caffe/pull/100)) and B2's server half ([PR #104](https://github.com/MZYXPLX/caffe/pull/104)) on the owner's word. A1's tap-through passed six of six. Built and pushed, not merged: A2 and A3 part one, B3 part one, the counter screen for events, the sample data loader ([PR #107](https://github.com/MZYXPLX/caffe/pull/107)) and C2's server half ([PR #108](https://github.com/MZYXPLX/caffe/pull/108)). Recorded D105 and Part C.
- **Tokens, helpers only, as each reported:** B1 136,000; B2 server 138,000; A1 fix 58,000; A2 part one 65,000; A3 part one 190,000; B3 part one 191,000; counter screen 132,000; sample list 160,000; loader 160,000; C2 server not measured. About 1.2 million in all, plus the PM's own steps, not measured.
- **Mistake:** the first sample list was lost when its helper's worktree was cleaned up; it was gathered again.
- **Left:** everything in the handover note in `STATUS.md`. Nothing is on `caffe-dev`; no preview update was published.
- **Stopped at:** waiting for the owner's word on A1's merge, the load into `caffe-dev` and C2's server merge; A2 part two was with its helper.

## 22 Dec 2026, helper (B2: attendance at the scan, server)

- Done: migration `20261222180000_event_attendance.sql` (the `event_attendance` table, events in `staff_scan`, a second form of `staff_record_visit` with an event, undo taking attendance back), pgTAP test 13, the README section and the generated types. Docker was not running, so the tests ran in CI only.
- Left: the migration is not on caffe-dev, and the counter screen is not connected. The choices for the PM are in the pull request.
- Stopped at: branch `b2-attendance`, on top of B1, pull request open.

## 22 Dec 2026, helper (B1: server for communities, one event, Going and Cancel)

- Done: migration `20261222120000_communities_events.sql` (five tables, their row rules, counts, `rsvp_going` and `rsvp_cancel`; one show-name answer per person on `users`, and the names of people who show theirs through `event_shown_going` and `community_shown_members`), pgTAP tests 11 and 12, one invented community with an event in the seed, the README section and the generated types. Docker was not running, so the tests ran in CI only.
- Left: the migration is not on caffe-dev. B2 adds attendance at the scan and B3 connects the screens; the choices for the PM are in the pull request.
- Stopped at: branch `b1-communities-server`, pull request open.

## 22 Dec 2026, PM 8 (handover to PM 9)

- Done: first usable version planned as jobs A1 to B6 in real days (D100, D101); A1 built ([PR #93](https://github.com/MZYXPLX/caffe/pull/93), open); the emulator tap-through set up and merged ([PR #97](https://github.com/MZYXPLX/caffe/pull/97), D102); the PM now merges on green checks and a passing tap-through (D103); the three-day rule (D104). Earlier in the session: PRs #70 and #86 merged on the owner's word, cyan back in the records (#88), the build order J1 to J9 (D99, paused by D100).
- Left: A1's `05-redeem` flow still fails on the branch, so A1 is not merged; B1 not started; A2 to A6 and B2 to B6; the keyboard bug on sign-in at 360 dp.
- Stopped at: `docs/STATUS.md`, "Current task", holds the handover note. A fresh PM starts from the repo.

## 22 Dec 2026, helper (emulator and scripted tap-through, D102)

- Done: `node e2e/run.mjs` boots a headless Android 14 emulator, puts this checkout's JavaScript into the 17 Dec preview APK, and runs six Maestro flows offline on the invented world. All six passed in two full runs from cold (490 s; 534 s with `--watch`). Java, Android tools, Maestro and scrcpy are in `C:\\Android` (about 12 GB); no new build. How it works and how to remove it: `e2e/README.md`.
- Found: on the small phone the keyboard covers a form's bottom button (seen on sign-in; `FormScreen.tsx` does no keyboard avoiding on Android). The flows close the keyboard first. The emulator's ARM translation breaks `Math.random`; the test bundle replaces it.
- Left: nothing from the brief. A branch that adds a picture or font needs a new build before the flows can show it.
- Stopped at: pull request open, not merged.

## 21 Dec 2026, design assistant (pictures redrawn, leaderboard list rule)

- Done: 76 pictures in `design/images/` redrawn from the sheet copy (version `1797729891-ea6c`), so they show cyan and the scrolling list on 11.1. The leaderboard list rule is in `CLAUDE.md`, `spec/index.html` and `docs/DECISIONS.md` (D99).
- Left: the Communities view (11.2) still has its short list on the sheet. The owner has not confirmed that a person in the top three is left out of the list.
- Stopped at: pull request open, waiting for the owner.

## 21 Dec 2026, helper (sheet copied: cyan is back)

- Done: live design sheet version `1797729891-ea6c` copied into `design/canvas/` (56 board files and `canvas.json`) and `sheetdata.json`; `boards.mjs` run. Board 2.1: cyan `#74E4DF` for XP, leaderboard and challenges; dimmed on the map `#61BDBA` (8.9 to 1 on bg). `CLAUDE.md` colour row and challenge wording, `spec/index.html` and `design/README.md` set back to cyan. Not touched: `app/`, `docs/STATUS.md`, `MILESTONES.md`, `DECISIONS.md`.
- Also changed on the sheet, not turned into rules: leaderboard people board 11.1 now has a line saying how many are above and below you and a scrolling list (up to 49 above, 50 below, opens on your row); board `PaletteTwo` and the page `Old, do not build` are gone. 1.4 now records that soft blue was tried and dropped.
- Left: pictures in `design/images/` not redrawn (the boards need the Claude Design runtime); `D97` in `docs/DECISIONS.md` and the app theme need the PM; the app theme was already cyan.

## 20 Dec 2026, helper (N7 Going on the community page)

- Done: finished `n7-going`. Merged main (one conflict, `n6a-fixes.test.tsx`, kept main's tests and the new "(12.6)" title). Going on the next-event card shows to a member, or an organiser (13.1), who has not answered, when the event is open to all, to come and has places left; otherwise See the event. Board 12.4 starts with Ayesha not having answered. Added tests for the organiser and for already going, past, cancelled and full events. Type check and both test files pass.
- Left: owner looks at 12.4, 12.5 and 13.1 on the phone. Zara's own place on 13.1 is going in the invented data, so 13.1 shows See the event there; left alone.

## 20 Dec 2026, helper (PR 70 up to date with main)

- Done: merged `origin/main` into `n8-map`; one conflict, `app/__tests__/explore.test.tsx`. Kept main's one-café-per-swipe tests (PRs 73, 74) and PR 70's challenge copy for Juniper ("Challenge: Try 3 partner cafés you have not visited"); no app code changed. Explore, map and season-world tests pass; type check clean.
- Left: owner checks board 5.1 on the phone (seven cyan cafés; Grove, Lantern, Oakline and Ferrow pink). Lint shows only line-ending noise on this Windows checkout.

## 20 Dec 2026, PM 7 (handover)

- Done: PR 53 (N8 leaderboard and challenges) merged on the owner's word after main was merged in, checks green and a phone check. Records PR 80 (old instructions cleared out) by a `builder` helper on Sonnet, about 36,000 tokens. On the owner's word removed four old worktrees, 115 local branches already in main, and the remote branches `design-cup-punch-slots` (`d72720c`), `n1-shared-parts` (`69b5adf`) and `n7-fixes` (`8e83481`), each a few commits not in main. Kept `vibrant-gould-4b5c14` and `m1b-components-gallery-62c8c5` on the owner's word. Session about 4.4M tokens.
- Left: PR 70, `n7-going`, `n6b-profile`, N10, N11. The owner chooses the order.

## 20 Dec 2026, design assistant (sheet copied into the repo)

- Done: on the owner's word, the live design sheet (version `1797715639-3fa3`) copied into `design/`: 451 boards, 222 pictures redrawn, `sheetdata.json` rebuilt from the notes, `BOARDS.md` and the spec's Screens section regenerated. `boards.mjs` gained two states, proposed and changed, for boards the owner has not approved.
- Decided: D98, on the owner's word: hangouts, the person page, asking for a community, the organiser's way in, the wallet icon and the Hangouts tab are in Phase 1. Their rules are now in `CLAUDE.md` and `spec/index.html`; one line of `docs/STATUS.md` was corrected.
- Left: a milestone and a server data model for these features (PM). 18 questions on board 1.4 stay defaults.

## 20 Dec 2026, helper (records cleanup)

- Done: old prompts and M1/M2 screenshots moved to `archive/`; two new design requests added to `design/prompts/`; `docs/BUILD-BRIEFS.md` reworded for D96; `app/README.md` map line fixed; root `.ignore` added.
- Left: owner decisions on old worktrees and branches; `CLAUDE.md` design rules slimming waits for the owner's approval of the 19 Dec changes.

```

## 18 Dec 2026, PM 6 (handover to PM 7)

- Done: the `builder` helper type is offered. PR 68 (N9b café owner fixes) merged on the owner's word after main was merged in, checks green and a phone check; done without a helper, about 1.5M tokens. Records PR 78.
- Left: PR 53, PR 70, `n7-going`, `n6b-profile`, N10, N11. The owner chooses the order.
- Stopped: the owner asked for a new PM. Hand-over note `HANDOVER-PM7.md` in the PM notes folder; the repo alone is enough.

## 9 Dec 2026 · Claude Code · <who ran it>
Changed: ...
Decided: ... (IDs from DECISIONS.md)
Next: ...
```

## 18 Dec 2026 · Claude Code · PM 4 (handover)
Changed: PR #75 (records, D95, D96) merged. One general helper fixed five of PR #66's leftovers (about 4.3M tokens in 45 steps, 60% of it the 59k starting load re-read each step). Added the narrow helper `.claude/agents/builder.md`. Gmail and Claude Docs connectors switched off for the account (owner).
Decided: the design rules stay in `CLAUDE.md` (a helper that skips them costs more than they do).
Next: a fresh PM tests `builder` on PR #66's 13.1 and 13.10, with exact files and lines in the brief.
Stopped: branch `pm4-handover`, after the commit that adds this entry. Handover note in the PM notes folder.

## 18 Dec 2026, helper: owner's phone check of PR #66 (`n9a-organiser`)

Changed: Lora headings no longer lose the bottom of g and y on Android: `Text` gives every Lora variant a little room below on Android (padding with an equal negative margin, so the layout does not move). 13.10: the note "They get a push either way..." now follows the card inside the scroll instead of sitting fixed at the bottom, so every request can be reached. The women's reading evening is now 11 days out, not 25.

Decided: Nothing.

Next: The owner checks the headings, 13.10 and the event date on the phone at normal and largest text. Still open from before: 13.1 stacked buttons at 200% text and 13.6 "Tonight 9 to 11 pm".

Stopped: `n9a-organiser`, after the commit that adds this entry and the preview update.

## 18 Dec 2026, helper: N9a leftovers (`n9a-organiser`, PR #66)

Changed: Merged `main` (Explore map PRs #73, #74; one test conflict, main's side). Organiser boards start at the normal start place, so walk times match the map and page 12. 13.5 and 13.8: Date, Starts and Ends no longer collapse onto each other at large text; the Capacity label wraps above its stepper; a long event name in Your requests pushes its chip to the next line. 13.7: no cross on Cancel event. Book swap evening is now 9 days out, not 30.

Decided: Nothing.

Next: Still open: 13.1 stacked buttons at 200% text, 13.10 last request cut off, and 13.6 "Tonight 9 to 11 pm" (the code already writes that line as "Tonight 9 to 11 pm · Juniper"; the PM should say what is wrong on the phone). Check all on the phone at 360px and 200% text.

Stopped: `n9a-organiser`, the commit after the merge of `main`; next step is the three open points above.

## 18 Dec 2026 · Claude Code · PM 4 (records)
Changed: Branch `claude/pm4-records-655c25`. `STATUS.md` rewritten for the new way of working and the paused work (PRs #53, #66, #68, #70; branches `n7-going`, `n6b-profile`). D95 (map swipe) and D96 (one PM, helpers inside it, owner judges on the phone) added; D46 and D69 superseded; D72 no longer has the design session managing the PM. `CLAUDE.md` "Keeping this repo current" rewritten for D96, without the Opus-workers rule. `MILESTONES.md` no longer says N2 to N10 run side by side.
Decided: D95, D96 (owner, 18 Dec 2026).
Next: the owner's answer on testing a narrow builder helper on PR #66's leftovers.
Stopped: branch `claude/pm4-records-655c25`, after the commit that adds this entry.

## 18 Dec 2026 · Claude Code · worker (map-swipe trial)
Changed: Branch `map-swipe`. A swipe on the Explore map now moves exactly one café once it has gone 12px, on the camera spring through the same move as a tap on a café further away; a swipe while it moves goes one on from its target. The wrong way at an end it still stretches and shows the hint. Flick and 96px-per-café drag removed from code, tests, CLAUDE.md and the spec.
Decided: Owner, 18 Dec 2026 (in their words: one café per scroll, same animation as a tap; keep the stretch). Needs a new entry in DECISIONS.md, by the PM.
Next: Owner tries it on the phone from the "map-swipe: trial" preview update; PM records the decision and merges if it is right.
Stopped: branch `map-swipe`, after the commit that adds this entry.

## 18 Dec 2026 · Claude Code · worker (map-smooth trial)
Changed: Branch `map-smooth`. Explore map performance only: all rows in one world layer moved by one transform from the same value as the streets; each row's own layers change only as they fade; the screen hears of the café in focus once the map is at rest; café icons are images drawn once, not a Skia canvas each.
Decided: Nothing new. The card under the map now changes when the map comes to rest, not mid-drag.
Trial 2: the owner saw the icons jitter on smooth streets. The streets canvas was redrawn every frame, and a TextureView's new picture shows a frame after the views move. On phones each street band is now a canvas drawn once inside a world layer moved by the same transform as the cafés; the web keeps one canvas.
Next: The owner judges it on the phone. Frame rate not measured on a device. The wrong-way hint still renders once mid-drag.

## 17 Dec 2026 · Claude Code · worker (N9b, café owner)
Changed: Branch `n9b-owner`, PR #62. Boards 14.1 to 14.9 under `/owner/[cafeId]`: the week's numbers, first week, event request (the same answer as on the counter phone), reviews with reply and report, icon and colour. A new `owner` part of the world; a saved look shows on every screen and the map (`withSavedLooks`). 32 tests.
Decided: Nothing new. Save on 14.8 is off until the look changes; the board draws it on.
Next: `n9b-fixes`. The link from Profile (7.4) is N6b's; until then only the preview boards open these pages. Not checked on a phone.

## 17 Dec 2026 · Claude Code · worker (N6a, sign in and Home)
Changed: Branch `n6a-home`, PR #49. Boards 6.1 to 6.10, 7.1 and 7.2, signed-out Home, and the app starting on the map when nobody is signed in. Both ways in (counter card and community invite) are tested end to end on the simulated world. Rules in `src/lib/signIn.ts`.
Decided: Nothing new. 6.7 shows +50 XP (10 for the drink, 40 for a first visit), where the board says +10.
Next: `n6a-fixes`, the design fixes. `/profile/help` is N6b's; `/leaderboard?show=challenges` and `/leaderboard/challenge/[id]` are N8's. Not checked on a phone.

## 17 Dec 2026 · Claude Code · worker (N7, communities and events)
Changed: Branches `n7-world` and `n7-rules` (the communities and events world, PRs #50 and #56), then `n7-communities` (boards 12.1 to 12.14, PR #55): the tab, community page, event page with the host café's street, settings, leave, report, and the name question. 23 screen tests.
Decided: Nothing new. Dates follow the simulated world, not the boards' 29 Oct.
Next: `n7-fixes`, the design fixes. The four organiser buttons on 13.1 open `/not-built` until N9a, and Help from the event page until N6b. Not checked on a phone.

## 17 Dec 2026 · Claude Code · worker (N5, counter phone and staff scan)
Changed: Branch `n5-counter`, PR #52. Pictures of every board on pages 15 and 16 compared with the boards; the screens already followed them, so only the differences changed: the café icon beside "Tap your name" (the simulated `counter_staff` sends `cafe_look`), the Customer added line in main text, and a fake camera in `shoot-boards.mjs` so 16.1 shows the scanner. The two-tap test is kept. Pictures in the PM notes folder, `shots/N5`.
Decided: Nothing new.
Then 17.1 to 17.4 on N7's data, in a second pull request: a scan during an event asks `eventScan` and checks someone going or a walk-in in with the visit (perk and event XP), with or without a drink, else a normal visit; an owner on shift answers event requests from the scanner, with a perk or a reason. The scan answer now carries the customer's id; a shift carries its person's role.
Both pull requests are merged (#52, #58). Then `n5-fixes`, the design fixes: the counter calls a card by the café's short name ("Grove card"), the PIN pad stands near the foot of the screen, the Owner chip goes under the name at large text, and two more 17.1 boards (the reason step, an owner's scanner with a request). `shoot-boards.mjs --scroll` adds scrolled pictures at 200% text.
Next: The PM reviews `n5-fixes`. The real `card_state` and `counter_staff` need the short name when M5 wires them (no `brands.short_name` column yet). Not checked on a phone.

## 17 Dec 2026 · Claude Code · PM 3 (new design build), running handover
Changed: Took over from PM 2 after the pause. N7, N6a and N5 were started by the manager session, N8 by this one. Status page brought up to date. Merged N7's data (PR #50) after reading its rules; two gaps went back to N7 as `n7-rules` (PR #56, merged). Merged N5 part one (PR #52) after comparing its pictures with the boards, and published a preview update from `56eb477`. Then merged N7's screens (PR #55), sign in and Home (PR #49) and the counter's event screens (PR #58), and published a second update with the first two. Reviewed N8 (PR #53) and sent seven points back. The owner approved 9.4, N9a and N9b; all three started. Merged N9b's owner pages (PR #62) and merged the fixes for Home (PR #64), the counter (PR #65) and communities (PR #60, after one round back), and accepted 9.4 (PR #63). Organisers count on the community board (D74, owner); host staff too, as a default (D75). From now on the PM starts workers itself, after the owner types the go-ahead in the PM's chat. Started N6b on that go-ahead. Two green pull requests (#60, #64) together broke `main`'s lint; fixed in #71. Published update `115442ea` from `b6899b7`. N9a (#66) reviewed and sent back; N8 (#53) accepted pending a merge of `main`. New default D76. The internet dropped at about 10:05 pm; no work was lost.
Decided: Nothing new. The owner said to carry on at about 7:30 pm.
Next: The table and "Next" in `docs/STATUS.md`. This entry is kept current after every merge.

## 17 Dec 2026 · Claude Code · PM 2, pause at 7 pm
Changed: Merged the last map fix (PR #42), so N1 to N4 are complete except 9.4. Made the one test build the owner allowed, from `b775f29`; it finished at 4:39 pm and updates can reach it. Walked the main journeys on `main` in a browser: map, café sheet, check in, wallet, redeem, sign in and the counter's scan result work. 1,033 tests pass. Records only after that.
Decided: Nothing new. N5 to N11 did not start: the app does not let a session that another session started open new ones while the owner is on Remote Control.
Next: Wait for the owner to say carry on. Then "Next workers" in `docs/BUILD-BRIEFS.md`, N7 first, started from a session the owner opened or in the desktop app. Not checked: anything on a phone. Stopped on branch `pm-status-8` after the commit adding this entry.

## 17 Dec 2026 · Claude Code · worker (N1, native packages)
Changed: Branch `n1-native`. Added `expo-image-picker` (photo library only, no microphone, storage permissions blocked on Android), `expo-notifications` (shown on the phone only: `enableRemoteNotifications: false`, so no push entitlement) and `expo-network` (no plugin; it adds the network state permission). No `expo-clipboard`: no board copies text. Permission texts say Commotion; the image picker's camera text matches the scanner's. Jest stand-ins for all three and `__tests__/app-config.test.ts`. No screens. Android prebuild runs clean locally; 1,021 Jest tests pass.
Decided: Nothing new.
Next: The PM reviews the pull request. The next native build carries these; not checked on a phone.

## 17 Dec 2026 · Claude Code · worker (N1, shared parts)
Changed: Branch `n1-shared-parts`, PR #27 (A to C, merged), then `n1-tools` (D and E). A: tokens to boards 2.1 to 2.3 (white for cafés and ratings, cyan for XP, no lime, six building paints, type and weights). B: café icons, eight buildings in six paints ported from `design/source/cafes.js` into `src/lib/cafeIcon/`, drawn by `CafeIcon` (SVG) and on the map by cached Skia pictures; the glass hut is gone; every invented café has its look. C: every part on board 3.1 plus 3.3, 3.7, 3.10 and 3.11 in `src/components/ui` and `src/components/map`, all on `/gallery`. D: `scripts/shoot-boards.mjs` (Chrome over DevTools, no new package) and `/preview?board=5.1&text=2`. E: boards, data types, sim types, reads, seed, invented data and the gallery split into one file per page group, boards labelled by their new numbers. Lint, typecheck and 961 Jest tests pass. Gallery pictures at 390, 360 and 360 with 200% text are in the PM notes folder, `shots/n1`.
Decided: Nothing new. Where the boards and `CLAUDE.md` differ, the boards won on looks; listed in the pull request (the Open chip, old to new board numbers).
Next: The PM reviews PR #34, which has main merged in with N2, N3 and N4 carried into the split files (N3's reviews keep their own `sim/reviews.ts` and `reviewTypes.ts`). Workers take `src/data` and the boards from it. Not checked on a phone or with a screen reader. Stopped after the commit adding this entry.

## 17 Dec 2026 · Claude Code · worker (N3, the café)
Changed: Branch `n3-cafe`, PR #33. Boards 8.1 to 8.13 and the reviews part of the world (`sim/reviews.ts`) with its rules tested. New routes `/explore/reviews/[id]`, `/write-review/[id]`, `/report-review/[id]`.
Decided: Nothing new. Staff cannot review any café of their own brand.
Next: Pictures at 200% text with the board tool. Left for N10: the no-internet cases of 8.8 and 8.11. Small differences are listed in the pull request.

## 17 Dec 2026 · Claude Code · worker (N2, Explore map)
Changed: Branch `n2-map`, PR #32. Boards 5.1 to 5.11 and the additions 4.3 to 4.5: streets in bands that move with the cafés, marks by D67, the rule that picks the additions (`lib/map/additions.ts`).
Decided: Nothing new.
Next: Branch `n2-fixes`: a band of streets can be missing on first open, 200% text pictures. Speed can only be judged on a phone.

## 17 Dec 2026 · Claude Code · worker (N4, check in and wallet)
Changed: Branch `n4-wallet`, PR #31. Boards 9.1 to 9.3 and 10.1 to 10.5. The PM fixed the data layer dropping a café's building and paint.
Decided: Nothing new.
Next: 9.4 once N7's events part is in `main`.

## 17 Dec 2026 · Claude Code · worker (N1, shared parts and café icons)
Changed: Branch `n1-shared-parts`, PR #27. Colour tokens, the eight café icons in six paints, the parts on 3.1 to 3.11. Then `n1-tools`, PR #34: the board picture tool (`app/scripts/shoot-boards.mjs`) and the data split by page group.
Decided: The Open chip is plain, as board 3.1 draws it.
Next: `n1-native`: the native packages the test build needs.

## 17 Dec 2026 · Claude Code · PM 2 (new design build), handover
Changed: Recorded the owner's answers (D71, D72), released the held boards, brought in the redrawn boards with the new 12.14. Merged N1 to N4 with their design fixes (PRs #27, #31 to #34, #36 to #38, #40, #42) after checking them against the boards. Main has 1,016 passing tests.
Decided: D71, D72. The owner said yes to one new test build (free limits only, no store). All work pauses at 7 pm on 17 Dec 2026 until the owner says to carry on.
Next: The table in `docs/STATUS.md`. Start N7 first, because N4 (9.4), N5, N6a and N9a read its events data. Make the test build by about 5:30 pm from what is merged and working (`docs/PREVIEWS.md`). Compare a group with its boards before merging: the workers' pictures are in the notes folder of the design session, under `shots/`, and `app/scripts/shoot-boards.mjs` takes new ones. Groups that edit the same file in `src/data` conflict: after each merge, tell the running workers to merge main.

## 17 Dec 2026 · Claude Code · PM (new design build)
Changed: Merged the rename to Commotion (PR #23, which brought in PR #7). Recorded the approved design sheet: decisions, rules, milestones, status and spec; the new boards, their notes and a picture of each in `design/`; the old canvas and the old status page in `archive/`. The spec now shows pictures of the boards in place of its own drawings.
Decided: D64 to D70, all from the owner's words on 16 and 17 Dec. D6, D7 and D62 are superseded. The 21 design questions are listed in `DECISIONS.md` and stay open.
Next: `docs/STATUS.md`, "Current task".

## 16 Dec 2026 · Claude Code · PM (rename to Commotion)
Changed: Branch `rename-commotion`. Everything a person reads says Commotion: the app's name and copy, staff mode, the admin, the sign-in and invite messages, `CLAUDE.md`, the spec and the docs. New migration `20261216120000_customer_name_commotion.sql` changes the counter's name for a customer with none to "Commotion member". Brought in `docs/BRAND-NAME.md` from PR #7. Kept on purpose: the repo, app ids, Expo slug and link scheme, Supabase project, storage keys, the `caffe1:` pass format and the WhatsApp template names, as changing them breaks installed apps or accounts. Old log entries, design prompts, `archive/` and applied migrations are history and stay as written.
Decided: The app is called Commotion (D1). The production app id (D42) is still open.
Next: After the merge, push the migration and redeploy `send-sms` and `staff-add-customer` on `caffe-dev`. The app's name and permission texts are native, so the phone needs a new preview build before the next update can reach it. The design canvases still say Caffe. The owner has a lawyer clear the name before launch.

## 15 Dec 2026 · Claude Code · worker (S2, part C, the staff screens)
Changed: Branch `s2-staff-screens`, PR #22. Boards 12 to 15 and 21 to 24 on the simulated world and the test server, through the same `CounterSource` (adding a customer is the `staff-add-customer` edge function there). Scan then Add is two taps, counted by a test. Redeem stays on the result, and "Add drinks from this order" puts the same order on the new card. Undo, its confirmation and refusals, reward problems, and adding a customer with each result are in. On the world only, the scanner has a marked "Simulated scan" with the customers and the problem codes, read as the camera reads them. The camera runs only while the counter is the screen showing. Pushes and the invite wait for the customer's side. Coffee cups replace `PunchCells`. `/preview` "Staff and counter" has 39 boards. Lint, typecheck and 917 Jest tests pass. The web build was checked at 360 wide and at 200% text, the part B screens too; that check changed the scan frame (it fits the space there is), the number field (centred) and the scanner's top row (wraps at large text).
Decided: The PM's answers to the five questions. Canvas differences for S5 are in the pull request.
Next: The PM checks and merges PR #22 (it replaces PR #11) and pushes the `staff_scan` preview migration to `caffe-dev`. The preview update "s2: staff and counter screens" is published from the branch's last commit once CI is green; its group id is in the pull request. The world on the phone starts again once after it. Not checked: on a phone (camera, torch, haptics, motion), with a real screen reader, or against the live test server (tests use a stand-in). S3 adds boards 16 and 17. Stopped after the commit that brings the admin's copy of `phone.ts` in line with the app's.

## 15 Dec 2026 · Claude Code · worker (S2, part B, the counter phone)
Changed: Branch `s2-staff-screens`, PR #22. Boards 18 to 20 and 11b's counter row, on the simulated world and the test server through one interface (`app/src/lib/counterSource.ts`); production only ever gets the server. The world has a new part, `counter` (phones, PINs, wrong tries and blocks, shifts, the owner signed in there), with the server's rules in `sim/rules/counter.ts`. Grove's staff are Hina Saleem (owner), Bilal Ahmed and Sana Javed. `/preview` plays the counter of five cafés beside the customers, lists the PINs and has a "Staff and counter" section with 13 boards; a "Preview" bar under the counter's screens leads back (dev and staging). The shift and the 10-minute lock live above the screens (`lib/counterShift.ts`), so switching sides keeps a shift. Lint, typecheck and 825 Jest tests pass; the web build was checked at 360 wide. No preview update yet.
Decided: The PM's answers to the five questions; canvas differences for S5 are listed in the pull request.
Next: The PM checks part B. Then part C, the staff screens (boards 12 to 15 and 21 to 24), with the marked simulated scan, and one preview update at its end. Not checked on a phone, at the largest font or against the live test server (tests use a stand-in). The world on the phone starts again once after the update. Stopped after the commit adding this entry.

## 15 Dec 2026 · Claude Code · worker (S2, part A)
Changed: Branch `s2-staff-screens`, cut from `m4-staff-mode` at `b16982b`, with `origin/main` merged in (S0, S1, the simulated world). Package files are main's; `jest.setup.js` keeps both the camera and the updates stand-ins. No screen changed. Lint, typecheck and 760 Jest tests pass.
Decided: Nothing. The plan and the open questions, each with a suggested answer, are in the draft pull request, which replaces PR #11.
Next: The PM answers the questions. Then part B, the counter phone on the simulated world (boards 18 to 20), and part C, the staff screens (boards 12 to 15 and 21 to 24). Stopped after the commit adding this entry.

## 15 Dec 2026 · Claude Code · worker (simulated world, part B)
Changed: Branch `sim-world`, PR #21. The simulated world (D63) is in `app/src/data/sim/`: one state in seven parts, saved on the phone in chunks (no new package), started again by Reset at 5 pm today. Rules are plain functions in `sim/rules/`, one per server function (`staff_scan`, `staff_record_visit`, `staff_redeem_reward`, `staff_undo_visit`, add by number), answering in the server's own shapes. S1's screens (sign-in, profile, Home, Explore, list and search, café page, check-in, Wallet, redeem) read it and update when it changes; the scenarios are gone. `/preview` has the world's controls (services, play as, location, clock, counter, messages, reset) and the boards, each of which resets the world first. Banner for WhatsApp messages and notifications. Production gets `emptySource`, with tests. Lint, typecheck and 704 Jest tests pass. Before the review fixes, the world and screen tests also ran as if on three other dates, and the web build at 360 wide was checked: check-in, reward, redeem, reload, sign-in with a banner code.
Decided: The PM's two answers (boards reset the world; the clock starts at 5 pm and runs). Points for the PM are in the pull request, among them: Hira's counter visit earns 50 XP, so board 2b shows her rank; the world starts with Ayesha at Grove.
After the PM's review of a2cfb97: the simulated barista waits for the next code when the one showing was used already, so a second check-in straight after the first works; the Explore map keeps its place when a new fix leaves the cafés in the same order; Home says "Check in to join" to someone who has never checked in.
Next: The PM merges PR #21 and the owner tries the preview update on the phone. S2 puts the counter phone on the world: `playAs` and the rules are ready for it, and the M4 counter screens still need a client in simulated mode. Not checked on a phone or at the largest font.

## 15 Dec 2026 · Claude Code · worker (simulated world, part A)
Changed: Branch `sim-world` from `main` after PR #15 merged. Part A only: the plan for the simulated world (D63) is in the draft pull request's description. No app code yet.
Decided: Nothing yet. Two questions for the PM in the pull request: do board buttons on `/preview` reset the world first, and does the simulated clock start at 5 pm or at the phone's time.
Next: The PM answers and gives the OK for part B (build the world, move S1's screens onto it, tests, CI, preview update). Stopped after the commit adding this entry.

## 15 Dec 2026 · Claude Code · worker (S1, step 5, list and search)
Changed: Explore ranked list and search 5a to 5c with invented data on branch `s1-customer-screens` (draft PR #15), commit `d1db530`. Route `explore/list` from the map's "Show as a ranked list"; the Map and List switch, the mini map and Back return to the map; Events on opens a marked not-built page. Open now and My cards are one shared state for map and list. `app/src/lib/ranking.ts` is the ranking rule; invented ranks per neighbourhood and city come from it ("New" under 5 reviews), so Grove is now #2 in Lahore. Search (`app/src/lib/search.ts`): letter case, part words, Roman numerals, neighbourhood rows with counts, 5c with Clear search. `DataSource` gains `rankedCafes` and `searchCafes` (empty in production); eleven invented cafés in Gulberg II, Model Town and DHA Phase 5, in list and search only. Preview page has "List and search". Local checks (CI off): typecheck, lint and format clean; 601 Jest tests pass; web checked at 360 wide. Published as preview update group `2f2356de-92f5-4282-b0e8-b07d535fd8e2` (Android `01a27718`), runtime `cbe23e99`; no new build needed. Not checked on a phone or at the largest font.
Decided: Nothing new. For the PM (PR #15, "For the PM (step 5)"): ranks changed with the rule; board counts differ from the data (5b 12 cafés, 5a review counts, Saltbox "New"); "#2 in Gulberg" may confuse now Gulberg II exists; copy built plainly where the canvas has none.
Next: PM verifies PR #15; the owner checks 5a to 5c on the phone (Preview, "List and search"). Then the simulated world step. Last code commit `d1db530` on branch `s1-customer-screens`; stopped after the commit adding this entry.

## 15 Dec 2026 · Claude Code · worker (S1, step 8, map crash fix)
Changed: The map crashed on the owner's phone while scrolling (build `771a61e3`), after lag and jitter. Commit `8f693be` on branch `s1-customer-screens` (draft PR #15), JavaScript only. Likely cause: the map re-rendered at each focus change mid-drag, and each render made a new pan config, so Gesture Handler 3 re-sent it to the phone and rebuilt its UI-thread handler during the drag; every row also redrew its Skia hut (lag), and the card's height moved the front row (jitter). Fixed: gesture configs made once (map pan, card swipe, sheet pans, press); rows, labels, marks memoised, each hut's canvas in its own memoised layer; the map memoised with stable callbacks; the card's height only grows per kind; the card is no longer a live region. Dev and staging crash catcher: a fatal JS handler and a root error boundary keep the last error in secure store, and Home shows it with Share and Dismiss (no clipboard package, so Copy is through Share). New tests `map-renders` (4 of 5 fail on `c1c61c9`) and `crash-log`. Local checks: typecheck, lint and format clean; 539 Jest tests pass. Published as preview update group `bbf134ac-a225-4a99-9830-8234831a3fbd` (Android `01a276d9`) on build `771a61e3`. Not checked on a phone.
Decided: Nothing new. For the PM (PR #15, "Crash fix and crash catcher"): a native crash leaves no record; Sentry or `expo-clipboard` need a new build; with many more cafés the map should mount only nearby rows.
Next: The owner reopens Caffe twice, scrolls the map hard, and if it closes sends the error Home shows. Last code commit `8f693be` on branch `s1-customer-screens`.

## 15 Dec 2026 · Claude Code · PM (handover 3)
Changed: Ran the motion and map redesign: D56 motion and D57 Explore, first as a street (PR #18), then the owner's scroll-up map (PRs #19 and #20, canvas `1797283057-feec`). Moved the account set-up notes into `docs/ACCOUNTS.md`. S1 step 6 (check-in) accepted on the phone. S1 step 7 (Wallet) built and reviewed, with Route sent back to open Google Maps (D57); update `0251cf08`, now also in build `771a61e3`. S1 step 8 ("fix the map"): native packages, the motion kit on the UI thread, haptics, brightness, location and Explore as the scroll-up map; new preview build `771a61e3` installed by the owner. It crashes while scrolling, so it is back with the step 8 worker for a crash catcher and fix. GitHub Actions stopped on 15 Dec (free minutes used up); checked the repo and its history for secrets and personal data before the owner makes it public (none found). Workers ran checks locally meanwhile.
Decided: D57 rewritten (scroll-up map; D58 and D59 folded in), D61 and D62 defaults, D63 confirmed (whole app with simulated services, one change list in S5).
Next: Read `docs/STATUS.md` Next. Open sessions: the step 8 worker `local_885abc30-b961-4a05-b09b-4b6e45df4f33` is working on the crash (its notes come to the PM that started it; the owner can attach it to the new PM). The step 7 session is completed and waits only for the owner's phone check of Wallet. Briefs for steps 4 to 8 are in the PM notes folder outside the repo; the step 8 brief is also in the PR #15 description. Delete these worker sessions once PR #15 merges: the step 4, 6, 7 and 8 sessions. The designer session `local_a55c39f5-f1ac-44d0-af83-c96370af96e6` is merged and recorded: delete it, after asking the owner. Stopped after the commit adding this entry.

## 15 Dec 2026 · Claude Code · worker (S1, step 8)
Changed: The map fix on branch `s1-customer-screens` (draft PR #15). Part A (`53bad43`): Reanimated 4 with worklets, Gesture Handler 3, expo-haptics, expo-brightness, expo-location and expo-camera; location while in use only; `WRITE_SETTINGS` blocked. Part B (`53bad43`, `d073bae`): the motion kit on Reanimated (springs, press on a Gesture Handler tap, flick, rubber band, reduced motion), real haptics, brightness up on the 7a pass and 8d code. Part C (`c1c61c9`): Explore is the scroll-up map (D57). `components/map/ScrollMap.tsx` with its rules in `lib/map/scroll.ts`: one café per row, 96px huts, the front café in focus, a drag moves one café per 96px on the camera spring, flicks carry at most 3, the ends stretch, the wrong-way hint, Next and Previous café actions. A new card over the map (café, nothing open, events C1a to C1c), filters that fade and close up, community marks with Events on (2, then +N), location off (3e) with "Turn on", 3f at 360px. The café sheet is rebuilt on Gesture Handler and Reanimated. The old pan, pinch, zoom, clusters, camera, Skia map scene, dashed walk and `RouteCard` are gone. Invented data now matches the board's ten Gulberg cafés plus Ferrow. Preview has 3a, 3b, 3d, 3e, 3f, My cards, C1a to C1c. Local checks (GitHub CI is blocked by billing): typecheck, lint and format clean; 526 Jest tests pass. EAS preview build `771a61e3` from `c1c61c9` (https://expo.dev/accounts/mzyxplx/projects/caffe/builds/771a61e3-3d3c-4261-bf38-44a370252978); the fingerprint changed, so the old build stops getting updates.
Decided: Nothing new. For the PM (PR #15, "For the PM (step 8)"): marks show only with Events on (boards) where `CLAUDE.md` reads as always; the "9 of 12" or "11 going" rule is invented; "1 of 11" because Ferrow stays for Wallet; the empty-filter copy is not on the canvas; the page after the sheet is still the native stack slide; the gallery sheet is still on RN Animated.
Next: PM verifies PR #15 and the owner installs the new build and runs the phone checks in the PR. Last code commit `c1c61c9` on branch `s1-customer-screens`.

## 15 Dec 2026 · Claude Code · worker (S1, step 7)
Changed: Wallet and rewards 8a to 8d with invented data on branch `s1-customer-screens` (draft PR #15). Wallet is a stack in its tab (`(tabs)/wallet/`: list, card `[cafe]`, reward `[cafe]/reward`) and the redeem code is `/redeem`. Rules in `app/src/lib/wallet.ts`: a reward expires 90 days after it is earned and says when in caution from 7 days before; where it is used comes from the brand (single café or chain, D48); a kept reward stays while the same order punches a new card; Wallet sorts rewards first (soonest expiry), then the fullest card, then the latest visit. Invented wallet: Lantern is a chain of two cafés with a reward expiring in 5 days, Grove at 4 of 6 with the board's history, Oakline 3 of 10, Ferrow started at the counter. "Open my card" (1d, café page), Home's cards and rewards, and "See my reward" (7b) now lead here. 8d reuses step 6's pass window, QR and countdown (`components/checkIn/PassCode.tsx`); the read-out digits are invented; nothing on the phone redeems. Cards arrive on the page spring (`ui/Arrive.tsx`), the 8c sparkle grows once, success haptic once per reward. After the PM's review, merged `origin/main` and made every Route button (8b, café sheet, café page) open Google Maps walking directions through `app/src/lib/directions.ts`, with only the café's coordinates in the link and a danger line if it cannot open; the `route` param into Explore, the sheet and page Route branch and the 3b preview item are gone. The Preview page has a "Wallet" section. 480 Jest tests; lint, typecheck and format clean; web checked at 360 wide and 200% text; CI green on `9adf62a` (pull request run; the push run was cancelled by step 8's push to the same branch). Published as preview update `0251cf08-7cad-4f42-a028-144f49526465` (replaces `57a6fdb4`).
Decided: Nothing new. For the PM (PR #15, "For the PM (step 7)"): the read-out code and the redeem QR need a server decision before M5; 4e's "Punches can only be redeemed at Grove" is wrong for chains; 8a's "Punches stay with the café" for chains; 8a plain cards have no border where `CLAUDE.md` says list cards have a line border; the map still draws a dashed walk for a picked café (step 3 drawing code, left for the Explore rebuild).
Next: PM verifies PR #15 and the owner checks 8a to 8d on the phone (Home, grey status lines, Preview, "Wallet"). Odd or left: pages slide in with the native stack, not the page spring, until gesture packages are in a build; a chain card's Route goes to the brand's first café until the card knows the customer's location; Lantern says "1 free drink" and the others "standard drink" (known wording issue). Last code commit `9adf62a` on branch `s1-customer-screens`.

## 14 to 15 Dec 2026 · Claude Code · worker (S1, step 6)
Changed: Check-in 7a to 7c with invented data on branch `s1-customer-screens` (draft PR #15). Pass: 30-second code windows, a linear pink bar on the native driver, the countdown, a 120 ms cross-fade for each new code; the code text sits behind the data layer (`CheckInPass.codeFor`, invented in the real `caffe1:` shape). 7c shows when the app comes back from the background, or the phone is unlocked, after the window has passed. 7b: cups land one by one, a full card turns into a reward and the rest go on a new card, XP counts up in lime, with the barista and the time. Home and the café sheet open the pass at their café. Motion tokens (D56) in `app/src/theme/motion.ts` with the spring conversion; the shared press in `PressableScale` (Button, Home cards); `app/src/lib/haptics.ts` silent for now. The Preview page has a "Check in" section. 427 Jest tests; lint, typecheck and format clean; web checked at 360 wide and 200% text; CI green. Published as preview update `84560505-e53e-469c-8747-30525c931df4`.
Decided: Nothing new. Defaults for the PM to confirm (PR #15, "For the PM (step 6)"): when 7c shows; the brightness line is left out until a brightness package is in a build.
Next: PM verifies PR #15 and the owner checks 7a to 7c on the phone (Home, grey status lines, Preview, "Check in"); then step 7 (Wallet and rewards) in a new session, where "See my reward" on 7b gets its screen. Odd or left: the Components board still says buttons scale to 98% (built from the Motion board's 97%); chips, toggles, the stepper, the PIN pad and the tab bar keep their own press; the Motion board puts a pink border on the filled card, 7b draws it on the reward box (built as 7b); the café sheet still snaps with 280 ms ease out. Last code commit `3e9d627` on branch `s1-customer-screens`.

## 14 Dec 2026 · Claude Code · designer (canvas), UX laws fixes
Changed: Canvas `1797283023-a43a`. New test 8 and 8b on the tests page: test 7 with the 20 UX laws fixes. The owner then had all but the burgundy card button applied to `Explore` (3a to 3f, C1a to C1c, café sheets): no headline (header 184px, taller map), a hint "Swipe down for cafés further away" after swiping up at the nearest café, and swiping the card up opens the full café page. A tap still raises the peek, as the owner decided earlier. Map guide, Motion board (two new rows), `CLAUDE.md` and the spec updated.
Decided: Owner: apply the test 8 fixes except the main button in the card.
Next: PM reviews PR #19. Stopped after the commit adding this entry.

## 14 Dec 2026 · Claude Code · designer (canvas), map redraw
Changed: Canvas `1797281360-f973`. `Explore.dc.html` is now the scroll-up map (from test 7) with states default, nothing, nolocation, events, eventsTwo, eventsNone and props focus, width, height, card, sheet. 3a default, 3b Lantern in focus, 3d nothing open, 3e location off, new 3f at 360px (three columns of cafés, list button moved to the top bar, `TabBar` takes a width); 3c clusters removed. C1a to C1c (`ExploreEvents`) and the café sheets 4a to 4f now sit on the same map; Route opens Google Maps on the sheet, café page and card detail. Map guide and Motion board updated (pan, pinch, zoom, clusters and the drawn route gone). `CLAUDE.md` and the spec: Route, Explore map, filters, café sheet, pink token, map motion and reduced motion.
Decided: Owner, via the PM: tapping the café in focus raises the sheet at peek and swiping up opens the full page; filtered-out cafés are not on the map; with location off the best ranked café is at the front; Route opens Google Maps. The 20-laws fixes are not applied (owner's call).
Next: PM reviews PR #19 and records the four answers in DECISIONS.md. Stopped after the commit adding this entry.

## 14 Dec 2026 · Claude Code · designer (canvas)
Changed: Built `design/prompts/street-and-motion.md` (D56, D57). The owner chose the flat street look over the street in depth. Canvas `1797274895-3214`. New interactive `ExploreStreet` (props: state, look, frozen, reducedMotion, pos, mapT, sheet, hint, routeT) with springs, swipes, tap above, order menu, filters, location off, nothing open, sheet peek to full and the Show all morph. Street boards 3a, 3b, 3d to 3h; storyboards 3c (next café, D59), 3i and 3j (Show all both ways); the old map boards kept as Show all 3m1 to 3m5 (Explore.dc.html now has Back to street, no headline). New guide "How the street behaves" next to "How the map behaves", and a Motion board (principles, tokens with drawn curves and springs, 12 interaction tables, haptics, reduced motion, limits). Main board Motion section is now a token summary. CafeSheet shows the street above the sheet. The Explore tab, the sign-in welcome link and the list switch ("Street") point to the street. Stickies under 3a and 3g mark D59 and D58 as defaults to confirm. CLAUDE.md gets street rules under Navigation and a Motion subsection; the spec gets a Motion card and the street in its Explore text (no new boards drawn there).
Decided: Flat street look (owner). Sheet snap moved from 280 ms ease out to the sheet spring, map easing from 320 ms to the camera spring, route ease out in place of linear. For the PM: D58 and D59 are still defaults; boards C1a to C1c (Events on) still show the old map header.
Owner follow-up (same day): keep it flat but make near and far stronger, the focus café larger with more presence on one side, and replace the grey road with the glowing pink route. Done: focus hut 172px (was 96px), cafés behind step back toward a far point, the grey road is gone and the route glows from you through the street; drag is now 160px per café. Storyboards, street guide and Motion board text updated to match. Second follow-up: the route is part of the ground grid and must not connect to café icons. It now walks the grid lines up the middle of the street with the cafés beside it (focus hut 164px to keep the lane clear), and the map routes (Map, MapKit, Show all) stop a grid step short of the hut. Third: the owner felt the street screen still looked wrong, so a new canvas page "tests" holds 10 static ideas for it (StreetIdea01 to 10) for the owner to pick from. The owner then asked for whole-screen structures instead: the tests page now holds six (ExploreTest1 to 6: map with a card carousel, full-screen café cards, a street from the side, neighbourhood diorama, radar, list with a live mini-map) and the ten ideas were removed. The chosen one will be worked on there before it replaces 3a. Then the owner asked for a mini map on the café list: ExploreList now has a fixed mini map strip above the ranked list, highlighting the first café, and its view switch is back to "Map". Finally the owner removed the street view: all street boards, the street guide and storyboards are deleted, and Explore, CafeSheet, MapGuide, TabBar, SignInWelcome, Map and MapKit are restored from before this session, with the customer and map pages laid out as before. The Motion board stays without its street and Show all parts (street and morph springs dropped, sheet back to peek and full). CLAUDE.md Navigation and the spec Explore text are back to the map; the Motion rules stay. Then, from the owner's screenshot of the map, test 7 (`ExploreTest7`) on the tests page: the map scrolls up only (drag down or wheel up moves up the map, camera spring, snaps one café per row), shows only cafés at the current 96px hut size and labels, no route or you dot, one café per horizontal row, the front café in focus (dashed ring, filled label) with its details in the card, the rest at half strength. The owner approved test 7 as the direction for the Explore map ("Yes this works") The owner then had it added to the map guide: "How the map behaves" now opens with a live test 7 phone and a "Scrolling up the map" section (scroll up only, one café per row, one café in focus, the card, only cafés, screen readers); at the owner's request the routes, clusters and camera cards were removed, and the section below is now "Huts and labels", shown on a still of test 7 with its old-map lines (zoom sizes, route, camera, half sheet) reworded for the scroll-up map (guide height 2380). The owner will guide the next step. For the PM: D57, D58 and D59 no longer apply.
Next: PM reviews the PR on branch `claude/design-street-motion-8e00f2`. Stopped after the commit adding this entry.

## 14 Dec 2026 · Claude Code · worker (S1, step 4)
Changed: Café sheet 4a to 4d and 4f and the full café page 4e, with invented data, on branch `s1-customer-screens` (draft PR #15). Tapping a hut opens the sheet (about 40% of the screen, the map above it); a swipe up, the handle or the name opens the page; Back returns to the map with the café still picked. "Route" shows the 3b route card. Explore is now a small stack (`app/src/app/(tabs)/explore/`), the picked café shared through `ExploreStateProvider`. Rules in `app/src/lib/cafe.ts`: check in within 150 m, ranked from 5 reviews, open, closing soon and closed. Call, Share, Open my card and See all reviews open a marked placeholder. `MiniPunchRow` cups are 14px, 3 apart. The Preview page has a "Café" section (4a to 4f, plus "you are here, after closing"). 383 Jest tests; lint, typecheck and format clean; web checked at 360 wide and 200% text. Published as preview update `3e8732db-0932-41c9-aa0d-875c72fc2fca`.
Decided: Nothing new. Defaults for the PM to confirm (PR #15, "For the PM (step 4)"): closing soon is the last 30 minutes; walk time is left off when you are at the café.
Next: PM verifies PR #15 and the owner checks 4a to 4f on the phone (Home, grey status lines, Preview, "Café"); then step 5 (list and search) in a new session. Odd or left: no-card and new-café page copy is not on the canvas, built plainly; 4e's "Punches can only be redeemed at Grove" may need "any Grove café" for chains (D48); the ui `Sheet` still draws the top line D49 removed (only the gallery uses it); 4e says "free drink" where the invented data says "standard drink". Last code commit `253444a` on branch `s1-customer-screens`.

## 14 Dec 2026 · Claude Code · worker (S1, steps 1 to 3)
Changed: Screens with invented data on branch `s1-customer-screens` (draft PR #15). Step 1: data layer `app/src/data/` (invented data in dev and staging only, a test checks production gets nothing), sign-in 1a to 1d with the countdown states, the `/preview` page (tap the grey status lines at the bottom of Home), floating café, welcome animation, coffee cup slots (D53). Step 2: tab bar and Home 2 and 2b. Step 3: Explore map 3a to 3e, one Skia canvas with views over it for labels and taps; pan, pinch and double tap with `PanResponder` (no new native package); the maths is in `app/src/lib/map/` and tested without drawing. 323 Jest tests; lint and typecheck clean (the welcome screen's "Explore cafés nearby" now opens Explore); web checked at 360 wide and 200% text.
Decided: Nothing new.
Next: Steps 4 to 7 in new sessions (step 4: the café sheet and page go where Explore now hides its card for a selected café). Odd or left: the CLAUDE.md type line says map café labels are 22/28 but the boards draw 13/18, built as drawn; "Open now" hides closed Saltbox, though board 3a shows it with the chip on; walk minutes and counts are invented data, so they differ from the board's "3 cafés"; the Model Town cluster is pink (an invented card there) where the board has cyan; the Events chip does nothing until S3 and the list button opens a placeholder until step 5; `PanResponder` moves the drawing as one layer and redraws on lifting, so smoothness on the phone is unmeasured (M7 does the 60 fps check). Last code commit `dc588bb` on branch `s1-customer-screens`.

## 14 Dec 2026 · Claude Code · PM (handover 2)
Changed: S0 done and merged (PR #13): `expo-updates`, a `preview` channel, `npm run publish:preview`, `docs/PREVIEWS.md`, and the sign-in code countdown; the owner passed all seven phone checks. Designer PRs merged: #14 (sign-in countdown states), #16 (coffee cup punch slots, D53) and #17 (cups 3 across); spec sign-in copy matched; "Punch cards" rules added to CLAUDE.md. Sign-in screens moved from S4 to the start of S1. S1 (draft PR #15, branch `s1-customer-screens`, Sonnet): step 1 (data layer in `app/src/data/`, sign-in 1a to 1d with countdown states, `/preview` page, floating café, welcome animation, `PunchCups` and `MiniPunchRow` cups) and step 2 (tab bar, Home 2 and 2b) accepted on the phone. Step 3 (Explore map) was stopped by the owner: last pushed commit `280c8aa`, its data layer left uncommitted in the worker's worktree.
Decided: D53 coffee cup slots, D54 Sidequest for later (listed under "Later" in MILESTONES.md); one new session per major task and a warning when the PM session gets long (both in CLAUDE.md, PM sessions).
Next: Owner's go-ahead to resume S1 at step 3 (Explore map), then steps 4 to 7 (café sheet and page, list and search, check-in, Wallet and rewards; boards 4a to 4f, 5a to 5c, 7a to 7c and 8a to 8d, titles in `design/canvas/canvas.json`). Then S2 in a new session from the M4 branch (PR #11). PM know-how:
- The owner opens new screens from the Preview page: tap the grey status lines at the bottom of Home. Workers publish with `npm run publish:preview -- "<step>"` from `app/`; the script refuses an update the installed build cannot run.
- No new native packages during S1, so no reinstall: the map uses `PanResponder`, not Gesture Handler or Reanimated. S2 needs `expo-camera` (already in PR #11), so S2 starts with one new preview build; add any other native packages planned (location, gestures) to that same build so the owner reinstalls once.
- Android CI takes about 25 minutes: check it once, never poll. Admin CI fails if `admin/src/lib/authErrors.ts` no longer matches the app's copy.
- Design sessions work in the shared main folder and switch branches there: ask them to switch back to `main` when their PR is up. Each design request gets a new session.
- Sessions still open: S1 worker `local_f3bda1da-a8a0-45bf-8820-f86c3354acf9` (stopped, holds the uncommitted step 3 data layer), M4 worker `local_88c01185-39fb-47a0-b95b-3e07e16270ba` (paused, PR #11), Designer `local_d3452663-b162-44f1-adb3-34c7d522c455` (the owner's; ask before deleting).
- No Python on this PC: use node for scripted edits. Owner rules in memory: short plain replies, answer the question first, cheapest fitting model, delete finished sessions.

## 14 Dec 2026 · Claude Code · designer (canvas)
Changed: Punch slots are coffee cups (D53), from `design/prompts/coffee-cup-punch-slots.md`. The owner chose option B from a comparison, with a ring on the next cup and a pink "N more for your reward" line. Canvas `1797211689-5307`. New component `PunchCups` (props: have, total, cols, tile, now, pending, next): cups still to come are full, grey and steaming; punched cups are empty and pink; the next cup is white with a 2px ring; just punched has a pink ring and "Now"; staff pending has a dashed pink tile. `MiniPunchRow` draws 14px cups. Drink names are gone from 1d welcome and 7b check-in success. Changed boards: SignInWelcome, CheckInSuccess, CardDetail, RewardReady, CheckInEvent, StaffAddResult, StaffScanResult, MapKit (punch grid states and note); Home, Wallet, CafeSheet, CafePage and HomeFirstDay follow through MiniPunchRow. Card detail now says "6 punches = 1 standard drink." Re-exported `design/canvas/`, updated `design/README.md`.
Decided: Option B (owner). For the PM: Wallet, Home and the reward notice still say "free drink" in places ("6 = 1 free drink", "1 free drink at Lantern"); the owner should say whether those become "standard drink" too.
Next: S1 builds the cups in the app components. PM reviews the PR on branch `design-cup-punch-slots`. Stopped after the commit adding this entry.

## 14 Dec 2026 · Claude Code · worker (S0)
Changed: Step 1, preview updates (D52): `expo-updates` with runtime version policy `fingerprint`, a `preview` channel on the preview build profile, updates off in prod; in dev and staging a check at launch and on return to the app, a Restart bar and the running update on the home status line; `npm run publish:preview` and `docs/PREVIEWS.md`. New preview build `6cf48d82` (runtime version `38108cde…`, the same as computed on Windows). Step 2, sign-in code countdown: a number sent a code under 60 s ago goes straight to the code screen; a refused send or resend disables the button and counts down the server's seconds; "Too many tries" only when verifying. Tried in the web build against `caffe-dev` with test number +92 300 0000002, then published as the first preview update (group `f9451220-22ff-41df-befc-598ef30f44de`, from `7eba6b2`). 199 Jest tests.
Changed (after the PM review): Admin CI was failing because the admin keeps an exact copy of `authErrors.ts`. The file imports nothing again (`waitSeconds` moved into it from `otp.ts`), a rate limit gives `sendCodeError` the "Too many tries" copy for the admin (the app screens count down instead), and the copy in `admin/` matches. App: 199 tests; admin: 63 tests and a build. Nothing published again, the phone behaves the same.
Changed (Android CI): the debug APK job ran out of disk once `expo-updates` added native output. It now also removes Swift, PowerShell, Julia, PyPy, Go, Ruby and Docker images, deletes the image's own swap file and puts the 10 GB swap on `/mnt` when that is a separate disk, printing `df` before and after. Merged `origin/main` (both of today's log entries kept).
Decided: Nothing new.
Next: The owner checked on the phone on 14 Dec (the update arrived, the countdown works). PM checks CI on PR #13, the Android APK job in particular, and merges; S1 then draws the countdown as the canvas now has it. There is one preview channel, so the newest publish wins: publish only from a branch with `main` merged. Stopped on branch `s0-phone-previews` after the commit with the CI disk fix.

## 14 Dec 2026 · Claude Code · designer (canvas)
Changed: Sign-in code countdown states, from `design/prompts/sign-in-countdown.md` (owner approved it as written). Canvas `1797202669-586c`. 1c code: the countdown is its own line, "Send a new code in 0:42", at body 16/24 in text white, with tabular figures; the helper line is "The code fills in by itself when it arrives." at label 13/18 muted. 1b phone: "by WhatsApp or SMS" (D20). New boards: 1b phone asked too soon (Send code disabled, danger line "You can ask for a new code in 0:42" with an alert icon), 1c countdown over (compact secondary "Send a new code", 48px), 1c asked too soon (that button disabled, same danger line, digits still usable). Re-exported `design/canvas/`, updated `design/README.md`.
Decided: The owner approved renaming "Resend in" to "Send a new code in", so the action keeps one name.
Next: S1 builds these states with the sign-in screens. PM reviews the PR on branch `design-sign-in-countdown`. Stopped after the commit adding this entry.

## 14 Dec 2026 · Claude Code · PM (handover)
Changed: Merged M3 (PR #10) and the burgundy canvas (PR #12); M2 and M3 ticked; plan changed to screens first (S0 to S5 in MILESTONES.md); known issues updated after the owner's phone test (sign-in code wait, counter-off confirmation, owner profile). M4 step 1 is built on PR #11 (branch `m4-staff-mode`, not merged); that worker is paused.
Decided: D47 confirmed, D48 rewards at any café of the brand, D49 no sheet top line, D50 burgundy, D51 screens first, D52 phone previews by over-the-air updates.
Next: Owner's go-ahead for S0 (phone previews; the first update is the sign-in code countdown). Then S1 to S5; the M4 worker continues as S2 after S0, rebased on main and matched to the new counter boards. Open design questions from the designer entry below: where End shift sits, and the "Signed out of Caffe" wording. PM know-how: Supabase CLI commands need a throwaway `SEND_SMS_HOOK_SECRET` exported to load `config.toml`; use `npx -y eas-cli`, not `npx eas`; read sign-in problems from the auth logs (one code per number per 60 seconds).

## 13 Dec 2026 · Claude Code · designer (canvas)
Changed: Canvas (now `1797186156-019f`) gained the counter phone and staff state boards from `design/prompts/counter-phone-screens.md`: 18 set up, 19a to 19c names, PIN and shift ended, 20a and 20b turning counter mode off, 21 scanner states and scan problems, 22 undo refused, 23 reward used or expired, 24 add customer results, and 11b the owner's Profile with "Set up this phone as the counter". Existing boards: no line on the sheet's top edge (D49), stepper up to 20, bingo removed everywhere (one reward per full card), "Ayesha's Grove card", "a link by WhatsApp or SMS", "Bilal Ahmed on shift" and End shift on the scanner, caution token in CafeSheet. After a design critique: staff buttons all 64px, screen headlines 34/40, PIN pad low and fixed, one icon per scan problem, "No connection" says nothing was added. At the owner's request the action colour changed from orange `#BD4B2D` to burgundy `#962D4F` everywhere; the active tab icon is now `text` white because burgundy is 2.3:1 on the tab bar. Re-exported `design/canvas/`, updated `design/README.md`, `CLAUDE.md`, `spec/index.html`, the app colour token, tab bar icon and comments, and the admin CSS.
Decided: Burgundy `#962D4F` as the action colour, by the owner. For the PM: record it in DECISIONS.md; the "Known differences" list in STATUS.md may need a look; the spec does not yet draw the new counter phone boards.
Next: Owner decides where End shift sits (bottom button or next to the on-shift name) and whether "Signed out of Caffe" should read "Customer is signed out". PM reviews the PR on branch `design-burgundy-counter-phone`. Stopped after the commit adding this entry.

## 13 Dec 2026 · Claude Code · worker (M4 step 1)
Changed: Staff mode scan, result, record and undo. New migration `20261213170000_staff_scan_preview.sql`: `staff_scan`'s ok result also returns `phone_masked`, `member_since`, `xp_drinks_left` and `first_visit`, with 27 pgTAP tests in `10_scan_preview.test.sql` (619 in all) that hold the preview against what `staff_record_visit` pays; types regenerated with no change. App: `expo-camera` (QR only, camera permission only, no microphone), and `components/staff/` in place of "Scanner comes next": scanner with permission states and "Undo last punch · N min left", scan result with the card preview, large stepper and XP line, punches added, undo confirm, and plain copy for every scan, record and undo status; CF003 returns to the name list. End shift moved behind "Staff settings". D49: no top line on `Sheet`. 56 new Jest tests (233 in all); lint and typecheck clean. "Add a new customer", reward ready, redeem and save for later are step 2.
Decided: Nothing new. For the PM (in the PR): the card line says "more for a reward" where the canvas says "for a drink"; the card preview uses the canvas cells, not `MiniPunchRow`; a dark scrim sits behind the scanner text for contrast; the XP caps are now written twice (`private.xp_drinks_left` and `private.record_visit_core`), guarded by the tests; the last visit is kept in memory only, so restarting the app drops the undo button; counter calls have no time limit, so Cancel waits while Add is in flight.
Next: Screenshots at 360 wide and at the largest font are not taken and the new screens have not been seen running, in a browser or on a phone: the browser preview needs an approval on the computer that timed out. Then take them into `docs/screenshots/m4/` and add them to the PR. `staff_scan`'s migration still has to reach `caffe-dev`, and a new development build is needed for the camera. Branch `m4-staff-mode`, stopped after the commit adding this entry.

## 13 Dec 2026 · Claude Code · worker (M3)
Changed (step 1, scan and visit): Migration `20261213150000_loyalty_visits.sql`: `visits` (unique on customer and code window, nullable `event_id` for M9, drinks 0 only with an event and the functions require at least 1), append-only `punch_ledger` and `xp_ledger` (a trigger refuses updates and deletes, except when an account is deleted), cached `cards` and `season_totals`, `rewards` (brand, issuing café, visit, reward text, 90 day expiry, redeem columns ready for step 2), `seasons` (calendar month per city in Asia/Karachi, made on demand), `flags`, and each visit's first result in `private.visit_results`. RLS: customers read their own rows, staff and owners with an account read their café's visits, admins read all, anyone reads seasons; no client role can write. Pass `caffe1:<device_id>:<code>` (RFC 6238, SHA-1, 6 digits, 30 s, one step either side), checked by `private.verify_pass`. `staff_scan` (writes nothing) and `staff_record_visit` (visit, punches, rewards, XP with daily caps and first-visit bonus, large-order flag, in one transaction; a repeat returns the first result), callable by anon with the shift token, return JSON with a status. 155 pgTAP tests in `07_loyalty.test.sql` (449 in all), including the RFC 6238 and RFC 4226 vectors. Regenerated `database.types.ts`. `supabase/README.md` documents the pass for M5 and the functions for M4. Nothing pushed to `caffe-dev`.
Changed (step 2, redeem and undo, same migration edited in place since it is not on `caffe-dev`): `staff_redeem_reward(shift_token, payload, reward_id)`: any café of the reward's brand (D48), the customer's pass required but its code not used up, records when, café and staff, no punch or XP; statuses `redeemed`, `invalid_pass`, `not_found`, `not_this_customer`, `other_brand`, `already_redeemed` (when and where), `expired`. `staff_undo_visit(shift_token, visit_id)`: only at the shift's café, within 10 minutes, not undone yet, the customer's latest visit at the brand (by ledger order), none of its rewards redeemed; new `undo` rows reverse its punch rows (`punch_ledger.reverses`, unique) and XP rows (keyed by the reversed row), its rewards get `voided_at`, the card is put back, each season total it touched is recomputed (removed at 0, else `reached_at` back to the last XP that stands), and the visit gets `undone_at` and `undone_staff_id`; its code window then scans and records as `undone`; flags stay. Daily XP caps and the first-visit check ignore undone visits; the first-visit bonus is now keyed by the visit, paid only when there is no other live visit at the café. Card state hides voided rewards. 70 pgTAP tests in `08_redeem_undo.test.sql` (519 in all). Types and `supabase/README.md` updated.
Changed (step 3, add a customer by phone): New migration `20261213160000_add_customer_by_phone.sql`: `visits.method` (`pass` or `phone`; a phone visit has no code window and no device), the visit core moved into `private.record_visit_core` and shared by `staff_record_visit` (results unchanged) and the phone path, `private.pk_mobile` (the +92 mobile rule), `private.add_customer_requests` (request id per café) and `private.card_invites` (one per number per brand per Asia/Karachi day: sending, sent or failed). Service-role-only SQL: `staff_add_customer_check` (shift, number, `staff_here`, `has_app`, drinks, before anything is created), `staff_add_customer` (the same again under the customer's lock, then the visit, the request id and the day's invite claim) and `staff_add_customer_invited`. Edge function `staff-add-customer` (`verify_jwt = false`, authorised by the shift token): check, create the auth user if missing (admin API, phone not confirmed), add, send `caffe_card_invite` by WhatsApp with the SMS gateway as fallback, record the outcome; statuses `added`, `invalid_phone`, `staff_here`, `has_app`, `too_many_drinks`, plus `undone` for a repeat of an undone add. The WhatsApp call, SMS gateway choice and number masking moved to `functions/_shared/messaging.ts`; `send-sms` uses them with unchanged behaviour and tests. Secret `INVITE_LINK_URL` in `config.toml` and `.env.example`. 73 pgTAP tests in `09_add_customer.test.sql` (592 in all), 19 Deno tests for the function (31 in all), CI lints, checks and tests both functions. Ran the function with Deno against the local stack: new number added, repeat, second add with no second invite, bad shift 401 with no account, then signed in as that number with its test code and read the card with its punch. Types and `supabase/README.md` (flow, statuses, template text, caffe-dev steps) updated.
Decided: Nothing new. For the PM (in the PR): staff are refused at every café of their brand, not only their own location, because the card is shared and D48 lets rewards be redeemed anywhere in the brand; the same code at another café is refused (`code_used`) rather than returning the first café's result; ready rewards are counted live, not cached on `cards`, so expiry needs no job to stay true. Step 2: redeem has an extra status `not_found` (unknown or voided reward) beyond the list asked for; the first-visit bonus is now once per live visit history at a café (enforced by the function under the per-customer lock, not by a unique key), so an undone first visit can be followed by a new +40. Step 3: the result shows the number typed, never the account's name, so typing a number reveals no one's name; `has_app` means any device not revoked; request ids are scoped to the café; a failed send frees the day's invite for a later add; a repeat of an undone add returns `undone`; the template body opens with "Caffe:" and ends with a fixed line because Meta refuses a body that starts or ends with a variable.
Next: PM reviews step 3 on PR #10 (branch `m3-loyalty-backend`), then on caffe-dev: `db push`, deploy `staff-add-customer` and `send-sms`, set `INVITE_LINK_URL`, and the owner submits the `caffe_card_invite` template. Stopped after the commit adding this entry.

## 13 Dec 2026 · Claude Code · worker (M2c)
Changed (step 1, admin website): New `admin/`, Next.js 16 (App Router, TypeScript), run locally with `npm run dev`. Sign-in by +92 number and 6-digit code with Supabase Auth (the app's +92 rules; `shouldCreateUser: false`, so the admin never creates accounts); after the code, `is_admin()` decides and anyone else is signed out and sees "This account is not on the Caffe team." `src/proxy.ts` refreshes the session cookies and sends signed-out visitors to sign-in; every page and server action calls `requireAdmin()`. Brands (list, add, edit), cafés (list, add, edit: brand, name, address, area, city, latitude and longitude written as EWKT to the PostGIS point, weekly hours, status) and staff per café (list, add, edit, remove by `removed_at`, add back, owner or barista, counter name, optional +92 link to an existing account, required for owners, set or reset PIN through `set_staff_pin`). All writes run as the signed-in admin under RLS; no service role key, and the admin refuses to start with one. New migration `20261213130000_staff_pin_status.sql`: `staff_pin_status(cafe_id)` lets admins and the service role see who has a PIN and when it was set, never the hash, because `private.staff_pins` is unreadable and the team needs to see who still needs a PIN; 13 pgTAP tests (220 in all). Regenerated `app/src/lib/database.types.ts`. Validation rules as plain functions with 62 Vitest tests; the admin uses the app's database types and keeps copies of `phone.ts` and `authErrors.ts` with a test that they match. New `Admin CI` workflow (lint, typecheck, test, build). `admin/README.md`, `admin/.env.example` (empty values), and in `supabase/README.md` the SQL for the PM to make someone an admin on caffe-dev. Checked against the local stack in the browser: non-team number refused and signed out, unknown number refused with no account created, wrong code error, admin sign-in, add brand with errors then valid, add café with swapped coordinates and bad hours then valid (stored point and hours checked in the database), add owner (number required, unknown number refused), add barista, name clash, bad and good PIN (hash checked with `check_staff_pin`), remove, add back, edit staff, save café details, admin removed mid-session goes to the not-on-team page, sign out, 360 wide. Test data removed from the local database afterwards.
Changed (step 2, counter phone, D44): Migration `20261213140000_counter_phone.sql`: `counter_devices` (read by admins and the café's owners only) with the secret's SHA-256 digest in `private.counter_device_secrets`; `register_counter_device` (current owner, signed in, returns the secret once); `revoke_counter_device` (owner, admin or service role; deletes the secret, ends open shifts); `counter_staff`, `counter_unlock`, `counter_shift` and `counter_lock`, callable by anon and authorised only by the secrets; shift tokens hashed in `private.staff_shifts`, 12 hours at most, one open shift per phone; 5 wrong PINs lock that person for 5 minutes (`private.staff_pin_failures`); `private.live_shift()` for M3 and M4. Errors by SQLSTATE CF001 (not a counter), CF002 (not current staff), CF003 (shift over). 74 pgTAP tests in `06_counter.test.sql` (294 in all). Admin: "Counter phones" on the café page with Turn off. App: Profile shows owners "Set up this phone as the counter"; `/counter-setup` confirms the café, registers, keeps the secret in secure storage and signs the owner out; `/counter` is counter mode (staff band, no tab bar, name list, PIN pad, placeholder shift screen with End shift, 56+ tap targets) and locks to the name list after 10 minutes idle or on End shift; `CounterGate` keeps a counter phone on `/counter` and sign-in from launch. Leaving counter mode: an owner signs in on the phone and confirms (revoke, then sign out), or an admin turns it off and the phone shows a message at its next call. Anyone else who signs in there is only offered Sign out. 38 new Jest tests (177 in all). Checked on the local stack in the browser: set-up, wrong then right PIN, shift and lock rows in the database, End shift, reload lands on the counter, non-owner refused, owner turns it off, admin Turn off then the phone's message, 360 wide at 200% text. Local test rows removed afterwards.
Decided: Nothing new. For the PM (in the PR): hours format (blank is closed, a closing time at or before opening runs past midnight, `{}` means not given, otherwise closed days stored as `[]`); coordinates must fall inside Pakistan to catch swapped values; Cache Components is off because every page is per-request.
For step 2: the owner's own check-in device on the phone is revoked when they are signed out at set-up; a café may have more than one counter phone; owners appear in the name list (D44); counter mode on web previews keeps the secret in localStorage, as the session already does.
Next: PM reviews step 2 on PR #9 (branch `m2c-admin-counter`), then pushes both migrations to caffe-dev. Not yet tried on a phone. Stopped after the commit adding this entry.

## 13 Dec 2026 · Claude Code · worker (M2b)
Changed: Phone sign-in end to end. Edge function `supabase/functions/send-sms/` as the Auth "Send SMS" hook: checks the Standard Webhooks signature (rejects unsigned with 401), sends by WhatsApp Cloud API with an authentication template (code in the body and the copy-code button), falls back to an SMS provider interface whose only provider is a "not configured" placeholder that fails and logs clearly, and has a `log` mode that prints the code locally. Phone numbers are masked in logs; codes are logged only in log mode. 10 Deno tests, run in a new `functions` job in `db-ci.yml`. `config.toml`: phone sign-up on, 60 s resend, hook wired to the local function, three invented test numbers (+92 300 0000001 to 0000003, codes in the Supabase dashboard; ask the owner), env for the function from git-ignored `supabase/.env` (`supabase/.env.example` lists the names). Migration `20261213120000_device_registration.sql`: `register_device(platform)` (20 random bytes, returned once in base32) and `revoke_device(id)` (own devices only, deletes the secret), 30 new pgTAP tests (207 in all). Regenerated `database.types.ts`. App: `expo-secure-store` (chunked keystore storage for the session and the device secret, never AsyncStorage), `AuthProvider` (session restore, refresh while in front, device registration on first sign-in, sign-out revokes the device and signs out this phone only), phone screen (fixed +92, accepts pasted 03.. and +92..), code screen (six cells over one input with one-time-code autofill, auto-verify, Change number, 60 s countdown then "Send a new code", wrong or expired error), `useRequireSignIn()` and `<SignInGate>` (D45), home "Sign in" or signed-in number plus "Profile", and Profile (name, Show my name, Hide me from the leaderboard, Save, Sign out). New `CodeInput` and `ToggleRow` components. Dev web previews accept `?text=200` on any screen. 137 Jest tests. Checked on the local stack in a 360 wide browser: test number sign-in, wrong code error, reload keeps the session, profile saves to `users`, sign out; log mode printed a code for a non-test number and that code signed in; register and revoke through the REST API. Screenshots in `docs/screenshots/m2b/`. `supabase/README.md` has the local setup, the remote steps for the PM and the WhatsApp template. Nothing applied to `caffe-dev`; the function was not deployed.
Decided: Nothing new. For the PM (in the PR): the local CLI turns phone sign-in off unless an SMS provider is enabled, so `config.toml` enables Twilio with placeholder values the hook makes unused; Profile uses the canvas label "Hide me from the leaderboard" rather than "public boards"; "Show my name" copy is new (not on the canvas); wrong and expired codes share one message because Auth reports both as `otp_expired`; device registration runs on Android and iOS only, so the web preview has no device row; not yet tried on a phone.
PM review fix-up: CI failed because the real Supabase client started its refresh timer in Jest (`autoRefreshToken`), which fired after teardown. The client no longer starts it (`autoRefreshToken: false`; `getSession()` still refreshes an expired session at launch) and `AuthProvider` alone starts it while the app is in front and stops it in the background and on unmount; `npm test -- --ci` is clean (139 tests). WhatsApp requests now time out after 3 s so the SMS fallback runs before Auth gives up on the hook, with a Deno test for a hanging request (12 Deno tests).
Next: Owner reviews the PR on branch `m2b-phone-sign-in`; PM applies the remote steps in `supabase/README.md` after merge, and checks sign-in on an EAS dev or preview build with a test number. Stopped after the commit adding this entry.

## 12 to 13 Dec 2026 · Claude Code · worker (M2a)
Changed: Three migrations in `supabase/migrations/`: `users` (one row per auth user by trigger, phone copied in E.164 and kept in step when Auth changes it), `devices` with the TOTP secret kept apart in `private.device_secrets` (a schema no client role can reach), `brands`, `cafes` (PostGIS point with a GiST index, `draft`, `live`, `paused`), `cafe_staff`, `admins`, the helpers `is_admin()`, `is_staff_at(cafe_id)`, `is_owner_at(cafe_id)` and `staff_cafe_ids()`, and explicit grants plus RLS on every table. After the PM's change request (D44, 13 Dec): `cafe_staff` has roles `owner` and `barista`, a required `display_name` (unique per café among current staff, ignoring case), and an optional `user_id` (required for owners); a bcrypt-hashed 4-digit PIN per staff row in `private.staff_pins`, set only by admins or the service role through `public.set_staff_pin()` and checked by `private.check_staff_pin()`, which no client can call; owners read the names and roles of current staff at their café. The staff migration was edited in place, since it had never been pushed to `caffe-dev`. Seed: three invented brands, four cafés, and at Grove Coffee one owner with a local auth account and two PIN-only baristas. 177 pgTAP tests in `supabase/tests/` (constraints, sign-up trigger, every RLS rule for anon, customer, barista at café A trying café B, removed staff, owner, admin and service role, PINs and device secrets never readable), all passing on the local Docker stack after `supabase db reset`. Generated `app/src/lib/database.types.ts`, typed the client in `app/src/lib/supabase.ts`, added `npm run db:types` and a typed-client Jest test. New `Database CI` workflow runs the migrations, the pgTAP tests and a check that the generated types are current. `supabase/README.md` lists the seeded staff and explains making a local admin, owner or barista. Lint, typecheck and 95 Jest tests pass. Not applied to `caffe-dev`.
Decided: Nothing new (D44 came from the owner via the PM). For the PM (Deviations in the PR): anon can read live cafés and their brands, assuming the map shows before sign-in (still open); `users` has no photo or home area yet; `users.phone` may be empty for accounts made without a phone (for example an admin signing in by email) and only `+923` mobiles are accepted, so sign-up with another number fails; devices are read-only to clients until M2b's server functions; PIN lockout after wrong attempts waits for M4; owners cannot add or remove staff yet.
Next: Owner reviews the PR on branch `m2a-accounts-schema`. After merge, push the migrations to `caffe-dev` with `npx supabase db push` (no seed). Stopped after the commit adding this entry; nothing left to build for M2a. Next task is M2b.

## 12 to 13 Dec 2026 · Claude Code · worker (brand name)
Changed: Ran the brand name search with the owner: about 80 names screened for meaning, domains, app stores and trademarks. Added `docs/BRAND-NAME.md` with the pick, every check, the open items and the rejected names with reasons.
Decided: The owner chose **Commotion** to replace the working name Caffe (D1). For the PM: record it in `DECISIONS.md` and link it to D42 (production app id from the owned domain, for example `com.getcommotion`). Also for the PM, from the same talk: the owner plans a stage 3 after communities, personal **beacons** ("anyone up for chess at Grove, 7 pm", people nearby respond, the host accepts), and a move abroad to cities where meeting people is expensive. Neither is in the plan or the decisions yet. Café pricing (D26) is still a default; the owner discussed café subscriptions, labelled brand sponsorship of challenges and later ticket fees, with users never paying to meet people.
Next: Owner gets a trademark lawyer to clear Commotion (Pakistan, UK, US), registers getcommotion.com and getcommotion.app, and checks social handles. Renaming the app and docs from Caffe is a separate task. Stopped on branch `claude/brand-name-shortlist-c75cf2` with PR #7 open; merged main to clear a conflict in this file.

## 12 Dec 2026 · Claude Code · worker (M1b)
Changed: Built the rest of M1 in `app/src/components/`: `Sheet` (peek 40%, swipe or tap the handle for full, body scrolls when open), `TabBar` and `StaffBand`, `MiniPunchRow` (6 to 12 slots), `CommunityMark` (Lora initials in a 2px ring, today and 50% later this week), `QrCode` with the pink `CodeTimer` (`qrcode` package, drawn with react-native-svg), `Stepper` (56 buttons, 22/28 tabular, max 20 by default per D23), and the Skia `Hut` in `map/` (pink, lime, cyan, plus closed, selected, reward ready and cluster looks, with the halo). Added `@shopify/react-native-skia` 2.14.0 and `qrcode`. New tokens: `qrLight`, `qrDark`, `sheetShadow`, `circle()`, opacity steps, sheet, punch dot, mark, tab bar and timer sizes. The gallery now shows every colour token, type, spacing, radius, borders and every M1 component, with a web-only "Text 200%" preview. Fixed the M1a headline issue: headlines and café names stop growing at 150%, so long words wrap at word boundaries on 360 wide. Tab labels stay at 12. Tests for every component (94 in all). Screenshots in `docs/screenshots/m1b/`.
Decided: Nothing new. For the PM (Deviations in the PR): the stepper number follows CLAUDE.md and the prompt (22/28 Atkinson), but the canvas draws Lora 34/40, so a rule and the canvas disagree and the owner should pick one; tab labels do not grow with the system font; community initials stay fixed inside the ring; the sheet uses 2 snaps (peek, full) as CLAUDE.md says, while MapKit shows a third, half; QR quiet zone is the canvas 16px.
Next: Owner reviews the PR on branch `m1b-components-gallery`, checks the gallery on a phone at the largest font (steps in the PR), and decides the stepper number size. Stopped after the commit adding this entry; nothing left to build for M1b. If accepted, the M1 exit check has passed.
CI fix-up: Skia's native build ran the runner out of memory. The Android job now adds 10 GB of swap and caps Gradle (2 workers, 4 GB heap, no parallel) and CMake (2 jobs); arm64-v8a only as before. Runs 48925192376 and 48925188414 passed.

## 12 Dec 2026 · Claude Code · worker (M1a fixup)
Changed: Rechecked the merged M1a code against the new design rules on main (D43). Added the extra type sizes to the type scale: `topBar` 18/24 at 600, `stepper` 22/28, `code` 24/32 at 600, with a per-variant default weight in `Text`. `Card bordered` now also takes a colour token, so a card can show state with its accent border (reward-ready, your own leaderboard row). Gallery shows both; 63 tests.
Decided: Nothing new. Everything else already matched: colours and their meanings, card borders by kind, small radii, 16px gutter at 360 or narrower, focus ring, buttons. The tab bar (active tab rule) comes in M1b.
Next: Owner reviews the PR on branch `m1a-fixup`. Stopped after the commit adding this entry.

## 12 Dec 2026 · Claude Code · worker (M1a)
Changed: Full token set in `app/src/theme/` (every CLAUDE.md colour plus the canvas extras `mapTile` #141E26, `cautionBg` #3A2E1F, `scrim`, `pressedOverlay`, `onAction`, `onNeon`, `shadow`; 4px spacing, gutter, radii, tap targets, button heights, icon sizes, focus ring, type scale). Lora 500 and Atkinson Hyperlegible Next 400/600/700 from `@expo-google-fonts`, loaded before the splash hides. `lucide-react-native` icons through one `Icon` component. `Text`/`Heading`/`Body`/`Label`, `Button` (primary, secondary, quiet, destructive; default, pressed, focus, disabled; compact 48, regular 56, staff 64), `FilterChip`, `StatusChip`, `Card`, `InnerBox`, `TextField` and `PhoneField` in `app/src/components/ui/`. Dev and staging gallery at `/gallery`, linked from the home screen. Tests for every component, a test that fails on colour literals outside `src/theme` or radii above 24, and a copy-rules test on the gallery. Screenshots at 360 wide and at 200% zoom in `docs/screenshots/m1a/`. Deleted `app/AGENTS.md`; README updated.
Decided: Nothing new. For the PM (details under Deviations in the PR): buttons use the canvas heights 56 regular, 48 compact, 64 staff, above the CLAUDE.md minimums; cards follow CLAUDE.md (no border) where the canvas tokens board shows a 1px line; text fields wrap long values instead of scrolling sideways so the largest font does not clip; the gallery headline breaks long words at 200% zoom on a 360 screen, which the design may want to address. The owner then updated the canvas twice (latest version 1797029525-7739), re-exported here into `design/canvas/`: primary buttons now have a 1px border in their own colour on every screen, and the focus ring sits on the edge with no gap, over the border on bordered buttons. The components match it. The canvas draws the destructive button's focus ring in danger while its note says text colour; the code follows the drawing, and the owner confirmed red is right (12 Dec 2026). The second update changed only text: pink now also covers the check-in timer and route, action also covers the staff mode band, check-in, leaderboard, list and staff cards get a 1px line (`Card bordered`), and small radii were added. For the PM: CLAUDE.md and the spec still give the old colour meanings and the old card border rule, so they need updating to match the canvas.
Next: Owner reviews the M1a pull request on branch `m1a-tokens-basics`. Still owed: an on-phone check at the largest system font (the 200% browser zoom is only a stand-in). Stopped after the commit adding this entry. Next task is M1b.

## 10 to 12 Dec 2026 · Claude Code · worker (M0b)
Changed: Per-environment app ids in `app/app.config.ts` (`com.caffeapp.dev`, `com.caffeapp.staging`; prod `com.caffeapp` marked as a placeholder until D42). Linked the app to the EAS project `@mzyxplx/caffe` and added `app/eas.json` (development, preview, production). Created the Supabase project `caffe-dev` in ap-south-1 (Mumbai), added `supabase/` at the repo root, linked it, and pushed one migration enabling PostGIS (3.3). Added `@supabase/supabase-js` and `expo-dev-client`, `app/src/lib/supabase.ts`, the `textMuted` token, and a dev and staging line under "Caffe" showing the environment and whether the server answered. Supabase URL and publishable key are in EAS environment variables (development and preview) and the git-ignored `app/.env.local`. EAS preview and development Android builds both succeeded. The owner installed the preview build on an Android phone and reported "Server reachable". README updated.
Decided: Nothing new. For the PM: the preview build was used for the phone check, because the development client needs a computer running Metro; the anon key slot holds Supabase's publishable key (the newer replacement for the legacy anon key); the caffe-dev database password was generated at random and not stored, so the owner resets it in the dashboard if direct database access is ever needed.
Next: Owner reviews PR #2 on branch `m0b-eas-supabase`; nothing left to build for M0b. Stopped after the commit adding this entry. If accepted, M0 exit check has passed and the PM can tick M0.

## 9 to 10 Dec 2026 · Claude Code · worker (M0a)
Changed: Added the Expo app scaffold in `app/` (SDK 58, TypeScript strict, Expo Router, placeholder screen using the `bg` and `text` tokens from `app/src/theme/colors.ts`), dev, staging and prod via `APP_ENV` in `app.config.ts`, `.env.example` with empty placeholder keys, ESLint with Prettier, `tsc`, Jest with jest-expo and one smoke test, Node 24 pinned, and `.github/workflows/app-ci.yml` that runs the checks, then `expo prebuild` and `assembleDebug`, and uploads the debug APK. The first CI run ran out of runner disk building four ABIs; CI now frees disk and builds arm64-v8a only (run 48378899131 green, APK attached).
Decided: Nothing new. Open item for the PM: the app id is the placeholder `com.caffe.dev` for all three environments until store accounts exist (M0b).
Next: Owner reviews the M0a pull request. Stopped on branch `m0a-app-scaffold` after the CI fix commit plus this log entry; nothing left to build for M0a. PM to decide whether an x86_64 APK is wanted for emulators. Next task is M0b.

## 9 Dec 2026 · Claude Code · project owner
Changed: Made the repo self-contained for other sessions and people. Moved `CLAUDE.md` to the root, added `README.md`, `docs/` (status, milestones, decisions, this log), a snapshot of the design canvas in `design/canvas/`, and moved superseded files to `archive/`.
Decided: Nothing new.
Next: Owner confirms defaults in `DECISIONS.md`; start M0.

## 8 to 9 Dec 2026 · Claude Code · project owner
Changed: Added communities and events to Phase 1 across the build spec and `CLAUDE.md`. Wrote a Claude Design prompt for the community screens (`design/prompts/communities-screens.md`); the owner built them on the canvas; the spec was rebuilt to match, with the full communities flow. Plan grew to 16 milestones, about 25 weeks. Repo created and pushed to GitHub.
Decided: D8.
Next: Confirm community defaults D27 to D36.

## Oct to Dec 2026 · Claude Code · project owner
Changed: Product scope, design directions, the neon isometric aesthetic, the design canvas, a promo video (on the owner's machine), and the first build spec and `CLAUDE.md`. Details in `archive/handoff-2026-10.md`, which is out of date on design choices.
Decided: D1 to D7.
