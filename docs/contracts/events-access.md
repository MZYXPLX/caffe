# Contract: who sees an event, and who may come

The server half of the owner's direction of 23 Dec 2026, section 5 (D125, D126). Migrations `20261230100000` to `20261230150000`, tests 104 to 109. It stands on `docs/contracts/verification.md` and `docs/contracts/pushes.md`. Paid events (D127) are the next job: "Room for paid events" says where they fit.

**The one rule.** The server never sends where an event is to somebody who is not verified, in any answer, count, text or notification.

## Three answers

`private.event_access(p_user uuid, p_event public.events) returns text` is the only way to ask who may see an event. Every function below asks it.

| Answer | Who | Gets |
|---|---|---|
| `full` | A verified person. For a women-only event a verified woman, or a verified organiser. The host café's own staff, whose café it is. | Everything. |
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
  "cafe": { "id": "uuid", "brand_id": "uuid", "name": "Grove Coffee", "short_name": "Grove", "area": "Gulberg III", "city": "Lahore", "building": "kiosk", "paint": "olive" },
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

- `status` is `confirmed`, `cancelled` or `done`. `day` is the date in Lahore.
- `audience` is `open` or `women`. `approval` true: the organisers answer each request. The old kind `adults` is gone, because the whole app is 18 and over; its events became open ones with approval.
- `walk_in_open`: walk-ins are on, and it is between 30 minutes before the start and the end. Whether there is room is `places_left`.
- `mine.status`: `none`, `going`, `waitlist` with `position`, `pending`, `declined`, `closed` (a request nobody answered before the start). `walk_in` is true for a place taken with "Walk in".
- **`area`** is the neighbourhood. For somebody who may not see the café it is the city instead ("Lahore") when the neighbourhood has fewer than two active partner cafés, because there it would say which café it is. Active is `live` with a punch card (`has_card`), as events are only at those: a café without a card, a draft or a café on hold does not count, and neither does one in another city. It is counted each time it is asked, so the same event can say the city today and the neighbourhood tomorrow. Show it as it comes. `private.area_tells(cafe)` decides, for every function, notice and push; a server job that names the neighbourhood of an event asks `private.shown_area(event, access)`.
- A locked title that names the café or its street is the community's name instead, and so is one that names a neighbourhood with fewer than two active cafés. `private.shown_title(event, access)` gives it.

### Functions

| Function | Who | |
|---|---|---|
| `community_events(p_community_id uuid default null)` | anyone, signed out too | Confirmed events that are not over, the soonest first: of one community, or of all. |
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

Going, waiting, asking and walking in at a women-only event answer `P0002` to anybody who is not a verified woman, a verified man and the event's own organiser too. Only an organiser or co-host of it who is not verified gets `CF164`, as at every event. `CF011`, `CF012`, `CF014`, `CF016` to `CF018` are as before.

What only an owner or an organiser may ask answers `42501` for no event and for an event that is not theirs, in the same words: `owner_event_perk`, `owner_set_event_perk`, `owner_answer_event` and `event_join_requests`. `event_page`, `event_button`, `owner_event_request` and `owner_event_run` answer null for both.

### The organiser's tools

- `post_event` is in `posting-events.md`. `propose_event(..., p_audience, p_repeat, p_note, p_approval boolean default null, p_walk_ins boolean default false)` is for older builds. `p_audience` is `open` or `women`. `p_approval` null means what an app before this one means: approval for a women-only event, none for an open one. `adults` from such an app becomes open with approval. The organiser has to be verified.
- `change_event(..., p_walk_ins boolean default null)` turns walk-ins on or off, until the end of the event. Moving an event needs a verified organiser. Cancelling never does.
- `organiser_events` has `approval` and `walk_ins`. For an organiser who is not verified `cafe_id` is null, in `change` too, and `area` is the neighbourhood or the city, as above. The title gives way to the community's name and the description is empty when they give the café away; `note`, `cancel_reason` and `decline_reason` are not given. So `change_event` with a description, a time or a café needs verification.
- `event_join_requests` lists only people who may come. A request of somebody who is not verified yet appears once they are.
- **Warnings.** `post_event`, `propose_event`, `change_event` and `post_announcement` answer with `warnings`: a list with `cafe`, `street`, both or nothing, when the title, the description or the announcement names the host café or its street. Nothing is blocked. To warn before it is sent: `event_text_warnings(p_community_id uuid, p_text text, p_cafe_id uuid default null, p_event_id uuid default null) returns jsonb`, the same list. With neither id it looks at every event of the community to come. Verified organisers only (`CF164`), because the answer says where an event is.

### Announcements

`community_announcements` leaves out those about a women-only event for whom it is not available. For somebody who is not verified, an announcement that gives away the café of any of the community's events (its name, its street, or its neighbourhood where that has fewer than two active cafés) has `"text": null, "verify": true`.

### The community board

`community_board` answers each person with the events they may know of. A verified woman's board counts every attendance. Everybody else's is counted, and ranked, without women-only events. `cafes` is empty for a person who is not verified. A closed season keeps both.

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
| Notices: a new event, moved, a place, starting soon, an announcement, a café's answer | the café's name in most | the neighbourhood or the city for who is not verified, nothing for whom it is not available |
| Notices that were there already | with the café's name | deleted, for who is not verified |
| Pushes | without a place already (`docs/contracts/pushes.md`) | the same |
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

- A notice keeps the words it was written with. If a second café leaves the neighbourhood later, a notice from before still names it; everything that is asked for afterwards says the city.
- The neighbourhood on a community's own page (`communities.area`) is what the team typed for the community, is read by everyone, and does not follow this rule.
- The warnings are for the café's name and its street. A text that only names the neighbourhood is hidden where it has to be, without a warning.
- What an organiser writes on the community's own page (`about`, `often`) is read by everyone and is not checked for a café's name.
- A barista who sees that walk-ins are on and there is room can wonder why somebody is not on the list. The server gives no reason, so the screen cannot either.
- The café's number of check-ins in the last hour goes up on the map while an event is on, as with any busy evening.
