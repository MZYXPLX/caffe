# Contract: tickets and the door

The server half of flow 17 of `docs/LAUNCH-FLOWS.md` (D148): a guest opens a ticket, a host scans it, the guest is in. Migrations `20270301100000` to `20270301150000`, tests 290 to 304; what a review found beside the door is in `20270303100000`, tests 316 and 317. The counter has no part in it.

**Attendance stands by itself.** `event_attendance` has one row for each event and person: `how` (`scan` or `hand`), `set_by` (the host, empty once that account is gone), `created_at` and `try_id`. No visit, no punches and no XP are behind it. It stays when a punch is undone, and gives no right to review.

## The ticket

| Function | Who | Answer |
|---|---|---|
| `open_ticket(p_event_id uuid)` | who has a place | `{"state": "ready", "code", "fresh_for": 120, "name", "event", "opens_at", "now"}`, or `{"state": "in", "at", "event", "now"}` once they were recorded |
| `ticket_state(p_event_id uuid)` | signed in | `{"in": false, "at": null}`, about the caller. One row is read: made to be asked every 3 seconds |

- `code` is `CT1.` and 32 signs, 0 to 9 and A to F. It says nothing: not who, not which event, not which café. The server keeps a hash of it (`private.event_tickets`), in no export and no archive.
- It works for 2 minutes and 20 seconds. `fresh_for` is when to ask for the next one: count it down with the phone's own running time, never from a clock.
- Each call gives a new code and the old ones go on until they run out, so two phones of one person can each show one. The first scan ends all of them. Twelve live codes for one person at most (`CF255`).
- `name` is the full name, `event` the full event of `events-access.md`, `opens_at` 30 minutes before the start. A ticket opens before that, but is not scanned before it.
- A paid place: once the host said "Received", or from 1 hour before the start with a proof that waits. The call settles that itself.

**Live.** When somebody is recorded, or a mark is taken back, their own channel (`chat.md`, "Live") gets the event `chat` with `{"what": "ticket", "event_id": "uuid"}`. It never says more. Then ask `ticket_state`.

## The door

For the organiser and the co-hosts of the event's community, verified. Anybody else reads `42501 not_host`, in the same words for an event that does not exist, and before a code or a key is looked at.

| Function | |
|---|---|
| `scan_ticket(p_event_id uuid, p_code text, p_try uuid, p_let_in boolean default false)` | From 30 minutes before the start to the end. |
| `event_door(p_event_id uuid)` | `{"event", "opens_at", "marks_until", "here", "guests", "people": [{"key", "name", "picture", "how", "at"}], "now"}`. Not recorded first, by name; then by time. |
| `event_door_count(p_event_id uuid)` | `{"here", "guests"}`. Light. |
| `mark_guest(p_event_id uuid, p_key uuid, p_came boolean)` | From 30 minutes before the start to 24 hours after the end. `{"how", "at", "here", "guests"}`; both null once a mark was taken back. Marking twice, or somebody who was scanned, changes nothing and gives what is there. |

What a scan answers. Everything but a refusal is an answer, never an error:

| Answer | When |
|---|---|
| `{"status": "in", "guest": {"name", "picture"}, "payment": {"id"}, "here", "guests"}` | They are recorded now. `payment` is null, or the one the host has not confirmed. |
| `{"status": "used", "at", "here", "guests"}` | They were recorded already, by a scan or by hand. |
| `{"status": "other_event"}` | A live ticket of another event. |
| `{"status": "gave_up", "can_let_in": true}` | They gave the place up. `can_let_in`: the event is free and has room. The same code with `p_let_in` true gives the place back and answers `in`. |
| `{"status": "out_of_date"}` | Everything else: run out, made up, another kind of code, somebody who may not come, a payment that was not received. |

- **`p_try`** is made by the phone for each reading. The same one again, by the same host, gets `in` again, also when the code has run out by then: that is how a lost answer is asked for. Another one gets `used`. With the ticket of another guest the id counts for nothing: that guest is recorded and answered as with an id of their own.
- **Two hosts at one moment:** the event is locked while a scan is written, so one gets `in` and the other `used`.
- **`here` and `guests`:** who was recorded, and everybody with a place, walk-ins too. Hosts are in neither. Somebody who deleted their account after coming stays in both.
- **`people` is empty** before 30 minutes before the start, after `marks_until` and when the event is cancelled. The numbers are there at any time.
- **`key`** is made for the place and for the host who asks. It is no user id, another host has another one, and it changes when one of the two blocks the other. Ask for the list again after `CF254`.
- **Blocked, either way:** `guest` is null, `name` and `picture` are null, `payment` is null. The same is said of somebody who deleted their account. Say "Guest with a ticket". When one only hid the other, the name is there and the picture is not. Whether somebody blocked has a place is not told either: `answer_join_request` answers `CF018` about them for everything but a request that waits.
- **The picture** can be loaded by the hosts from 30 minutes before the start until `marks_until`, and beside a payment also before that (`people.md`, "The picture").

After a scan or a mark the place cannot be given back: `rsvp_cancel` answers `CF253`.

## Payments of a blocked guest

Migration `20270301160000`, test 300. In the payments of an event a host reads the same about a blocked guest whether they are in or not.

- **The list** (`event_payments`) and every answer about a payment: `person` is `{"id": null, "name": "Guest with a ticket", "picture": null}`, `checked_in` is false. The state, the amount, the refund and the proof are there, so the host can do everything as for others. Hosts without a block read the name and `checked_in`, and the team too. A host who was removed, or who is not verified any more, keeps the payments and reads `checked_in` false and no `walk_ins`, as the door is closed to them.
- **"Not received"** is only written down from 30 minutes before the start, about everybody: `not_received` with the place still `going`. Earlier it takes the place, and nobody can be in yet. It is one rule for all, because one for blocked guests would tell the other hosts, who read the same payment, that there is a block.
- **The scan** gives no `payment` for them: its id would lead to the proof.
- **Notices** name nobody, and the count of guests does not move with an answer.
- **Who asks to join** has a name, because the hosts say yes or no to a person. `came_to` stands still from the block on.

What cannot be the same:

- **The proof.** Most pictures of a payment have the name of who paid, and the path starts with their account's id. The host has to look at it to find the money, so without it they could not answer at all. A host who reads the name there, and has only one guest without a name, can tell who that is and from the list at the door whether they came.
- **Leaving out.** A host who knows who has a place, from a request they said yes to or from before the block, finds one name missing in the list.
- **A place that is given up.** `ended` is `cancelled` then, which only somebody who is not in can do. It says that they are not coming, as for everybody.

## Refusals

| Code | `details` | Meaning |
|---|---|---|
| `42501` | `not_host` | Not a host of this event, or not any more. |
| `CF164` | `verify` | The caller is not verified: a guest, or a host. |
| `P0002` | `not_found` | `open_ticket`: no such event, or not available to this person. |
| `CF250` | `no_ticket` | No place at this event. A host has none. |
| `CF251` | `not_yet`, `over`, `cancelled` | The door. `open_ticket` has only the last two. |
| `CF252` | `marks_closed` | More than 24 hours after the end. |
| `CF253` | `scanned` | A scan is not taken back by hand, and a place is not given back after it. |
| `CF254` | `no_place` | Nobody with a place has this key: they gave it up, or it is an old one. |
| `CF255` | `too_often` | Too many live codes. Works again within 2 minutes. |

## Who reads attendance

| Where | What |
|---|---|
| Full events, in every list and on the page | `ticket`: a ticket can be opened. `in`: the caller was recorded. Never both. Locked ones have neither. |
| `event_page` | `there`, once it is over and for who had a place: `yes` or `missed`, else null. `attended`, how many guests came: for hosts at any time, for everybody else once it is over. `here` is gone. |
| `organiser_events` | `attended`, the guests who came, without hosts. |
| `person_page` | The white tick, the number of events and one visit for each café and day (`people.md`). |
| `my_data` | `attended`, `attended_at` and `recorded` (`scan` or `hand`), the person's own. |
| Payments of an event | `checked_in`, and `walk_ins`: who came without a proof. Of somebody blocked, "Payments of a blocked guest" above. |

While an event is on, nobody but its hosts can tell from any answer that somebody was recorded. That one more goes is seen when somebody is let in or walks in; who it is, is not: `shown` and `event_shown_going` name only people who had their place before the door opened, also once the event is over. The team reads how many came, and how many were marked by hand, on its page of events. `event_check_in` is gone.

## Reminders to the hosts

All verified hosts, once each, in their list and as a push. No name is in them.

| When | Key | Words | `target` |
|---|---|---|---|
| At the start | `scan_now:<event>` | "You can scan tickets now", and the title | `{"screen": "scanTickets", "communityId", "eventId"}` |
| At the end, when somebody with a place was not recorded | `not_scanned:<event>` | "2 guests weren't scanned", and the title with until when they can be marked | `{"screen": "markGuests", "communityId", "eventId"}` |

The kind is `organiser`. A push that waits is dropped when the event was cancelled, the person is no host any more, the event is over (the first) or nobody is missing any more (the second).

`private.door_minute()` sends them and deletes codes that ran out, every minute (cron `event-door`).
