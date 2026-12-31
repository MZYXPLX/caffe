# Contract: who sees an event, and who may come

The server half of the owner's direction of 23 Dec 2026, section 5 (D125, D126). Migrations `20261230100000` to `20261230150000`, tests 104 to 109. It stands on `docs/contracts/verification.md` and `docs/contracts/pushes.md`. Paid events (D127) are the next job: "Room for paid events" says where they fit.

**The one rule.** The server never sends where an event is to somebody who is not verified, in any answer, count, text or notification.

Changed by piece 5a (migrations `20270126130000` to `20270126172000`, tests 255 to 260): an event can be at any active café, nothing about a locked event moves with the clock, hosts take no place, and the team can cancel an event.

## Three answers

`private.event_access(p_user uuid, p_event public.events) returns text` is the only way to ask who may see an event. Every function below asks it.

| Answer | Who | Gets |
|---|---|---|
| `full` | A verified person. For a women-only event a verified woman, or a verified organiser. The own staff of a host café with a card (`has_card`), whose café it is. A café without a card has no staff: who is still on the list of one that lost its card is a guest like any other. | Everything. |
| `locked` | Everybody else, signed out too, when the event is open to all. An organiser who is not verified, for their own events. | Title, community, day, neighbourhood or city (see `area`), and `"verify": true`. |
| `none` | Women-only and not a verified woman, an organiser or the host café's staff. A hidden community. An event that was taken back before it was confirmed. | The same as for an event that does not exist. |

`private.may_attend(p_user uuid, p_event public.events) returns boolean`: verified, and for a women-only event a verified woman. Organisers and staff get no exception: seeing is not coming. A place, a spot on the waitlist, a request, a walk-in and attendance all ask it.

Show `locked` as "Verify to see where", and null as "This event isn't available to you". Never say more than that: the server does not tell the app why.

## For the app

### An event

`community_events`, `event_page` and `my_events` give events in one shape. Look at `verify` first.

```json
{
  "id": "uuid", "title": "December read", "verify": false, "status": "confirmed",
  "community": { "id": "uuid", "name": "Margin Notes", "kind": "Book circle", "mark": null },
  "day": "2026-12-31", "area": "Gulberg III",
  "starts_at": "2026-12-31T14:00:00+00:00", "ends_at": "2026-12-31T16:00:00+00:00",
  "cafe": { "id": "uuid", "brand_id": "uuid", "name": "Grove Coffee", "short_name": "Grove", "area": "Gulberg III", "city": "Lahore", "building": "kiosk", "paint": "olive", "has_card": true },
  "going": 9, "capacity": 20, "places_left": 11,
  "audience": "open", "approval": false, "perk": "none",
  "walk_ins": true, "walk_in_open": false,
  "mine": { "status": "going", "walk_in": false }
}
```

Locked, and this is all of it:

```json
{
  "id": "uuid", "title": "December read", "verify": true, "status": "confirmed",
  "community": { "id": "uuid", "name": "Margin Notes", "kind": "Book circle", "mark": null },
  "day": "2026-12-31", "area": "Gulberg III",
  "mine": { "status": "none" }
}
```

- `status` is `confirmed`, `cancelled` or `done`. `day` is the date in Lahore. `cafe.has_card`: a café with a punch card. Without one `cafe.brand_id` is null as a rule, and there is no counter.
- `audience` is `open` or `women`. `approval` true: the organisers answer each request. The old kind `adults` is gone, because the whole app is 18 and over; its events became open ones with approval.
- `walk_in_open`: walk-ins are on, and it is between 30 minutes before the start and the end. Whether there is room is `places_left`.
- `mine.status`: `none`, `going`, `waitlist` with `position`, `pending`, `declined`, `closed` (a request nobody answered before the start). `walk_in` is true for a place taken with "Walk in".
- **`area`** is the neighbourhood. For somebody who may not see the café it is told only where it can mean three active cafés or more, by the rule of hangouts (`hangouts.md`): with fewer it is the group ("Gulberg"), when its neighbourhoods with fewer than three have three together, else the city ("Lahore"). Active is `live`, with or without a punch card, as events can be at all of those; a draft, a café on hold and one in another city do not count. It is counted each time it is asked, so the same event can say the city today and the neighbourhood tomorrow. Show it as it comes. `private.hangout_shown_area(area, city)` decides, for events and hangouts; a server job that names the neighbourhood of an event asks `private.shown_area(event, access)`.
- **What a title gives away.** A locked title that names the café or its street, or says more of the neighbourhood than `area` does, is "An event by Margin Notes" instead: always the community's name, which stands beside it anyway. It is looked at against the café of the event, every café of its run (a run has one title) and a café that is asked to take it over. `private.shown_title(event, access)` gives it, for every list, notice and link; in the middle of a sentence `private.tell` makes it "an event by". The name is found with other capitals, spaces, accents, "&" for "and", with or without a last "s" and the words Café, Coffee, House, Co. The first word of a name that is not an ordinary one is enough: "Sorrel" for "Sorrel & Rye", "Mill" for "The Old Mill". Ordinary words ("garden", "tea", "winter", "book") never count alone, so "Winter read" stays at Winter Garden. The list is in `private.telling_word`, and the same in the app's `eventDay.ts`: a test compares them.

### Nothing that moves with the clock

Somebody who is not verified reads the title, the community, the day and the area, and nothing that says at what time it is. So for them:

- An event is on until the end of its day in Lahore, also when it is over: it stays in the lists, with `"status": "confirmed"` and the button Verify. The next day it is `done` and gone. One that runs past midnight is over with its first day.
- Lists are sorted by day; within a day the full ones by their start, then the locked ones by the community's name. Sort locked ones no other way in the app.
- `mine` has no `position` and is never `closed`. `my_rsvps` has no position either, and `rsvp_cancel` answers only `{"status": "cancelled"}`, with `refund` where there is one.
- Going, asking and walking in answer `CF164` before anything that the time decides. Giving a place back works until the end of the day.
- An announcement about an event that says a time ("doors at 7", "7-9", "7ish", "7 baje", "1900 hrs") waits for the verification, as one that says where. `private.says_time` decides, and `saysTime` in the app's `eventDay.ts` has the same ways to say it. "Chapters 7 to 9" is no time.
- `community_board` counts up to yesterday, because a scan says that an event is on. The export has `day`, and `starts_at` null.
- A title that has a time in it stays as it was written, and an organiser who is not verified reads the times of their own events in `organiser_events`.

`private.shown_state`, `private.shown_place` and `private.event_over`, each with what `event_access` said, are what a new function asks in place of `event_state`, `my_place` and `ends_at <= now()`.

### Hosts

The organiser and the co-hosts of a community take no place at its events.

- `rsvp_going` and `walk_in` answer `CF225 host`. A host who is not verified gets `CF164` first, and a man who runs an event for women `P0002`, as before.
- `button` is null in `event_page` and `event_button`, also when the event is cancelled; `organiser` is true. The page has "Manage this event" there. A host who is not verified has `verify`, as everybody.
- They are not in `going`, `places_left`, `event_shown_going` or `attended`. Somebody who became a host after an event was a guest at it.
- Who becomes a host gives up every place, spot and request at the community's events that have not started: the waitlist moves, and a payment ends as when the hosts cancel: with a proof it is owed back whatever the refund rule says, without one the hold is released. The hosts read what is owed and the person is told (`paid-events.md`). A trigger on `community_roles` does it, also for an account that is put back. The migration did it once for who was a host then.
- At the counter nothing has changed yet: a host who is scanned at their own event is recorded as before, and is in no number above.

### Functions

| Function | Who | |
|---|---|---|
| `community_events(p_community_id uuid default null)` | anyone, signed out too | Confirmed events that are not over, by day (see "Nothing that moves with the clock"): of one community, or of all. |
| `event_page(p_event_id uuid)` | anyone, signed out too | One event, or null: not available to you. It is the whole screen in one request. Full ones also have `description`, `button`, `cancelled`, `organisers` (`name`, `role`), `organiser` (the person is one), `shown` (as `event_shown_going`), `show_name` (`show`, `asked`: the person's own answer) and in `cafe` `address`, `lat`, `lon`, `punches`; since 24 Dec 2026 also `here`, `attended`, `staff` and `next` (`communities.md`, "The page"). Locked ones have only `button` as well: `{"kind": "verify"}`. |
| `my_events()` | signed in | The events the person has a place at, waits for or asked to join, not over yet. Someone who is not verified gets theirs locked. |
| `event_button(p_event_id uuid)` | signed in | As before, with `approval`, `walk_ins`, `walk_in_open` and `verify`. Null: not available. Locked: only `verify`, `status`, `mine` and `button`. |
| `event_shown_going(p_event_id uuid)` | signed in | The names, for a verified person who gets the event in full. Nobody otherwise. |
| `my_rsvps()` | signed in | As before. Events that are not available to the person are left out. |
| `rsvp_going(p_event_id uuid)` | verified | As before. |
| `rsvp_cancel(p_event_id uuid)` | signed in | As before. A walk-in place can also be given back while the event is on, until the scan. |
| `walk_in(p_event_id uuid)` | verified | Takes a walk-in place and answers as `rsvp_going`, with `"walk_in": true`. |
| `event_check_in(p_visit_id uuid)` | signed in | What the scan at an event gave, for the person's own visit: `{"event": {...}, "xp", "organiser", "walk_in", "bonus_punches"}`, or null for a visit without attendance. |
| `explore_map` (the app's map), `explore_cafes`, `cafe_page`, `search_cafes` | anyone | `events` is an empty list unless the person is verified. Its items now also have `title`, `places_left`, `audience`, `approval`, `walk_ins`, `walk_in_open` and `mine`. |

`button` is null or has a `kind`. New beside `going`, `youAreGoing`, `joinWaitlist`, `onWaitlist`, `request`, `requestSent` and `cancelled`:

| `kind` | When | Tap |
|---|---|---|
| `verify` | Locked. | The screen "Verify it's you". |
| `walkIn`, with `places_left` | Walk-ins are on, it is open for them, there is room, and the person has no place. Also over an unanswered request or a spot on the waitlist. | `walk_in` |
| `walkedIn` | They took a walk-in place and are not scanned yet. | `rsvp_cancel` |

**Walk-ins** need no approval, also at an event with approval: the organiser who wants to answer each person leaves them off. Somebody the organisers declined cannot walk in. The last place goes to one person: the event is locked while a place is taken. Whoever waits on the waitlist goes first until the start. The organisers get a notice of the kind `walk_in`, target `{"screen": "event", "eventId": "...", "picture": "<path in verification-pictures, or null>"}`. When the two blocked or hid each other it says "Someone" and has no picture.

### Refusals

A refusal is an error. Decide by the code and by `details`.

| Code | `details` | Meaning |
|---|---|---|
| `CF164` | `verify` | Not verified. Going, asking, the waitlist, walking in, proposing, moving an event. Open "Verify it's you". |
| `P0002` | `not_found` | No such event, or not available to this person. The two are the same on purpose, in `message` too. The app shows "This event isn't available to you" for this code, never the server's words. |
| `CF170` | `no_walk_ins` | Walk-ins are off for this event. |
| `CF171` | `not_on` | Walk-ins open 30 minutes before the start and close at the end. |
| `CF013` | `full` | No place left. |
| `CF015` | `declined` | The organisers could not give this person a place. |
| `CF225` | `host` | They run this event, so they take no place at it. |

Going, waiting, asking and walking in at a women-only event answer `P0002` to anybody who is not a verified woman, a verified man and a man who runs it too. Only an organiser or co-host of it who is not verified gets `CF164`, as at every event. `CF011`, `CF012`, `CF014`, `CF016` to `CF018` are as before.

What only an owner or an organiser may ask answers `42501` for no event and for an event that is not theirs, in the same words: `owner_event_perk`, `owner_set_event_perk`, `owner_answer_event` and `event_join_requests`. `event_page`, `event_button`, `owner_event_request` and `owner_event_run` answer null for both.

### The organiser's tools

- `post_event` is in `posting-events.md`. `propose_event(..., p_audience, p_repeat, p_note, p_approval boolean default null, p_walk_ins boolean default false)` is for older builds. `p_audience` is `open` or `women`. `p_approval` null means what an app before this one means: approval for a women-only event, none for an open one. `adults` from such an app becomes open with approval. The organiser has to be verified.
- `change_event(..., p_walk_ins boolean default null)` turns walk-ins on or off, until the end of the event. Moving an event needs a verified organiser. Cancelling never does.
- `organiser_events` has `approval` and `walk_ins`. For an organiser who is not verified `cafe_id` is null, in `change` too, and `area` is the neighbourhood or the city, as above. The title gives way to the community's name and the description is empty when they give away the café, another one of the run or one that is asked to take it over; `note`, `cancel_reason` and `decline_reason` are not given. So `change_event` with a description, a time or a café needs verification.
- `event_join_requests` lists only people who may come. A request of somebody who is not verified yet appears once they are.
- **Warnings.** `post_event`, `propose_event`, `change_event` and `post_announcement` answer with `warnings`: a list with `cafe`, `street`, both or nothing, when the title, the description or the announcement names the host café or its street. Nothing is blocked. To warn before it is sent: `event_text_warnings(p_community_id uuid, p_text text, p_cafe_id uuid default null, p_event_id uuid default null) returns jsonb`, the same list. With neither id it looks at every event of the community to come. Verified organisers only (`CF164`), because the answer says where an event is.

### Announcements

`community_announcements` leaves out those about a women-only event for whom it is not available. For somebody who is not verified, an announcement that gives away the café of any of the community's events, or one that is asked to take an event over (its name, its street, or more of its neighbourhood than `area` says), or that is about an event and says a time, has `"text": null, "verify": true`. Say "It says where or when an event is" there. Who wrote it reads it as it is.

### The community board

`community_board` answers each person with the events they may know of. A verified woman's board counts every attendance. Everybody else's is counted, and ranked, without women-only events. For a person who is not verified `cafes` is empty and today is not counted yet. A closed season keeps both.

`going_count(events)`, `places_left(events)` and `perk(events)` are the server's alone: the app reads these numbers in `event_page` and the lists.

## At the counter

`staff_scan`: each item of `events` also has `can_check_in` and `reason`. For a customer whom this scan would not check in, `can_check_in` is false, `reason` is `not_on_list`, `going` and `has_room` are false and `perk` is `none`. **There is one reason for everybody:** no place, full, walk-ins off, declined, not verified, not a woman. Use the same words each time, for example "Not on the list for this event". Never guess at a cause on the screen. **A women-only event** has `title` and `community_name` null for such a customer: the screen says "Not on the list" and does not name it. `event` in the answer of `staff_record_visit` is the same.

`staff_record_visit` with an event:

- Checked in: as before.
- Not checked in: the drinks are recorded and punched as usual. `event` has `"attendance": false, "bonus_punches": 0, "xp": 0, "no_xp_reason": "not_on_list"`.
- Not checked in and 0 drinks: `{"status": "not_on_list"}`, nothing is written.
- `event_full` is no longer answered. `event_not_here`, `event_not_confirmed`, `event_outside_window` and `already_attended` are as before.

Checked in means: `may_attend`, and a place held or walk-ins on with room. The arguments and the other answers of `private.record_visit_core` have not changed.

## For the team

A reviewer in whose scope the person is, or an admin.

| Function | |
|---|---|
| `verification_people(p_search text default '')` | `[{"person_id", "name", "approved_at", "approved_by", "woman", "says_woman", "picture", "changes": [...]}]`: verified people whose name has these letters, 50 at most, the newest first. |
| `take_back_verification(p_person_id uuid, p_note text)` | The person is not verified any more. Their picture goes. They can send a new request. |
| `correct_verified_woman(p_person_id uuid, p_woman boolean, p_note text)` | Changes what the reviewer confirmed. |

`p_note`, 1 to 300 characters, says why. It is kept with who and when in `private.verification_changes`, reviewers read it (also in `verification_request`, as `changes`), and the person never does. `P0002 not_found`: no verified person, or outside the reviewer's scope. `22023 note`. `55000 no_change`: that is the answer already.

**Their places.** Taken back: every place, spot and request at events that are not over is given up, and the waitlist moves. Corrected to not a woman: the same for women-only events. Attendance that a barista recorded stays, with its XP. The person is told that something was changed, never what the note says. Notices that say where an event is are deleted from their list.

### Events, for the team

Admins only (`42501` otherwise).

| Function | |
|---|---|
| `team_events(p_query text default '', p_without_card boolean default false, p_offset integer default 0)` | `{"total": 12, "events": [...]}`, 50 at a time: what is on or to come, the soonest first, then what was, the last first. `p_query` looks in the title, the community and the café. `p_without_card`: only at cafés without a card. A request that the hosts took back is not in it. |
| `team_event(p_event_id uuid)` | One, with more. `P0002 not_found`. |
| `team_cancel_event(p_event_id uuid, p_reason text, p_whole_run boolean default false)` | `{"cancelled": ["uuid", ...]}`. With `p_whole_run` all of the run that are not over, also ones before this one. |

An item: `id`, `title`, `state` (`requested`, `confirmed`, `done`, `cancelled`, `declined`, `lapsed`), `community` (`id`, `name`), `cafe` (`id`, `name`, `area`, `city`, `has_card`), `starts_at`, `ends_at`, `going`, `capacity`, `price` in rupees or null, `run_left` (null for an event on its own, else how many of the run can still be cancelled), `hosts` (`id`, `name`, `role`) and `by_team`. `team_event` adds `description`, `audience`, `approval`, `walk_ins`, `address`, `waitlist`, `asking`, `paying`, `run` (`id`, `starts_at`, `state`, `going`) and `cancelled` (`at`, `by_team`, `by_id`, `by`, `reason`) or null.

**Cancelling.** The reason has 1 to 300 characters (`22023 reason`). Guests get the notice they get when a host cancels, with "Commotion cancelled this event." in the list, in the push and as `cancel_reason`; so do guests of a community that the team hides. Places that somebody is paying for end at once, and who paid is owed the money as when a host cancels (`paid-events.md`). The hosts are told once, with the reason. On the page `cancelled.by` is "Commotion", and `cancelled.reason` is for the hosts only: it can name the café, or who complained. `55000 no_change`: it is cancelled already, by whoever. `CF011 not_open`: it is over. Who did it and why is in `private.team_cancellations`; `team_hide_community` writes there too.

## Every way an event's café could reach a client

| Way | Before | Now |
|---|---|---|
| `explore_cafes`, `cafe_page`, `search_cafes` | events to everyone signed in | verified only |
| Reading `events` | confirmed, cancelled and done, to everyone signed in, with the café's id | the team only |
| Joins through `event_rsvps`, `event_attendance`, `communities` | the event inside the row | the team only; `my_events` and `event_check_in` answer instead |
| `event_button`, `event_shown_going`, `my_rsvps` | any event, by its id | by `event_access` |
| `rsvp_going`, `rsvp_cancel` and the organiser's functions | their refusals said whether an event exists | `P0002` for what is not available |
| `organiser_events` | the café's id, and what other organisers wrote | null for an organiser who is not verified, and no text that names it |
| `community_announcements` | every text | see "Announcements" |
| `community_board` | the names of the cafés | verified only |
| Notices: a new event, moved, a place, an announcement, a café's answer | the café's name in most | the neighbourhood or the city for who is not verified, nothing for whom it is not available |
| The notice that an event starts soon | the café's name | verified only: it says the time |
| Notices that were there already | with the café's name | deleted, for who is not verified |
| Pushes | without a place already (`docs/contracts/pushes.md`) | the same, and without a title that gives it away. Two say the café, to who may know it: starting soon, and a café's answer to the hosts |
| `my_data()` | the title and time of the person's own answers, never the café; the text of their notices | the same, and the notices are clean at the source. The titles are `private.shown_title`, as everywhere else. Of an event that is not available to them any more it has `answered_at` and nothing else |
| `visits`, `punch_ledger`, `xp_ledger`, one's own rows | the café one was scanned at | the same: the person was there |
| `counter_event_request(s)`, `owner_event_request(s)`, `owner_event_perk`, `staff_scan` | the café's own events, to its owner or counter phone | the same, plus `owner_event_run(p_event_id uuid) returns uuid[]` in place of reading `events` |
| `season_board`, `person_page`, `my_past_seasons`, `my_challenges` | numbers of one's own, no event | the same |
| Invite links | not on the server yet | a link to an event is `event_page`; one to a community is `community_by_invite` (`communities.md`), which says no more than its name and kind |

## People who hold a place and are not verified

Only on the test database, from before this rule. They keep their place and are not told where it is: the event is `locked` for them, or `none` when it is women-only. They are not checked in at the scan, and nobody moves up in their stead until they cancel. A spot on the waitlist or a request of theirs waits, and others pass it. Everything works again the moment they are verified.

## Room for paid events

- A place is still a row in `event_rsvps`, and `places_left` counts every `going`. A place that is held while somebody pays needs a status of its own, counted there and nowhere else.
- `rsvp_going` and `walk_in` decide who gets a place in one spot each, after the event is locked and `may_attend` was asked.
- Prices and payment details go into the full shape of `private.event_item` only. The locked one is built apart and gets nothing new by accident.
- `private.give_up_places` is what runs when somebody loses the right to come: refunds have to look there.

## Known limits

- A notice keeps the words it was written with. If a café leaves the neighbourhood later and fewer than three stay, a notice from before still names it; everything that is asked for afterwards says the city.
- The neighbourhood on a community's own page (`communities.area`) is what the team typed for the community, is read by everyone, and does not follow this rule.
- Somebody who reads "Lahore" one day and "Gulberg III" the next can work out that a café opened there, and that the event is in it or near it.
- A café whose whole name is ordinary words ("Tea House") is found only when the whole name is written, and a title can hint at one in words of its own.
- The warnings are for the café's name and its street. A text that only names the neighbourhood is hidden where it has to be, without a warning.
- What an organiser writes on the community's own page (`about`, `often`) is read by everyone and is not checked for a café's name.
- A barista who sees that walk-ins are on and there is room can wonder why somebody is not on the list. The server gives no reason, so the screen cannot either.
- The café's number of check-ins in the last hour goes up on the map while an event is on, as with any busy evening.
