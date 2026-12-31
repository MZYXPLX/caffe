# Contracts

What the server answers, for whoever builds a screen or another server job on it. Each file has every function, argument, answer and refusal of its part.

| Contract | What it covers |
|---|---|
| [`people.md`](people.md) | The person page, photos, prompts, blocks, reports and suspensions |
| [`erase-and-ban.md`](erase-and-ban.md) | Deleted accounts: 30 days in the archive, then erased; bans; the pre-request check |
| [`sign-in.md`](sign-in.md) | Google and Apple, the terms, one-time links for roles, the counter phone's code, deleting an account, who is on the team |
| [`pushes.md`](pushes.md) | How any job tells a person something, and what a locked screen may say |
| [`verification.md`](verification.md) | Verifying people: the app's part, the reviewers' page, and the files that have to go |
| [`friends.md`](friends.md) | Friends by a code, and sharing an order's punches with them |
| [`check-in.md`](check-in.md) | "Check in", friends at a café, and what a check-in means for reviews and a café's visits |
| [`home.md`](home.md) | What Home asks: the next event, and whether it is somebody's first day |
| [`chat.md`](chat.md) | Chats between two friends and in a hangout: messages, photos, reactions, reports, and what is kept for how long |
| [`hangouts.md`](hangouts.md) | Hangouts: starting, asking and answering, who gets the place, leaving, reports, and the group chat |
| [`communities.md`](communities.md) | Following a community and its alerts, its photos and mark, invite links, where it meets, its past events, and "Most visited this month" |
| [`posting-events.md`](posting-events.md) | Posting an event at any café, moving it, who is asked and who is told |
| [`events-access.md`](events-access.md) | Who sees an event and who may come: verified people only, women-only events, walk-ins, and a place that stays hidden until then |
| [`door.md`](door.md) | An event's ticket, the scan at the door, guests marked by hand, and the hosts' list |
| [`store-build.md`](store-build.md) | What the app in the stores leaves out, how, and what checks it |

Two functions belong to several contracts. `public.my_data()` returns the part of each, in its newest migration. `public.check_request()` runs before every request, and there can be only one.

The counter's functions (the scan, an order, its undo, rewards, the double punch at an event) are in [`supabase/README.md`](../../supabase/README.md), under Counter functions.

## Error codes

A refusal is an error with a code (`error.code`) and, nearly always, a word in `error.details`. **Decide by the code and the word together, never by the message.** The same word under two codes is two things: `expired` is a one-time link under `CF102` and the turns of a verification under `CF162`.

Many functions answer with a `status` instead, where the screen has to go on or a wrong try has to be counted. Those are in the contracts, not here.

A `CF` code has one meaning. A new job takes numbers that are not in this table and adds its rows here in the same pull request. Kept for jobs that are on their way: `CF124` to `CF159`.

| Code | Word | Meaning | Where |
|---|---|---|---|
| `CF001` | | This phone is not set up as a counter | Counter |
| `CF002` | | Not on this café's staff | Counter |
| `CF003` | | The shift has ended: unlock the counter again | Every `staff_` function |
| `CF011` | `not_open` | The event is not open | Events |
| `CF012` | `started` | The event has started | Events |
| `CF013` | `full` | The event is full | Events |
| `CF014` | `not_going` | Not going to this event | Events |
| `CF015` | `declined` | The organisers could not give them a place | Events |
| `CF016` | `locked` | Time and café are locked in the last 3 hours | Events |
| `CF017` | `lapsed` | The request to the café was not answered in time | Events |
| `CF018` | `no_request` | This person is not asking to join | Events |
| `CF021` | | A review needs a visit in the last 30 days | Reviews |
| `CF022` | | Staff cannot review their own café | Reviews |
| `CF023` | | The team removed their review of this café | Reviews |
| `CF024` | | This is their own review | Reviews |
| `CF025` | | The review terms come first | Reviews |
| `CF031` | | The look changes once every 30 days | Owner |
| `CF032` | | The café looks like this already | Owner |
| `CF033` | | The perk can no longer change | Owner |
| `CF040` | `one_a_day` | One announcement a day | Communities |
| `CF050` | `sign_in`, `new_sign_in`, `code` | Deleting an account needs a fresh sign-in; one added less than a day ago does not count | `sign-in.md` |
| `CF051` | `only_owner`, `only_organiser` | Somebody else has to run the café or community first | `sign-in.md` |
| `CF052` | `restored` | This archive was put back before | SQL editor |
| `CF053` | `phone_in_use`, `sign_in_in_use` | The number, or the Google or Apple account, has a new account | SQL editor |
| `CF054` | `erased` | This account was erased for good | SQL editor |
| `CF060` | `name_taken` | A community has this name | Asking for a community |
| `CF061` | `bad_link` | Not an Instagram or WhatsApp group link | Asking for a community |
| `CF062` | `already_waiting` | One request at a time | Asking for a community |
| `CF063` | `already_organiser` | A second community is asked for through the team | Asking for a community |
| `CF064` | `not_allowed` | An earlier request broke the rules | Asking for a community |
| `CF070` | `terms` | The terms for meeting people come first | `people.md`, `hangouts.md` |
| `CF071` | `suspended` | Suspended from hangouts, photos and messages; also from verification | `people.md`, `verification.md` |
| `CF072` | `six_photos`, `three_prompts`, `pile_full` | The page is full | `people.md` |
| `CF073` | `words` | A word that is not allowed, in any text that strangers read | `people.md` |
| `CF074` | `contact` | No phone numbers and no links | `people.md` |
| `CF075` | `no_file` | No photo was uploaded at this path | `people.md` |
| `CF100` | `banned` | The caller is banned. Any request can give it: sign them out | `erase-and-ban.md` |
| `CF101` | `test_login` | A test login may not have this role | `sign-in.md` |
| `CF102` | `wrong`, `used`, `withdrawn`, `expired` | The one-time link does not work, and why | `sign-in.md` |
| `CF103` | `already`, `full`, `name_taken`, `staff_gone` | The link is good, but the role cannot be given | `sign-in.md` |
| `CF104` | `phone_off` | Phone numbers and codes are switched off | `sign-in.md` |
| `CF111` | `too_late` | Punches can be shared for 24 hours | `friends.md` |
| `CF112` | `not_enough` | Fewer punches are left to share | `friends.md` |
| `CF113` | `not_friends` | One of them is not a friend | `friends.md` |
| `CF114` | `cannot_receive` | Not answered since `20270128150000_share_names.sql`: it is `CF113` now | `friends.md` |
| `CF121` | `closed` | Nobody can write in this chat any more | `chat.md` |
| `CF122` | `minute`, `day`, `photos` | Too many messages, reactions or photos at once, or too much in a day: hangouts and what is asked for them, requests for a community, requests to cafés, postings of a community, reports, blocks, hides, the review of one café, phones signed in (100), proofs of payment, follows and pictures of a community; `hint` has the time from which it works again | `chat.md`, `hangouts.md`, `people.md`, `communities.md`, `posting-events.md` |
| `CF123` | `deleted` | The message was deleted, so it takes no reply and no reaction | `chat.md` |
| `CF160` | `waiting` | A verification is waiting for its answer | `verification.md` |
| `CF161` | `limit` | Too many tries to be verified | `verification.md` |
| `CF162` | `expired` | The turns of a try no longer count | `verification.md` |
| `CF163` | `no_video`, `no_picture` | The file was not uploaded | `verification.md` |
| `CF164` | `verify` | Only for people who are verified | `verification.md`, `events-access.md`, `hangouts.md` |
| `CF170` | `no_walk_ins` | The event takes no walk-ins | `events-access.md` |
| `CF171` | `not_on` | Walk-ins open 30 minutes before the start and close at the end | `events-access.md` |
| `CF180` | `one_open` | They have a hangout to come already; `hint` is its id | `hangouts.md` |
| `CF181` | `full` | Every place in the hangout is taken | `hangouts.md` |
| `CF182` | `declined` | They cannot ask again for this hangout | `hangouts.md` |
| `CF183` | `cancelled`, `started`, `over` | Too late for this in the hangout | `hangouts.md` |
| `CF184` | `women` | Only a verified woman can make a hangout women-only | `hangouts.md` |
| `CF185` | `going`, `who` | Fewer people than are going already, or who can ask is fixed | `hangouts.md` |
| `CF186` | `place_in_title` | The title says where the hangout is | `hangouts.md` |
| `CF187` | `hangout_on` | Their hangout is on now; `hint` is its id | `hangouts.md`, `check-in.md` |
| `CF188` | `not_here` | They are not checked in there any more, so no hangout starts | `hangouts.md` |
| `CF210` | `changed` | Another organiser changed the photos meanwhile | `communities.md` |
| `CF211` | `organiser` | Whoever runs a community cannot leave it | `communities.md` |
| `CF212` | `not_in` | No alerts without joining or following | `communities.md` |
| `CF213` | `removed` | The team took this picture off the page | `communities.md` |
| `CF220` | `day_limit`, `too_often` | Five other cafés, or twenty check-ins, today already | `check-in.md` |
| `CF241` | `own` | A reviewer's own request to be verified, which another reviewer answers | `verification.md` |
| `CF250` | `no_ticket` | No place at this event | `door.md` |
| `CF251` | `not_yet`, `over`, `cancelled` | The door is not open yet, or not any more | `door.md` |
| `CF252` | `marks_closed` | Marks change until 24 hours after the end | `door.md` |
| `CF253` | `scanned` | A scan is not taken back by hand, and a place is not given back after it | `door.md` |
| `CF254` | `no_place` | Nobody with a place has this key | `door.md` |
| `CF255` | `too_often` | Too many live codes for one ticket | `door.md` |

These codes are Postgres's own, so many functions share them:

| Code | Meaning | Words |
|---|---|---|
| `22023` | A value the app or admin should not have sent. The word names the value. | `about`, `accept`, `adult`, `answer`, `audience`, `below_going`, `cafe`, `cafe_closed`, `capacity`, `client_id`, `closes_at`, `count`, `description`, `drinks`, `ends_before_start`, `event`, `hours`, `in_the_past`, `kind`, `length`, `name`, `no_title`, `not_partner`, `note`, `often`, `path`, `people`, `photo`, `photos`, `picture`, `place`, `point`, `prompt`, `reaction`, `reason`, `repeat`, `reply`, `reports`, `request`, `role`, `scope`, `seconds`, `shares`, `starts_at`, `state`, `step`, `text`, `title`, `version`, `visibility`, `whatsapp`, `woman`, `yourself` |
| `42501` | Not signed in, or not allowed. | none, `signed_out`, `not_organiser`, `not_owner` |
| `55000` | Something changed in the meantime, or it cannot be done as things stand. Load again. | `already_banned`, `not_banned`, `on_team`, `last_on_team`, `already_suspended`, `not_suspended`, `already_withdrawn`, `closed`, `answered`, `no_video`, `flag_answered`, `not_waiting`, `changed`, `removed`, `undone`, `no_change`, `cancelled`, `over`, `no_card` |
| `P0002` | It does not exist, or not for the caller. Never says which. | none, `not_found`, `no_account` |
| `23505` | It is there already. | `already_runs`, `name_taken` |
| `23514` | A limit. | `last_one`, `three_already` |
| `PT403` | Supabase Auth turns it into status 403: this sign-in was banned. The app sees `sign_up_banned`. | `banned` |

Keep apart: `no_video` under `55000` is for a reviewer, whose request lost its video, and under `CF163` for the person who did not upload one. `name_taken` is a community's name under `CF060` and `23505`, and a name in a café's staff list under `CF103`. `closed` is a one-time link that is no longer open under `55000`, and a chat nobody can write in any more under `CF121`.
