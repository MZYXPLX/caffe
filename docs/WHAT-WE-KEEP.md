# What we keep about people

Every kind of thing the app and the server collect or keep about a person, read from the code on 31 Dec 2026 (`main` at `8f93bb63`, migrations up to `20270128160000`; the rows about photos taken off, reports, warnings and staff up to `20270217100000`). The privacy page, the terms and the stores' forms (`STORE-LISTINGS.md`, section 3) are checked against this file. **When a job changes what is kept, who sees it or for how long, it changes the row here in the same pull request.** Where a text and the code disagree is listed at the end.

How to read it: names in code letters are tables, functions or files. The newest text of a function wins; several were changed later by a migration that replaces a part of them, so read them from a database with all migrations (`\sf private.archive_account`), not from the first file that has them. "The erase" is `private.erase_archive`, 30 days after an account is deleted. "Team" is `public.admins`.

Nothing here is read by a client straight from a table unless a row says so: every answer goes through a function that checks who asks, and files through a rule in storage.

## Signing in and the account

| What | Where | Why | Who sees it | How long, and what deletes it | Proof |
|---|---|---|---|---|---|
| Name | `users.display_name`; also what Google or Apple sent, in `auth.users` | To say who somebody is | Below, by part. Full name: reviews, members and guests who show it, hosts, the barista, the person's page. First name: friends, hangouts, chat | Until the account is deleted; its archive goes with the erase | `finish_sign_up`, `private.first_name`, `private.customer_name` |
| Email address, or Apple's hidden one | `auth.users`, `auth.identities`. In no table of ours | Signing in | The person. The team in the sign-in service's own pages | As the name | `docs/contracts/sign-in.md` |
| Number that stands for the Google or Apple account; the address of the Google picture (never shown) | The same | Signing in | Nobody in the app | As the name | `auth.identities` |
| Phone number | `users.phone` | Nothing at launch: signing in with a number is off | Nobody. Empty for everybody who signed in with Google or Apple | As the name | `sign_in_settings.phone_codes` |
| 18 or over, and which terms were accepted when | `app_terms_acceptances`, `meeting_terms_acceptances`, `review_terms_acceptances` | Proof of the yes | The person, in their copy | As the name | `finish_sign_up`, `accept_meeting_terms` |
| When and where somebody signed in: internet address, browser or app, when the sign-in was renewed | `auth.sessions`, `auth.audit_log_entries` | The sign-in service does this by itself | The team, in the sign-in service's own pages | A session until sign-out; the log until the erase | `private.erase_archive` (last part) |
| Settings: notifications, home area, name shown in communities, read marks | `person_settings`, `users.show_name`, `chat_settings` | To do what they say | The person | As the name | `my_settings`, `set_home_area` |
| A deleted account, whole | `archived_accounts` | To put it back, and for refunds that are owed | The team, by hand | 30 days, then emptied | `private.archive_account`, `erase_accounts` (nightly) |
| A banned person's sign-in, scrambled | `banned_identities.hash` | To refuse a new account | Nobody; it cannot be turned back | For good | `private.identity_hash` |

## The person's page

| What | Where | Why | Who sees it | How long, and what deletes it | Proof |
|---|---|---|---|---|---|
| Up to 6 photos, up to 3 answers | `page_photos` and the bucket `person-photos`; `page_prompts` | So that people can judge a meeting | Friends, people in the same hangout, and verified people who can see a hangout this person starts or a planned one they go to. Or only friends and people in their hangouts, as the person sets | Taken off by the person: hidden at once, erased 30 days later. While a report about it is open it waits, and then 30 days from the answer. Taken off by the team: until the erase | `private.may_open_page`, `private.hangout_tie`, `remove_page_photo`, `private.forget_removed_page_parts` (nightly) |
| Approved profile picture, and a small copy of it for lists | Bucket `verification-pictures` | The picture beside the name | As the page. Also the hosts of any event the person has or had a place at, or paid for, also when the page is private (point 5) | Until a new one is approved; else the erase | `private.may_see_picture`, `verification_cleanup` |
| Home area | `person_settings.home_area` | Hangouts nearby | The page shows its group ("Gulberg"), the person sees the neighbourhood | Until changed or deleted | `person_page` |
| Numbers: café visits, cafés, events, hangouts | Counted; what is left of old check-ins in `kept_visits`, `kept_cafes` | The page | The person up to yesterday. Others once a week, up to Sunday. Never which café or day | At once with the account, into no archive | `private.page_events`, `docs/contracts/people.md`, "The numbers" |

## Verification

| What | Where | Why | Who sees it | How long, and what deletes it | Proof |
|---|---|---|---|---|---|
| Video of the face, no sound, 2 to 20 seconds | Bucket `verification-videos` | To see that it is them | A reviewer in whose scope it is, for two minutes after opening it, which is written down. Nobody else, not the person either | Deleted right after the decision; not sent: within half an hour of the start, or of the 15 minutes it had. **One that waits has no end of its own** | `open_verification_video`, `private.verification_cleanup` (every 10 minutes) |
| "I am a woman", and what the reviewer said | `verification_tries.says_woman`, `woman` | Women only events and hangouts; who may check the video | Reviewers. Nobody else is told; others can tell from a place at something for women only | Until the erase | `private.is_verified_woman` |
| The decision, by whom, when, the reason; who opened the video | `verification_tries`, `verification_changes`, `verification_views` | To answer questions about it | Reviewers; the person has the answer and the reason | Until the erase | `verification_request` |
| How many saw, started, finished or skipped the step in a day | `verification_counts` | To see whether it is too hard | Team. It has no person in it | For good | `count_verification_step` |

No face template is made. On an Android phone Google's ML Kit finds the face, on an iPhone the camera itself does.

## Cafés and punch cards

| What | Where | Why | Who sees it | How long, and what deletes it | Proof |
|---|---|---|---|---|---|
| Each scan: café, time, drinks, barista | `visits`, `visit_results` | Punches, rewards, visits of the café, the right to review | The person; the barista who scans (name, card, rewards, the last order within an hour); team. A café's owner: totals only | Until deletion; then it stays under an account without a name (point 8) | `staff_scan`, `private.archive_account` |
| Punches, cards, rewards | `punch_ledger`, `cards`, `rewards` | The punch card | The same | The same | the same |
| A score from visits, with monthly totals | `xp_ledger`, `season_totals`, `season_results`, `challenge_progress` | Nothing at launch: it is hidden (point 2) | The person, in their copy; team | Until the erase | `private.record_visit_core`, `my_data` |
| How many visits a café had on a day | `cafe_day_visits` | "Visits in 30 days" and "popular" on the map | Everybody, from 10 visits in 30 days on. It has no person in it | 40 days | `private.delete_old_check_ins` (nightly) |
| Asked for a punch card at a café | `card_asks` | To tell them when it comes | The person. Café and team: the number | Until deletion | `ask_for_card` |
| Named a missing café | `missing_cafe_asks` | To add it | Team: the name, and how many asked | Until deletion | `tell_missing_cafe`, `team_missing_cafes` |
| Words typed in search | Nowhere | | Nobody | Not kept: sent in the body of the call, which no function writes down | `search_cafes`, `app/src/data/live/explore.ts` |

## Checking in

| What | Where | Why | Who sees it | How long, and what deletes it | Proof |
|---|---|---|---|---|---|
| Which café, from when until when, and whether friends may see it | `check_ins` | "I'm at this café"; the right to review at a café without a card; the café's visits | Friends, only after a yes at this check-in or while the person's own hangout is on, for 2 hours, or 2 hours from the start of that hangout, 4 at most. The café is not told. The team has no page or function that shows it | The night after its day is 30 days back | `check_in`, `share_check_in`, `friends_at_cafes`, `delete_old_check_ins` |
| What stays of old ones: how many, and at which cafés | `kept_visits`, `kept_cafes` | The person's own numbers | The person | Until deletion, then at once | `private.delete_check_ins_of` |
| A warning: many cafés in a short time | `flags`, kind `check_in_burst`: how many cafés, how many days, never which | To find made-up locations | Team | A year after the team's answer; loses the person with the account | `private.find_check_in_flags`, `private.forget_old_reports` (nightly) |
| **Where the phone is** | **Nowhere.** Read while the app is open, on the phone | Nearest first, walking time, the 150 m of Check in | Nobody | Not sent, not kept | `app/src/data/location.ts`; no function takes a phone's place |

## Reviews

| What | Where | Why | Who sees it | How long, and what deletes it | Proof |
|---|---|---|---|---|---|
| Stars, tags, words, the day, "Checked in" or not; the café's reply | `reviews`, `review_replies` | Reviews | Anybody signed in, with the full name; never the hour. Not who blocked or hid each other | Until the person deletes it or the account | `private.review_item`, `private.day_only`, `delete_my_review` |

## Communities and events

| What | Where | Why | Who sees it | How long, and what deletes it | Proof |
|---|---|---|---|---|---|
| Joined or follows, and since when | `community_members`, `community_followers`, `community_alerts` | To tell them about events | The person. Members' full names only of those who show their name. Followers: a number | Until they leave or delete | `community_shown_members`, `leave_community` |
| Runs a community, under which name | `community_roles` | To run it | Everybody who opens it or its events | Until they stop | `event_page` |
| A place at an event: going, waiting, asked, cancelled | `event_rsvps` | To hold it | Hosts. Verified people: the names of those who show their name. Who asks to join: full name, and how many of the community's events they came to | Until deletion | `event_join_requests`, `event_shown_going` |
| Was there | `event_attendance` | "You were there", the white tick, the community's count | Hosts and the person; others only in a number | Until deletion; then under an account without a name | `private.page_events` |
| Asked for a community of their own | `community_requests` | To answer | Team; the person | Until deletion | `submit_community_request` |
| Announcements, photos of a community | `announcements`; bucket `community-pictures` | The community's page | Whoever may open it | An announcement goes with its writer. A picture off the page: that night; removed by the team: 30 days | `private.clean_community_pictures` |

**Tickets.** A code is made when the ticket opens, new every 2 minutes, and good once. Only its scrambled form is kept (`private.event_tickets`), and `private.door_minute` deletes it within a minute after it ran out. In `event_attendance` stands when somebody was scanned or marked by hand, which of the two, and by which host. The host sees the picture and full name at the door, or "Guest with a ticket" after a block. The barista is told that a guest was scanned in where the café gives a double punch.

## Paid events

| What | Where | Why | Who sees it | How long, and what deletes it | Proof |
|---|---|---|---|---|---|
| Screenshot of the payment | Bucket `payment-proofs`, `payments` | So that the host can find the money | The person, the hosts of that event. The team once somebody reported the payment. Never the café | 90 days after the event, longer while a report is open; 30 days after the account is deleted | `private.may_read_proof`, `private.forget_payments` (nightly) |
| The amount, the answers, refunds | `payments`, `payment_answers` | To settle it | The same | Stay for good; the host's note goes with the screenshot | the same |
| Host's account name and number | `event_terms` | To be paid | Verified people who take a place, each reading written down; the hosts | 90 days after the event; 30 days after the host's account is deleted | the same |

## Hangouts, friends, chat

| What | Where | Why | Who sees it | How long, and what deletes it | Proof |
|---|---|---|---|---|---|
| Title, time, number of people, area, women only or not | `hangouts` | The hangout | Verified people. Not verified: title, day or "now", area. Women only: verified women | **No end until the starter's account is erased**, then the title goes and the rest stays without a name | `docs/contracts/hangouts.md`, "Who sees a hangout" |
| The place: a café, or words and a point on a map, which can be a home | `hangout_places` | To meet | The starter and people accepted. While it is on now, at a café: also the starter's friends, verified or not (for women only: verified women) | 30 days after the start or the cancelling; at once when the starter deletes the account | `private.hangout_place`, `private.clean_hangouts` (nightly) |
| Who asked, was let in, left | `hangout_people` | To run it; the number on the page | The starter; people in it | As the hangout, without the name after deletion | the same |
| Who is friends with whom, since when | `friends` | Friends | The two of them. Nobody else, no number either | Until one removes the other or leaves. Nobody is told | `my_friends`, `remove_friend` |
| A friend's code | `friend_codes` | Adding | Who scans it: the first name | 5 minutes | `my_friend_code` |
| Punches of an order passed on: who, how many, when | `punch_shares` | To move them, and to take them back with the barista's undo | The two; team | Until deletion; then without the name | `share_punches` |
| Messages, photos, reactions, delivered, read | `chat_messages`, `chat_reactions`, `chat_members`; bucket `chat-photos` | Chat | The people in the chat. The team: a reported message and up to 5 before and 5 after, each opening written down | With a friend: until both delete it. A hangout's: 30 days after it closed, which is 24 hours after the start. Deleted for everyone: 7 days. An account's own: at the erase, unseen before | `private.clean_chats` (nightly), `team_open_chat_report` |

Chats are stored so that the server can read them. They are not end-to-end encrypted.

## Safety

| What | Where | Why | Who sees it | How long, and what deletes it | Proof |
|---|---|---|---|---|---|
| Blocked or hidden people | `person_blocks`, `hidden_people` | To keep them apart | The person | Until undone, or either account goes | `block_person` |
| Reports about a person, photo, hangout, message, payment, with a copy of it | `people_reports`, `chat_report_messages` | To answer them | Team, without who sent it | A year after the answer, or when the account they are about is erased if that is sooner. The copy of messages: 30 days after the answer. A report that keeps a photo hidden stays as long as the photo | `private.forget_old_reports` (nightly), `private.erase_archive`, `clean_chats` |
| Reports about a community or an event | `people_reports`, without a person | The same | Team | A year after the answer. What the sender wrote goes with their account if that is sooner | the same |
| Reports about a review | `review_reports`, `held_reports` | The same | Team; the café that sent one hears the answer | With the review. When its writer deletes it, held for the next one they write of the same café, a year at most | the key of `review_reports.review_id`, `delete_my_review`, `private.forget_old_reports` |
| Suspensions, bans, warnings about patterns | `people_suspensions`, `account_bans`, `flags` | To stop misuse | Team; the person reads the reason of a suspension | Suspension and ban: the erase. Warnings: a year after the answer | `private.find_flags`, `find_share_flags`, `private.forget_old_reports` |

## The phone, and what goes out

| What | Where | Why | Who sees it | How long, and what deletes it | Proof |
|---|---|---|---|---|---|
| iPhone or Android, since when, the secret behind the card's code | `devices`, `device_secrets` | The code works on one phone | Nobody. The team may read the row, not the secret | The secret until another phone takes over or sign-out. `last_seen_at` is only the first day: nothing moves it | `register_device`, `revoke_device` |
| Address for notifications | `devices.push_token` | To send them | Expo, Google, Apple; the team may read the row | Until sign-out | `app/src/lib/push.ts` |
| Notifications: the words | `notifications`; on their way `push_outbox` | The list, and the phone | The person. On a locked screen anybody: a friend's hangout names the café, a scan and a reward name the café | 30 days; on their way 3 days | `delete_old_notifications`, `private.push_job` |
| Copies of screens, chat photos that were opened, a message not sent yet | On the phone only | To open at once and without internet | The person | Sign-out | `app/src/lib/savedReads.ts`, `chatFiles.ts` |
| Counters of wrong tries and of how often | `friend_tries`, `chat_counts`, `pass_failures`, `digit_tries` | To stop guessing | Nobody | Minutes to a day after the next use; `digit_tries` 15 minutes; how often somebody wrote a review of a café, was answered there or saw the verification screen: two days | `verify_pass`, `private.clean_reward_digits` |

## People who work at a café

| What | Where | Why | Who sees it | How long, and what deletes it | Proof |
|---|---|---|---|---|---|
| Name on the counter phone, scrambled PIN, shifts, punches and rewards they gave | `cafe_staff`, `staff_pins`, `staff_shifts`, `punch_ledger` | To know who gave a punch | The café's owner and team; on the counter phone the names | The PIN: until they are taken off the list. The name, with an account: "Former staff" at its deletion. Without one: "Former staff" 12 months after they were taken off the list. What they did at the counter stays counted | `private.cafe_staff_removed`, `private.forget_former_staff` (nightly), `private.archive_account` |

## Other companies

| Company | Gets | Proof |
|---|---|---|
| Supabase | Everything above, as our database, files and sign-in; its own logs of requests with the internet address, for the days of our plan (7 on Pro) and daily copies of the database (7 on Pro) | `docs/PRODUCTION.md` |
| Google and Apple | The sign-in. The notification, with its words, for the phone. On Android the push part (Firebase) also makes a number for this installation, **as soon as the app opens** (point 3) | `docs/contracts/native.md` |
| Google, ML Kit, Android only | Make and model, versions, how well it works, a number for the installation. Never the picture | `app/react-native.config.js`; Google's page on ML Kit's data |
| Google Maps | The café's name and place when somebody taps Route; from an accepted hangout or a chat its place. Never who, or where the phone is, from us | `app/src/lib/directions.ts` |
| Expo | The address of the phone and the words of each notification. Updates of the app in test builds only: a store build asks it for none | `send-pushes`, `updates.enabled` in `app/app.config.ts` |
| The host of the team's pages (not chosen) | What the team opens there: names, reports, payments. Not the video, which goes from storage to the reviewer's browser | `admin/`, `docs/PRODUCTION.md`, step 11 |
| Cloudflare | Who opens the website | `web/site/README.md` on `web-site` |
| Sentry | **Nothing: switched off** (`SENTRY_DSN` is empty) | `app/app.config.ts` |

Not in the app: adverts, analytics, contacts, calendar, microphone, location in the background, payments by card.

## Where the code and a promise disagree

For repair, or for the owner to accept. The numbers stay as they are, also of what is repaired. The pages are written so that they are true today.

1. Repaired, `20270217100000`: a photo or an answer taken off a page is erased after 30 days. If the account is deleted before that, it goes with the erase.
2. **The score from visits is still counted** for everybody, is in "Export my data" (`seasons`, `challenges`) and in the answer to a barista's scan, though the app shows it to nobody. Either stop, or leave the one sentence about it on the privacy page.
3. **Google's Firebase starts with the app on Android**, also for somebody who refused notifications: nothing sets `firebase_messaging_auto_init_enabled` to false. Read from the library, not measured. Repair in the one native build: a small config plugin; the app asks for its address itself.
4. Repaired: the app's location screen says "Where your phone is stays on your phone."
5. **A host keeps the right to a guest's picture for good**, from any event of theirs (`private.may_see_picture`). Repair: until 30 days after the event, or while a payment is open.
6. Repaired, `20270217100000`: reports of every kind and the team's warnings go a year after the answer. One that nobody answers stays open. Reports about a review go with the review, or wait up to a year for the next one of the same person and café (`20270220140000`).
7. Repaired, `20270217100000`: the name of a barista without an account becomes "Former staff" after 12 months, and the PIN goes at once.
8. **After an account is erased its visits stay together**, with café, day and time, under one account without a name. For the lawyer: whether that counts as without a person.
9. **The child safety page says that we keep what an investigation needs.** Nothing in the code holds anything back: a removed message goes after 7 days, a reported person's account, photos and reports 30 days after they delete it. Until there is a way to hold, the team has to copy it by hand in time.
10. **"Erased for good after 30 days"** (app, deletion page): the daily copies of the database hold it for some days more, 7 on the planned plan. The privacy page says so.
11. **The barista's scan no longer says where a person has a place** (`staff_scan`). At a café that gives a double punch it says that a guest was scanned at the event there and how many drinks are still doubled, while the event is on (piece 5b).
12. **Apple's link is not ended at deletion** until Apple's keys are in (`docs/contracts/sign-in.md`).
13. **The Android app still opens `/c/` links** (`LINK_PATHS`), for one-time cards that are gone. Take it out in the one native build.
14. **"Everyone on Commotion"** is the app's name for the wider setting of who can open a page (`EditPageView.tsx`). The server opens it to far fewer: friends, people in the same hangout, verified people who can see one. And the third setting, nobody (`private`), is on the server without a button in the app, though `CLAUDE.md` promises it. Proposed: "People who can see your hangouts", and either the button or the promise.
15. **A photo that was uploaded for the page and never got on it** (the connection dropped, the page was full) stays in `person-photos` until the erase. Nobody is shown it. Repair: as `private.forget_payments` does for screenshots without a place, after a day.
