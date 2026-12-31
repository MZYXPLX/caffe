# Contract: hangouts

The server half of hangouts (D98, D130, owner's direction of 23 Dec 2026, section 7; boards 21.1 to 21.26 and 7.15), and of `docs/LAUNCH-FLOWS.md`, flows 3 and 9 to 13. Migrations `20270102100000` to `20270102130000`, and `20270125100000` to `20270125130000` for one that starts now. Tests 125 to 129 and 240 to 244. It stands on `verification.md`, `people.md`, `chat.md`, `pushes.md` and `friends.md`. The app's screens build on "For the app", the admin on "For the team".

Everything goes through functions. The tables are in the `private` schema and no client reads them. Every function needs a signed-in person (`42501` otherwise): a link to a hangout asks for the sign-in first.

**Two kinds.** A planned one has a day and a time and a place (`now` false). One that is on now (`now` true) starts at once, at the café where its starter is checked in, and is over after two hours. A person can have one of each: neither counts against the other.

**The one rule.** The place of a hangout is given to the person who started it and to the people they accepted, while the hangout is on. One that is on now also gives it to the starter's friends, for as long as it is on. Everybody else gets the area and the time. No other answer, refusal, chat line, report or export has the place in it, and of the notices and pushes only "Ayesha started a hangout", to those friends. `private.hangout_place` decides it, for all of them.

**And who else is there.** Whoever comes to one that is on now is at that café too. So who is going is told only to the people who are in it: the starter and who was accepted. Everybody else reads at most how many places are left, and no name. Who comes to a planned one is told to everybody who sees it, until it begins, as before.

## Who sees a hangout

| Access | Who | Gets |
|---|---|---|
| starter | Who started it. | Everything. |
| going | Accepted, and still verified. | Everything, with the place. |
| friend | While one is on now: a friend of the starter who is not verified, when it is open to all. | The title, the place, the area, until when it is on, who started it and `places_left`. Nothing about who is going: `guests` is empty, and `people` and `going` are null. The button is `verify`. |
| open | A verified person. For a women-only hangout a verified woman. | Everything but the place and the chat. While one is on now `guests` is empty too, and a friend of the starter gets the place. |
| locked | Somebody who is not verified, when the hangout is open to all. | Title, day, area and `"verify": true`. Not who started it, and not the time. |
| none | Women-only and not a verified woman. Either of this person and the starter blocked or hid the other. Either of this person and somebody going to a planned one blocked the other. This person is suspended. One that was on now is over, and this person was not in it and had not asked. | The same as for a hangout that does not exist. |

Show null and `P0002` as "This hangout isn't available to you". Never say more: the server does not tell the app why. The words have to fit one that is over too: a friend who taps an old notice gets null, and cannot tell "she left" from "she hid me".

**A block with somebody who is in it.** A planned one is not available to who has it, as above. One that is on now stays as it is, for as long as it is on. If it went away when that person comes and came back when they leave, it would say where they are and until when, and the café is known. So whoever has the block can ask, the starter does not see that they wait and is not told, and the request runs out at the end like any other. When the other one leaves before that, the starter sees it. The two can never both be in it. The price: nobody warns them. Somebody who sees one that is on now, with a person in it with whom they have a block, asks and gets no answer. The app must not say why, because it does not know either.

What each of them reads of one, by whether it is on. "Friend": they are friends now, and neither blocked or hid the other.

| | Planned | On now | Over |
|---|---|---|---|
| Accepted | place, chat | place, chat | chat, until 24 hours after the start |
| Friend, verified | area, time, "Ask to join" | **café**, "Ask to join" | gone |
| Friend, not verified | title, day, area | **café**, who started it, until when, places left, "Verify it's you" | gone |
| Verified | area, time, "Ask to join" | area, until when, "Ask to join" | gone |
| Not verified | title, day, area | title, "now", area | gone |
| A block with somebody who is going | nothing | the same as without the block | gone |
| Signed out, blocked or hidden either way, suspended | nothing | nothing | nothing |

"Gone": `hangout_page` is null. `ask_hangout` is refused with `P0002`, as after a hide or a block. Who had asked and was not let in still reads `over`, without who and until when, and asking again gives them and who was in it `CF183 over`. `report_hangout` still works for everybody who could see it: being able to report comes first.

A women-only one is there only for verified women: for everybody else, friends too, it does not exist. Tests 241 and 243 are this table.

## Refusals

An error. Decide by the code and by `details`, never by the message. Nothing was written.

| Code | `details` | Meaning |
|---|---|---|
| `P0002` | `not_found` | No such hangout, not available to this person, or not theirs. For an answer to a request: the person is not waiting any more ("Omar withdrew the request", 7.15). |
| `CF164` | `verify` | Not verified. Open "Verify it's you". |
| `CF070` | `terms` | The terms for meeting people come first: `accept_meeting_terms`. |
| `CF071` | `suspended` | The team suspended this person. |
| `CF073` | `words` | The title or the place has a word the team does not allow. |
| `CF074` | `contact` | A phone number or a link in the title. |
| `CF122` | `day` | Too many in 24 hours. `hint` is the time from which it works again, as ISO text. |
| `CF180` | `one_open` | They have a hangout to come already. `hint` is its id: open it instead (21.1). |
| `CF181` | `full` | Every place is taken. |
| `CF182` | `declined` | They cannot ask again for this one. |
| `CF183` | `cancelled`, `started`, `over` | Too late for this. Load the hangout again. |
| `CF184` | `women` | Only a verified woman can make a hangout women-only. |
| `CF185` | `going`, `who` | Fewer people than are going already; who can ask is fixed once somebody is going. |
| `CF186` | `place_in_title` | The title names the café, a part of the address, or the neighbourhood where the area leaves that out. Everybody reads the title, so ask for another one. |
| `CF187` | `hangout_on` | One of theirs is on now. `hint` is its id. Also from `check_in` (`check-in.md`). |
| `CF188` | `not_here` | They are not checked in there any more. |
| `22023` | `title`, `starts_at`, `people`, `place`, `point`, `cafe`, `yourself`, `accept`, `reason`, `note` | A value the app should not have sent. |

## For the app

### A person

```json
{ "id": "uuid", "name": "Example", "initials": "EP", "photo": null, "picture": "<path in verification-pictures>",
  "since": "2026-06", "communities": [{ "id": "uuid", "name": "Example Readers", "kind": "Book circle" }] }
```

- `name` is the first name. `since` is the month they joined, `YYYY-MM`.
- Show `picture`, the approved profile picture; without it the initials. `photo` is always null. `picture` is null when the viewer may not open the page. Load it as in `people.md`, "The picture".
- `communities`: only those of somebody who shows their name in communities.
- Tapping a person opens `person_page(id)`.

### A hangout

```json
{
  "id": "uuid", "title": "Board games", "verify": false, "status": "coming",
  "day": "2027-01-03", "area": "Example Town", "city": "Lahore",
  "starts_at": "2027-01-03T11:00:00+00:00",
  "now": false, "until": null, "where": null, "coming": null,
  "women_only": false, "people": 4, "going": 2, "places_left": 2,
  "starter": {},
  "mine": { "status": "none" },
  "button": { "kind": "ask" }
}
```

Locked, and this is all of it: `id`, `title`, `verify` true, `status`, `day`, `area`, `city`, `now`, `mine`, `button`; `until`, `where` and `coming` are there and null.

- `status` of a planned one: `coming` until the start, `on` for 24 hours after it, then `over`. Or `cancelled`. For somebody who is not verified it goes by the day: `coming` until the day is over, because a change at the start would tell the hour.
- `status` of one that is on now: `on` until `until`, then `over`, for who was in it or had asked. Never `coming` or `cancelled`.
- `until`: when one that is on now ends by itself, and for who was in it when it ended. Null for a planned one, for somebody who is not verified and no friend, and for who only asked once it is over.
- `where`: the name of the café or the place, for whoever gets the place and while they get it. Else null.
- `coming`: for the starter, the first names of who is going, in the order they were accepted. Null for everybody else.
- `area` is the neighbourhood, its group ("Gulberg") or null: write the city alone. See "Where it is" below. The starter and who gets the place read the neighbourhood itself.
- `people` is how many can come, without the starter. `going` is how many were accepted. Both are null for a friend who is not verified: with `places_left` either would count who is going.
- `starter` is a person, or null: they deleted their account, or the hangout started or was cancelled and the viewer is not in it.
- `mine.status`: `starter`, `going`, `asked`, `declined` or `none`. `declined` is also somebody whom the starter removed: never say which.
- `waiting` is there only for the starter: how many wait for an answer.

`button` is null or has a `kind` (21.7):

| `kind` | Board | Tap |
|---|---|---|
| `verify` | not drawn | The screen "Verify it's you" |
| `ask` | 1 | `ask_hangout` |
| `requestSent` | 2 | `withdraw_hangout_request` |
| `youAreGoing` | 3 | `leave_hangout` |
| `full` | 4 | none |
| `cancelled` | 5 | none |
| `over` | 6 | none |

Null for the starter, and for somebody who was declined: leave the button out.

### Reading

| Function | Gives |
|---|---|
| `my_hangouts()` | `{"access", "own", "own_now", "on_now", "yours", "open"}`, see below. |
| `hangouts_near()` | What this person could join in the next seven days, for the line above the map and its list. See below. |
| `hangout_page(p_hangout_id uuid)` | One hangout, or null: not available. Also `guests`, `place`, `chat_id`. |
| `hangout_requests(p_hangout_id uuid)` | 21.11 to 21.13, for the starter. `P0002` for anybody else. |

**`my_hangouts()`**, for 21.1 and 21.2:

- `access`: `ok`, `verify` (not verified: the rows in `open` are locked) or `suspended` (both lists are empty; `meeting_access()` has the reason).
- `own`: the id of their own planned hangout to come, or null. While there is one, "Plan for later" opens it.
- `own_now`: the id of their own that is on now, or null.
- `on_now`: what is on now. Their own first, then the ones they are in or asked for, then those they could join, the one that started first on top.
- `yours`, planned ones only: what they started, are going to or wait for an answer from, the soonest first. A hangout stays here for 24 hours after its start, so that its chat and place are at hand. A cancelled one leaves at once.
- `open`: the other planned ones that have room, the soonest first, at most 100. Not those they were declined from. For somebody who is not verified the order is by day, and says nothing about the hour.

**`hangouts_near()`**, for flow 3:

```json
{ "access": "ok",
  "groups": [{ "group": "Gulberg", "areas": ["Gulberg II", "Gulberg III"] }],
  "hangouts": [{ "id": "uuid", "title": "Board games", "group": "Gulberg" }],
  "events": [{ "id": "uuid", "title": "Short stories", "day": "2027-01-03", "area": "Gulberg III", "group": "Gulberg", "community": { "id": "uuid", "name": "Example Readers", "mark": false } }] }
```

- **It takes nothing.** The answer is the whole city's, and the phone picks the group around the person: the server is not told where that is. `groups` has every group with a café on the map, also one with a single neighbourhood.
- `hangouts`: a hangout as above, with `group` one thing more, null when `area` is null. On now first, then the soonest, at most 100 of each. Only what they could still ask for: not their own, not one they asked for, are in or were declined from, and no full one. "The next seven days" is today and the six days after it.
- `events`: only for somebody who is not verified, whose map has none: the confirmed ones of the same seven days that are not women-only, of communities that are not hidden. No hour and no café. `area` can be the city, and `title` the community's name, as on the tab (`events-access.md`).
- Suspended: all three lists are empty. Signed out: `42501`, so show no line.

**`hangout_page`** adds:

- `guests`: the people going, in the order they were accepted, without the caller and without people whom the caller hid. For who is not in it: only of a planned one, until it begins. **Of one that is on now it is empty for everybody who is not in it**, so show the number of places left there and no pictures.
- `place`: null for everybody but the starter, the people going and, while it is on now, the starter's friends. Null for them too once it was cancelled or is over (the starter keeps it for 30 days).

```json
{ "kind": "cafe", "cafe": { "id": "uuid", "brand_id": "uuid", "name": "Example Coffee", "area": "Example Town", "city": "Lahore", "address": "", "lat": 31.5, "lon": 74.3 } }
{ "kind": "elsewhere", "name": "House 1, Example Road", "lat": 31.5, "lon": 74.3 }
```

`brand_id` is null at a café without a brand.

- `chat_id`: for the starter and the people going. Everything else about the chat is in `chat.md`. 21.10 hides "Open chat" until `going` is 1. Null once the chat was deleted, 30 days after it closed.

**Never show `place` from a saved copy.** Leave it out of what the phone saves, or ask again first: somebody who was removed must not find it there.

**`hangout_requests`**:

```json
{ "id": "uuid", "title": "Board games", "status": "coming", "now": false, "until": null, "people": 4, "going": 2, "full": false,
  "waiting": [{ "id": "uuid", "name": "Example", "asked_at": "..." }],
  "guests": [{ "id": "uuid", "name": "Example", "accepted_at": "..." }] }
```

Each is a whole person as above, with one time more. `waiting` is in the order they asked. `full`: Accept is grey (21.12). Somebody who withdrew, whom the starter hid or who is not verified any more is not in it. Nor, while it is on now, is somebody who has a block with a person who is going.

**7.15, a person's page from Requests:** `person_page(person)` for the page and `hangout_requests` for whether they still wait and whether it is full. The two buttons call `answer_hangout_request`.

### Starting one now

```
start_hangout_now(p_id uuid, p_check_in_id uuid, p_title text, p_people integer, p_women_only boolean)
```

Answers with `hangout_page`.

- `p_check_in_id`: their check-in that is on (`check-in.md`). It decides the café; the call has no place. `CF188` when it is over, was left, or is somebody else's.
- `p_id` is made on the phone once for each time the sheet opens. The same call again gives the same hangout, whatever else is in it, also when that is over. **It is not the hangout's id**, which is in the answer: nobody can try out ids with it.
- Title, people and women-only as below. The limit of 5 in 24 hours is one for both kinds.
- The check-in ends when the hangout does: `until` of the check-in moves to two hours from now.
- Its chat is made with it, with the starter alone in it. 21.10 hides "Open chat" until `going` is 1.
- The starter's friends are told, see "Notices".

**While it is on,** asking, answering, withdrawing, leaving and removing work as for a planned one before its start. `change_hangout` and `cancel_hangout` are refused with `CF183 started`.

**How it ends:**

| | Told | Chat |
|---|---|---|
| By itself, two hours after the start | nobody | open until 24 hours after the start |
| The starter taps "I've left", checks in somewhere else or signs out | who is going and who waits, once: that it is over, without a reason | the same |
| The team ends it | the same, and the starter reads the team's reason | closed at once |
| The team suspends or bans the starter; their verification is taken back; they delete the account; they are corrected to not a woman and it is women-only | who is going and who waits, as above | open until 24 hours after the start, without a starter who was suspended, banned or is gone |

At that moment the place is gone for everybody but the starter, requests that wait lapse, and friends do not see the starter at the café because of it any more. When the team ends it, the check-in stays, and is one of two hours from its beginning again.

### Starting, changing, cancelling a planned one

```
start_hangout(p_title text, p_starts_at timestamptz, p_people integer, p_women_only boolean default false,
              p_cafe_id uuid default null, p_place text default null, p_lat double precision default null, p_lon double precision default null)
change_hangout(p_hangout_id uuid, p_title text default null, p_starts_at timestamptz default null, p_people integer default null, p_women_only boolean default null,
              p_cafe_id uuid default null, p_place text default null, p_lat double precision default null, p_lon double precision default null)
cancel_hangout(p_hangout_id uuid)
```

All three answer with `hangout_page`.

- Title: one line of 1 to 60 characters. People: 2 to 8, without the starter. Time: still to come, and at most 14 days ahead (the whole of the 14th day in Lahore).
- **The place** is any café people can see, with a punch card or without, `p_cafe_id`, or free text of 1 to 120 characters with a point on the map: `p_place`, `p_lat` and `p_lon` together. Let the person put a pin on the map. With a café the other three are ignored.
- **Women only:** offer it only when `my_verification().woman` is true.
- `change_hangout`: null keeps what there is. Only before the start. Who can ask is fixed once somebody is going, and `p_people` cannot go below `going`.
- A new time or place tells everybody going. They keep their place and can leave. A new title or number tells nobody.
- `cancel_hangout`: only before the start. Everybody going or waiting is told, the chat closes, and a new one can be started straight away.
- After a lost connection send the same `start_hangout` again: `CF180` with the id says that the first one arrived.

### Asking and answering

| Function | Who | |
|---|---|---|
| `ask_hangout(p_hangout_id uuid)` | verified | One tap, no note. Answers with `hangout_page`. |
| `withdraw_hangout_request(p_hangout_id uuid)` | who asked | Answers with `hangout_page`. When they were accepted a moment before, it says `going`. |
| `leave_hangout(p_hangout_id uuid)` | going | The chat is gone for them at once, and the place too, but see below. They can ask again. Answers with `hangout_page`. |
| `answer_hangout_request(p_hangout_id uuid, p_person_id uuid, p_accept boolean)` | the starter | Answers with `hangout_requests`. `CF181 full`, `P0002` when they are not waiting any more. |
| `remove_from_hangout(p_hangout_id uuid, p_person_id uuid)` | the starter | Out of the hangout and the chat. They cannot ask again. Answers with `hangout_requests`. |

- Doing any of these twice changes nothing.
- **A friend of the starter who leaves, is removed or is declined still reads the café while one is on now**, because friends do. The place is gone at once only for who is no friend. To end it for a friend the starter stops being friends with them, hides them or blocks them.
- Two people accepted at the same moment for one place: one is in, the other answer is `CF181`.
- Requests that wait at the start lapse by themselves. The button then says `over`.
- Leaving and removing work until 24 hours after the start, because of the chat. After the start of a planned one, and after the end of one that was on now, nobody is told.

**Limits,** in 24 hours for each person: 5 hangouts started, 20 requests, 10 changes of time or place.

### Reporting and blocking

| Function | |
|---|---|
| `report_hangout(p_hangout_id uuid, p_reason text, p_note text default '')` | The hangout, and with it who started it. For whoever sees it, and for whoever was in it or asked, also after a block or a removal. |
| `report_from_hangout(p_hangout_id uuid, p_person_id uuid, p_reason text, p_note text default '')` | A person met in it. **Use this one and not `report_person` on every hangout screen:** it also works for somebody who left, was removed or blocked the caller, until 30 days after the start. For who was in it, about anybody in it; the starter also about who asked. |

Both answer as `report_person`. The reasons are the same; 21.19 shows all but the first. For a message and a photo: `report_chat_message`, `report_page_photo`.

`block_person` between the starter and somebody in a hangout to come or on now takes that person out. Between two people who both go, whoever blocks leaves: say so before the block. Between somebody who goes and somebody who waits, the request to a planned one lapses, and that to one that is on now stays and is not shown to the starter. Nobody is told that there was a block. `hide_person` takes nobody out: ask whether to leave (21.20).

**A planned one that has begun, is over or was cancelled:** a block with the starter takes nobody out of it any more, but for the starter it reads as if that person had left: not in `guests`, not in `coming`, not in `going`, and `remove_from_hangout` answers as for somebody who left (`20270220110000_who_left_a_hangout.sql`, `private.hangout_guests`, test 371). For everybody else in it nothing changes, the number too. Whoever adds an answer for the starter takes who is going from `private.hangout_guests`, not from the table.

### Notices

Kind `hangout`, channel `events`, switch `hangouts`. Targets: `{"screen": "hangout", "hangoutId"}`, `{"screen": "hangoutRequests", "hangoutId"}` and, for who was in one that ended, `{"screen": "chat", "chatId", "hangoutId"}`.

| When | Who | In the list | On a locked screen |
|---|---|---|---|
| Somebody asks, and the starter can see it | starter | "Example asks to join" | "Someone asks to join your hangout" |
| Accepted | that person | "You are going to Board games", the time, "The place is in the app." | "You are going to a hangout" |
| Declined, or removed | that person | "There is no place for you in this hangout" | the same, without the title |
| Somebody left | starter | "Example left your hangout" | "Someone left your hangout" |
| New time or place | who is going | "A hangout has changed"; its title and time, and "The time has changed", "The place has changed" or both | "A hangout has changed" |
| Cancelled | who is going or waiting | "Board games is cancelled" | "A hangout is cancelled" |
| One that was on now ended before its time | who was going | "The hangout has ended"; its title, and until when the chat stays open. It opens the chat. When the team ended it the chat is closed: the line says so, and it opens the hangout's page | "The hangout has ended" |
| The same | who was waiting | "The hangout has ended"; its title, and "There are others in the app." It opens the hangout's page | the same |
| The team ended it | starter | the reason | "A message from the Commotion team" |

For one that is on now the line has "now" in the place of the day and the time.

None of these says where a hangout is, and none names its neighbourhood. None says why one ended, and one that ended because the starter left, checked in elsewhere or signed out is the same notice in every part. Nobody is told that a request lapsed.

**`friend_hangout`**, switch `friend_hangouts`: "Ayesha started a hangout", "Coffee and a chat, now at Fernhouse". The push says the same, café and all: that is the owner's rule for this one. Target `{"screen": "hangout", "hangoutId"}`.

- To every friend who gets the place: verified or not, and for a women-only one only verified women.
- At most three in 24 hours from one person to each friend. A fourth hangout starts and tells nobody. A friend who may not see women-only ones is counted without them, so no missing notice gives one away.
- **It is there only while the place is theirs to know.** The list, the number on the icon and "Export my data" leave it out from the second the hangout ends, the friendship ends or one of the two blocks or hides the other, and a push that waits does not go (`private.friend_notice_stands`). A push that is on a phone already stays there until the phone takes it away. A phone without a connection gets it for 30 minutes at most: later the starter can be gone.

**`hangout_soon`**, switch `hangouts`: "Your hangout is in 2 hours", with the title and the time, and no place. On a locked screen without the title. To the starter and who is going, for planned ones, by the job of every 15 minutes, so up to 15 minutes later. Not to somebody who was let in, or whose hangout was planned or moved, less than two hours before. Once for each day it stands on: moved to another day it is said again.

**`hangout_message`**, switch `hangouts`: new messages in the chat of a hangout, only ever a push. Those of a friend's chat stay `message`.

### What it does not touch

No XP, no punches, and nothing on the Explore map. A person's page counts the hangouts they started or were going to, and how many they started (`people.md`, "The numbers").

## Who may open whose page

`private.hangout_tie(viewer, person)`:

| Answer | While |
|---|---|
| `together` | They are friends. Both are in the same hangout, until 24 hours after its start. The person asked to join the viewer's, or the viewer asked to join the person's, until the answer. |
| `seen` | The viewer sees a planned hangout to come, and the person started it or is going. The viewer sees one that is on now, and the person started it: **the page of who is going to that one opens only to the people in it.** Not for a viewer who is not verified. Both are still in the chat of a hangout that is over or was cancelled, until the chat is deleted. |
| null | Otherwise. Declining, withdrawing, leaving, removing, cancelling and the start each end what they ended. |

## What happens to a hangout when somebody goes

| | Their own planned hangout to come | Hangouts of others |
|---|---|---|
| Suspended, banned, verification taken back, account deleted | Cancelled, everybody told, no reason given | Out, the starter hears that they left; a request is withdrawn |
| Corrected to not a woman | The same, for women-only hangouts | The same, for women-only hangouts |
| The same after the start | Goes on without them, and they are out of the chat | Out of the chat |

Their own that is on now is over at once, in each of these: "How it ends" above.

Nothing of this comes back when a suspension or a ban is lifted or an account is restored; who was out can ask again.

## Where it is, for people who are not accepted

- A café gives its own neighbourhood.
- **The neighbourhood is told only where it can mean three cafés on the map or more.** With fewer, `area` is its group ("Gulberg"), when the neighbourhoods of the group that have fewer than three have three together; else null, the city alone. So one café never stands behind a name. `private.hangout_shown_area` decides it, for events too (`events-access.md`), for planned ones and those on now, at a café and elsewhere, when somebody asks and not when the hangout is saved. The title may not name what the area leaves out.
- For free text it is the neighbourhood of the nearest café on the map, when that is within 3 km; further away only the city; more than 60 km from every one is refused (`22023 point`). It is worked out once, when the hangout is saved, and only the name is given: never a distance, never an order by distance.
- Whether the place is a café or not is not told either.

## What is kept

| | |
|---|---|
| The place | Its own table, `private.hangout_places`. Deleted 30 days after the start or the cancelling, and at once when the starter deletes the account. |
| The chat | `chat.md`: closed 24 hours after the start, or at once when cancelled or ended by the team; deleted 30 days later. |
| The hangout and who was in it | Kept, for the number on the person page. The rows lose the name of who deleted the account, and the title is "A hangout" for everybody else as soon as the starter deletes the account, in the chat and in notices too. It goes for good when the account is erased. |

`private.my_hangouts_data(p_user uuid) returns jsonb`, for `my_data()` as `hangouts`: `{"started": [{"title", "starts_at", "people", "women_only", "area", "city", "place", "lat", "lon", "created_at", "cancelled_at", "ends_at"}], "asked": [{"day", "area", "city", "state", "asked_at", "accepted_at", "ended_at"}]}`. Of other people's hangouts it has no title and no place, the area as a stranger reads it, and a removal is `declined`.

## For the team

`42501` for anybody else.

- `team_people_reports()` has these reports with the kind `hangout`. `snapshot`: `{"name", "title", "starts_at", "now", "area", "city", "women_only", "people", "going"}`, with the area as a stranger reads it. **The place is not in it.**
- `team_end_hangout(p_hangout_id uuid, p_reason text, p_report_ids uuid[] default '{}')`: ends one that is to come or on. It answers its reports with `hangout_removed`, tells the starter the reason and everybody else only that it is cancelled, or over when it was one that is on now. Its chat closes at once, of both kinds. `55000 cancelled`, `55000 over`.
- A person: `team_suspend_person` and `team_ban_person`, as for any report. Both take them out of every hangout.
