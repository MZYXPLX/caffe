# How many people the server holds

Measured on 31 Dec 2026 with the load test (`supabase/README.md`, "Load test"). Prices and limits were read the same day.

**The answer.** A Friday evening with 300 phones open at once fits on a database of 2 processors and 1 GB, about the smallest one of the paid plan, and people hardly wait once everybody is in. The free plan does not carry even the pilot: by our reckoning its traffic runs out first, and on a busy evening it throws chat signals away. At 600 phones at once the processors of the database are full and everything becomes slow, so more processor is the first thing to buy.

| | People | Open at once | Plan | A month | What is reached first |
|---|---|---|---|---|---|
| Pilot | 200 | 60 | Pro with Micro | US$25 | Nothing near |
| Launch | 1,000 | 300 | Pro with Small | US$30 | The processors, somewhere between 300 and 600 phones at once |
| Growth | 10,000 | 3,000 | Pro with 2XL, 8 processors | about US$500 | The processors, then the open lines |

For the launch days, Large (two processors of our own instead of shared ones) costs about US$3 a day more than Small. Changing the size stops the server for up to two minutes. That Large holds 600 phones was not tried.

## What was played

An invented year: 20,000 people, 400,000 scans, 300 cafés on the map of which 60 have a punch card, 200,000 messages, 1.2 GB. On top of it five minutes of a Friday, against a database with 2 processors and 1 GB. Every number can be argued with; they are at the top of `load/fill.sql`, `load/friday.sql` and in `load/scenes.js`.

- **300 phones are open.** All of them open within 45 seconds, which is harder than any real evening. After that somebody new opens the app every 1.5 seconds and stays for two to four minutes.
- **120 of them are in 40 group chats,** three in each, and everybody writes every 24 seconds. The other 180 look around: 3 in 10 say "I'm at this café" (some start a hangout, half leave again), 2 in 10 look for a hangout and ask to join, 2 in 10 go through Home, wallet and communities, 1 in 10 looks at friends and notices, 1 in 10 at three cafés, 1 in 10 searches.
- **40 hangouts are on,** with five people in each, and 120 more people are at a café. Everybody has about eight friends.
- **20 counters** scan somebody every 30 seconds. Notices go out as they happen; Expo is played by a pause of a third of a second.
- **Twice and four times** as many of everything were played too: 600 and 1,200 phones.

## How long people wait

After the first two minutes, in milliseconds at the server. The phone network comes on top.

| 300 phones | Typical | 1 in 20 waits | The slowest |
|---|---|---|---|
| The app opens | 25 | 109 | 304 |
| The map | 74 | 171 | 509 |
| Home | 37 | 97 | 316 |
| The line above the map, each minute | 57 | 156 | 996 |
| A café | 7 | 18 | 74 |
| Hangouts | 29 | 122 | 153 |
| A scan at the counter | 12 | 61 | 216 |
| A chat message reaches the others (limit of Pro) | 11 | 24 | 110 |

The database was busy with 0.7 of its 2 processors. While all 300 opened within 45 seconds both were nearly full: half still had the map in 0.1 seconds, 1 in 20 waited 5 seconds, the slowest 10. Without the Friday on top, 300 people opening within a minute wait 0.05 seconds, the slowest 0.1.

## What broke first

- **600 phones on 2 processors:** both full from the first to the last minute. The map typically took 7.5 seconds, a café 3.4, and 9 in 100 requests failed because they had waited 10 seconds for their turn. With more processors (the four of the test machine, shared with the 600 callers) the same evening recovers after the opening: the map in 0.2 seconds, 1 in 20 waits 2.3.
- **1,200 phones:** half of the requests failed.
- **Live messages, with the limit of the free plan** (100 a second): the chats of this Friday write 70 signals a second and up to 182, and Realtime threw away what was over. More than a third of the chat messages then came only with the next one, 24 seconds later or more. With the limit of Pro (2,500 a second) none of 2,800 came late.
- **Live lines were closed** at 600 phones (76) and at 1,200 (more than 1,000), none at 300. Supabase closes lines when a project is over its messages a second, so this is probably the same limit. Not tried again with the limit of Pro.
- Nothing else was near its end: memory, disk, connections (32 of 60), storage.
- No number was wrong afterwards: punches, places, chats and visits still added up, also at 1,200.

## What the plans allow

| | Free, US$0 | Pro, US$25 | What 1,000 people use a month |
|---|---|---|---|
| Processors and memory | Shared, 0.5 GB | Micro included; Small +5, Medium +50, Large +100, XL +200, 2XL +400 | 0.7 of 2 on the Friday played |
| Database | 0.5 GB | 8 GB, then US$0.125 a GB | 0.4 GB more each year |
| Traffic out | 5 GB | 250 GB, then US$0.09 a GB | 47 to 63 GB |
| Phones with an open line at once | 200 | 500, then US$10 for each 1,000 | 300 |
| Live messages | 2 million, 100 a second | 5 million, then US$2.50 a million; 2,500 a second | 1.1 million |
| Files | 1 GB | 100 GB, then US$0.021 a GB | 1 GB, and 1.5 GB more each month |
| Edge functions | 500,000 calls | 2 million, then US$2 a million | under 100,000 |
| People who sign in | 50,000 | 100,000 | 1,000 |
| Else | Sleeps after a week without use, no backups | A backup each day, kept 7 days | |

Expo sends up to 600 pushes a second and asks nothing for it; the Friday made 5 a second.

**The use of 1,000 people is reckoned, not measured:** each opens the app 25 times a month, sees 8 pictures of about 220 KB each time, is scanned 6 times and writes 60 messages. One message in a group of five became 18 live messages in the test, with typing and reading. The lower number for traffic is with answers packed small on the way, the higher one without: whether Supabase packs them was not checked.

**10,000 people:** ten times the Friday is about 7 processors, so 2XL (US$410). With it come three packages of open lines (US$30), 220 to 380 GB of traffic over the 250 (US$20 to 34) and about 6 million live messages (US$18). Live messages would come to about 1,200 a second on average, with peaks near the 2,500 that Pro allows: Supabase raises that limit when asked. If the real evenings are half as busy as the one played, XL does it and the sum is about US$300.

Read on 31 Dec 2026: [prices](https://supabase.com/pricing), [server sizes](https://supabase.com/docs/guides/platform/compute-and-disk), [Realtime limits](https://supabase.com/docs/guides/realtime/limits) and [prices](https://supabase.com/docs/guides/realtime/pricing), [traffic](https://supabase.com/docs/guides/platform/manage-your-usage/egress), [edge functions](https://supabase.com/docs/guides/functions/pricing), [Expo](https://docs.expo.dev/push-notifications/sending-notifications/). `docs/PRODUCTION.md` has the same plan for the pilot.

## What was repaired

The same evening of 300 phones, played once on the server as it was and once as it is now, on 2 processors. The waits are those after the first two minutes.

| | Before | After |
|---|---|---|
| Processors busy, of 2 | 2.0, the whole time | 0.7 |
| The map, typical and 1 in 20 | 12.4 and 17.7 seconds | 0.07 and 0.17 seconds |
| A scan at the counter, typical and 1 in 20 | 4.7 and 11.1 seconds | 0.01 and 0.06 seconds |
| Requests that failed | 5,637 of 27,120 | 5 of 34,127 |

- **Who looks is asked once.** The hangouts asked nine times for each hangout who the person is.
- **Visits are counted by the day** (`private.cafe_day_visits`). Every map that opened counted a month of visits again.
- **The app does not ask for challenges** while they are hidden: two requests fewer when the app opens, and a café page that is opened first asks two things instead of six.
- 18,026 answers of 101 people, with blocks, bans, private pages and women-only hangouts among them, were compared before and after: all the same.

### The events of the Communities tab (piece 5b)

`community_events` and `communities_meet_at` were a sixth of the work of the evening. They asked for every event who the person is, `community_events` seven times over; now each asks once (`20270302130000_lighter_events.sql`). `explain (analyze, buffers)`, the middle one of 15 runs, old and new beside each other in one database filled by `supabase/load/fill.sql`: 60 cafés, 20,000 people, 662 events of which 62 are to come, with fewer orders and messages than there.

| | Who looks | Pages read, before | after | Time, before | after |
|---|---|---|---|---|---|
| `community_events` | verified | 7,371 | 1,193 | 216 ms | 82 ms |
| | a host | 7,061 | 1,187 | 203 ms | 73 ms |
| | a café's staff | 6,981 | 1,194 | 239 ms | 79 ms |
| | not verified | 6,669 | 1,973 | 429 ms | 218 ms |
| `communities_meet_at` | verified | 5,515 | 677 | 99 ms | 8 ms |
| | a host | 4,916 | 633 | 183 ms | 10 ms |
| | a café's staff | 4,886 | 637 | 80 ms | 7 ms |
| | not verified | 4,287 | 18 | 105 ms | 0.6 ms |

- **The times are for comparing only.** This was the small test database, Postgres inside a node process on a busy laptop, which is several times slower than a server. The pages are the same anywhere. The evening of 300 phones was not played again.
- **The answers are the same:** 3,900 answers for 166 people were compared, signed out, hosts, staff, women, people paying and people let in, over events for women, with a price, with walk-ins, on now, over, taken back, cancelled and of a hidden community. Test 315 compares the list with the page of each event.

## What grows for ever

| What | How fast | What takes it away |
|---|---|---|
| Scans, with their punches and answers | 1.8 KB each: 0.13 GB a year for 1,000 people | Nothing, on purpose. A third of it is the answer the counter got (`visit_results`), which could be shorter |
| Messages between friends, and their photos | 0.35 KB each, a photo about 0.5 MB | Only the people themselves. A group chat goes 30 days after it closes |
| Hangouts that are over | Small | The place after 30 days; the rest stays |
| Supabase's own list of sign-ins | A line for each time a phone renews its sign-in | Nothing. It can be switched off in the dashboard, under Auth |
| What the timed jobs ran | 1,850 lines a day | **New:** two weeks are kept |

Check-ins and notices go after 30 days, sent pushes and live messages after 3, visits by the day after 40.

## What this does not prove

- **GitHub's machine is not Supabase's.** Database, gateway and callers share four processors there, without a phone network. The waits are good for comparing. How much a shared processor of Supabase gives for three hours on end is not on its pages.
- The limits of the plans were read, not reached, except the live messages of the free plan. The size of the pictures (220 KB) is a guess, and the traffic hangs on it.
- **The door of an event was not played yet with tickets.** The scene `tonight` has it since piece 5b: two events of 40 at once, four hosts who scan, every guest with the ticket in front (a live line, and a question every 3 seconds), the two counters, and 40 people on the Communities tab and the events' pages. Run it once before launch: Actions, Load test, scenes `tonight races`.

## What would help next, in this order

1. **An open chat that reads itself again now and then.** The app reads a chat when a signal comes or the line comes back. A signal that is lost leaves a message unseen until the next one. Reading every 30 seconds while the chat is open would close that hole.
2. **A small copy of each profile picture.** Rows and the map load the full 1,080 pixels for a circle of 40. Nearly all of the traffic is that.
3. **What a title gives away.** For somebody who is not verified, most of the time left in `community_events` goes to asking whether an event's title names its café (`private.names_place`), again for every event each time the app opens. The words of each café could be kept ready.
4. **Links to pictures** hold for one minute and are asked for again each minute: a tenth of the work. Five minutes would do, if a picture that is taken away may stay visible that long.
