# Contract: hangouts

The server half of hangouts (D98, D130, owner's direction of 23 Dec 2026, section 7; boards 21.1 to 21.26 and 7.15). Migrations `20270102100000` to `20270102130000`, tests 125 to 129. It stands on `verification.md`, `people.md`, `chat.md`, `pushes.md` and `friends.md`. The app's screens build on "For the app", the admin on "For the team".

Everything goes through functions. The tables are in the `private` schema and no client reads them. Every function needs a signed-in person (`42501` otherwise): a link to a hangout asks for the sign-in first.

**The one rule.** The place of a hangout is given to the person who started it and to the people they accepted, while the hangout is on. Everybody else gets the area and the time. No other answer, refusal, notice, push, chat line, report or export has the place in it.

## Who sees a hangout

| Access | Who | Gets |
|---|---|---|
| starter | Who started it. | Everything. |
| going | Accepted, and still verified. | Everything, with the place. |
| open | A verified person. For a women-only hangout a verified woman. | Everything but the place and the chat. |
| locked | Somebody who is not verified, when the hangout is open to all. | Title, day, area and `"verify": true`. Not who started it, and not the time. |
| none | Women-only and not a verified woman. Either of this person and the starter blocked or hid the other. Either of this person and somebody going blocked the other. This person is suspended. | The same as for a hangout that does not exist. |

Show null and `P0002` as "This hangout isn't available to you". Never say more: the server does not tell the app why.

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
| `CF186` | `place_in_title` | The title names the café or a part of the address. Everybody reads the title, so ask for another one. |
| `22023` | `title`, `starts_at`, `people`, `place`, `point`, `cafe`, `yourself`, `accept`, `reason`, `note` | A value the app should not have sent. |

## For the app

### A person

```json
{ "id": "uuid", "name": "Example", "initials": "EP", "photo": "<path in person-photos>", "picture": "<path in verification-pictures>",
  "since": "2026-06", "communities": [{ "id": "uuid", "name": "Example Readers", "kind": "Book circle" }] }
```

- `name` is the first name. `since` is the month they joined, `YYYY-MM`.
- Show `photo`, the main photo of their page; without one `picture`, the approved profile picture; without both the initials. Both paths are null when the viewer may not open the page. Load them as in `people.md` and `verification.md`.
- `communities`: only those of somebody who shows their name in communities.
- Tapping a person opens `person_page(id)`.

### A hangout

```json
{
  "id": "uuid", "title": "Board games", "verify": false, "status": "coming",
  "day": "2027-01-03", "area": "Example Town", "city": "Lahore",
  "starts_at": "2027-01-03T11:00:00+00:00",
  "women_only": false, "people": 4, "going": 2, "places_left": 2,
  "starter": {},
  "mine": { "status": "none" },
  "button": { "kind": "ask" }
}
```

Locked, and this is all of it: `id`, `title`, `verify` true, `status`, `day`, `area`, `city`, `mine`, `button`.

- `status`: `coming` until the start, `on` for 24 hours after it, then `over`. Or `cancelled`.
- `area` is the neighbourhood, or null when it is far from every neighbourhood with a café: write the city alone.
- `people` is how many can come, without the starter. `going` is how many were accepted.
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
| `my_hangouts()` | `{"access", "own", "yours", "open"}`, see below. |
| `hangout_page(p_hangout_id uuid)` | One hangout, or null: not available. Also `guests`, `place`, `chat_id`. |
| `hangout_requests(p_hangout_id uuid)` | 21.11 to 21.13, for the starter. `P0002` for anybody else. |

**`my_hangouts()`**, for 21.1 and 21.2:

- `access`: `ok`, `verify` (not verified: the rows in `open` are locked) or `suspended` (both lists are empty; `meeting_access()` has the reason).
- `own`: the id of their own hangout to come, or null. While there is one, "Start a hangout" opens it.
- `yours`: what they started, are going to or wait for an answer from, the soonest first. A hangout stays here for 24 hours after its start, so that its chat and place are at hand. A cancelled one leaves at once.
- `open`: the others to come that have room, the soonest first, at most 100. Not those they were declined from.

**`hangout_page`** adds:

- `guests`: the people going, in the order they were accepted, without the caller and without people whom the caller hid. Empty when the hangout is not to come and the caller is not in it.
- `place`: null for everybody but the starter and the people going, and null for them too once it was cancelled or is over (the starter keeps it for 30 days).

```json
{ "kind": "cafe", "cafe": { "id": "uuid", "brand_id": "uuid", "name": "Example Coffee", "area": "Example Town", "city": "Lahore", "address": "", "lat": 31.5, "lon": 74.3 } }
{ "kind": "elsewhere", "name": "House 1, Example Road", "lat": 31.5, "lon": 74.3 }
```

`brand_id` is null at a café without a brand.

- `chat_id`: for the starter and the people going. Everything else about the chat is in `chat.md`. 21.10 hides "Open chat" until `going` is 1. Null once the chat was deleted, 30 days after it closed.

**Never show `place` from a saved copy.** Leave it out of what the phone saves, or ask again first: somebody who was removed must not find it there.

**`hangout_requests`**:

```json
{ "id": "uuid", "title": "Board games", "status": "coming", "people": 4, "going": 2, "full": false,
  "waiting": [{ "id": "uuid", "name": "Example", "asked_at": "..." }],
  "guests": [{ "id": "uuid", "name": "Example", "accepted_at": "..." }] }
```

Each is a whole person as above, with one time more. `waiting` is in the order they asked. `full`: Accept is grey (21.12). Somebody who withdrew, whom the starter hid or who is not verified any more is not in it.

**7.15, a person's page from Requests:** `person_page(person)` for the page and `hangout_requests` for whether they still wait and whether it is full. The two buttons call `answer_hangout_request`.

### Starting, changing, cancelling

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
- After a lost connection send the same start again: `CF180` with the id says that the first one arrived.

### Asking and answering

| Function | Who | |
|---|---|---|
| `ask_hangout(p_hangout_id uuid)` | verified | One tap, no note. Answers with `hangout_page`. |
| `withdraw_hangout_request(p_hangout_id uuid)` | who asked | Answers with `hangout_page`. When they were accepted a moment before, it says `going`. |
| `leave_hangout(p_hangout_id uuid)` | going | The place and the chat are gone for them at once. They can ask again. Answers with `hangout_page`. |
| `answer_hangout_request(p_hangout_id uuid, p_person_id uuid, p_accept boolean)` | the starter | Answers with `hangout_requests`. `CF181 full`, `P0002` when they are not waiting any more. |
| `remove_from_hangout(p_hangout_id uuid, p_person_id uuid)` | the starter | Out of the hangout and the chat. They cannot ask again. Answers with `hangout_requests`. |

- Doing any of these twice changes nothing.
- Two people accepted at the same moment for one place: one is in, the other answer is `CF181`.
- Requests that wait at the start lapse by themselves. The button then says `over`.
- Leaving and removing work until 24 hours after the start, because of the chat. After the start nobody is told.

**Limits,** in 24 hours for each person: 5 hangouts started, 20 requests, 10 changes of time or place.

### Reporting and blocking

| Function | |
|---|---|
| `report_hangout(p_hangout_id uuid, p_reason text, p_note text default '')` | The hangout, and with it who started it. For whoever sees it, and for whoever was in it or asked, also after a block or a removal. |
| `report_from_hangout(p_hangout_id uuid, p_person_id uuid, p_reason text, p_note text default '')` | A person met in it. **Use this one and not `report_person` on every hangout screen:** it also works for somebody who left, was removed or blocked the caller, until 30 days after the start. For who was in it, about anybody in it; the starter also about who asked. |

Both answer as `report_person`. The reasons are the same; 21.19 shows all but the first. For a message and a photo: `report_chat_message`, `report_page_photo`.

`block_person` between the starter and somebody in a hangout to come takes that person out. Between two people who both go, whoever blocks leaves: say so before the block. Nobody is told that there was a block. `hide_person` takes nobody out: ask whether to leave (21.20).

### Notices

Kind `hangout`, channel `events`, no switch. Targets: `{"screen": "hangout", "hangoutId"}` and `{"screen": "hangoutRequests", "hangoutId"}`. The app knows the kind; until the two screens are in it, such a notice shows its words and opens nothing (`pushes.md`, "A new kind").

| When | Who | In the list | On a locked screen |
|---|---|---|---|
| Somebody asks | starter | "Example asks to join" | "Someone asks to join your hangout" |
| Accepted | that person | "You are going to Board games", the time, "The place is in the app." | "You are going to a hangout" |
| Declined, or removed | that person | "There is no place for you in this hangout" | the same, without the title |
| Somebody left | starter | "Example left your hangout" | "Someone left your hangout" |
| New time or place | who is going | "The time has changed", "The place has changed" or both, and the time | the same, without the title |
| Cancelled | who is going or waiting | "Board games is cancelled" | "A hangout is cancelled" |
| The team ended it | starter | the reason | "A message from the Commotion team" |

No notice says where a hangout is, and none names its neighbourhood. Nobody is told that a request lapsed.

### What it does not touch

No XP, no punches, and nothing on the Explore map. `person_page().hangouts` counts the hangouts that took place, that the person started or was going to when they began, and to which at least one person was accepted. For somebody who is not a verified woman it leaves out the women-only ones.

## Who may open whose page

`private.hangout_tie(viewer, person)`:

| Answer | While |
|---|---|
| `together` | They are friends. Both are in the same hangout, until 24 hours after its start. The person asked to join the viewer's, or the viewer asked to join the person's, until the answer. |
| `seen` | The viewer sees a hangout to come and the person started it or is going. Both are still in the chat of a hangout that is over or was cancelled, until the chat is deleted. |
| null | Otherwise. Declining, withdrawing, leaving, removing, cancelling and the start each end what they ended. |

## What happens to a hangout when somebody goes

| | Their own hangout to come | Hangouts of others |
|---|---|---|
| Suspended, banned, verification taken back, account deleted | Cancelled, everybody told, no reason given | Out, the starter hears that they left; a request is withdrawn |
| Corrected to not a woman | The same, for women-only hangouts | The same, for women-only hangouts |
| The same after the start | Goes on without them, and they are out of the chat | Out of the chat |

Nothing of this comes back when a suspension or a ban is lifted or an account is restored; who was out can ask again.

## Where it is, for people who are not accepted

- A café gives its own neighbourhood.
- For free text it is the neighbourhood of the nearest café on the map, when that is within 3 km; further away only the city; more than 60 km from every one is refused (`22023 point`). It is worked out once, when the hangout is saved, and only the name is given: never a distance, never an order by distance.
- Whether the place is a café or not is not told either: in a neighbourhood with one café it would say which.

## What is kept

| | |
|---|---|
| The place | Its own table, `private.hangout_places`. Deleted 30 days after the start or the cancelling, and at once when the starter deletes the account. |
| The chat | `chat.md`: closed 24 hours after the start, or at once when cancelled; deleted 30 days later. |
| The hangout and who was in it | Kept, for the number on the person page. The rows lose the name of who deleted the account, and the title is "A hangout" for everybody else as soon as the starter deletes the account, in the chat and in notices too. It goes for good when the account is erased. |

`private.my_hangouts_data(p_user uuid) returns jsonb`, for `my_data()` as `hangouts`: `{"started": [{"title", "starts_at", "people", "women_only", "area", "city", "place", "lat", "lon", "created_at", "cancelled_at"}], "asked": [{"day", "area", "city", "state", "asked_at", "accepted_at", "ended_at"}]}`. Of other people's hangouts it has no title and no place, and a removal is `declined`.

## For the team

`42501` for anybody else.

- `team_people_reports()` has these reports with the kind `hangout`. `snapshot`: `{"name", "title", "starts_at", "area", "city", "women_only", "people", "going"}`. **The place is not in it.**
- `team_end_hangout(p_hangout_id uuid, p_reason text, p_report_ids uuid[] default '{}')`: ends one that is to come or on. It closes the chat, answers its reports with `hangout_removed`, tells the starter the reason and everybody else only that it is cancelled. `55000 cancelled`, `55000 over`.
- A person: `team_suspend_person` and `team_ban_person`, as for any report. Both take them out of every hangout.
