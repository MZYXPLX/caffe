# Contract: posting and moving an event

Piece 5a (`docs/LAUNCH-FLOWS.md`, flow 15). Migrations `20270126100000_post_event.sql` and `20270126110000_move_event.sql`, tests 250 to 254. Who sees an event is in `events-access.md`, prices in `paid-events.md`.

**May hold an event:** every active café (`status = 'live'`). **Is asked:** a café with a punch card (`has_card`). It has 48 hours, or until the start if that is sooner. At a café without a card nobody is asked: the event is confirmed in the same transaction and has no row in `event_requests`.

**Hours** stop an event only when they are the café's own. "Not confirmed" (`hours_confirmed` false in `explore_cafes`: no time on any day) stops nothing. Hours that touch are one stretch, so at a café open day and night, or until midnight and again from midnight, an event can run past midnight.

## For the app

### `post_event`

```sql
post_event(p_id uuid, p_community_id uuid, p_cafe_id uuid, p_title text, p_starts_at timestamptz, p_ends_at timestamptz,
  p_capacity integer, p_description text default '', p_audience text default 'open', p_approval boolean default false,
  p_walk_ins boolean default false, p_repeat text default 'none', p_note text default '', p_price jsonb default null)
```

For a verified organiser or co-host of the community. Answers:

```json
{ "event_ids": ["uuid"], "live": true, "answer_by": null, "warnings": [] }
```

- `live` true: posted, people are told. False: the café is asked, and `answer_by` is until when.
- `event_ids`: one, or the whole run (4 weekly, 3 monthly), the soonest first. The first is `p_id`.
- `warnings`: `cafe`, `street`, both or nothing, when the title or the description names the café. Nothing is blocked.
- **`p_id`** is made by the phone, once for each form it opens. The same id again gives the first answer, whatever the rest says and whatever has happened since, also when both come at the same moment. Only events of this community are looked at: with an id of another one the form is checked like any other, and the answer is `P0002` at its end.
- **`p_note`** is for the café. Without a card nobody reads it, and it is not kept.
- **`p_price`**: `{"price": 1500, "refund_rule": "until_24h", "refund_text": "", "method": "jazzcash", "account_name": "...", "account_number": "...", "bank": null}`, the arguments of `set_event_price` with the same checks. It holds for the whole run. Null is a free event. A price that is refused means that nothing is posted.

`propose_event` stays for older builds and does the same. It has no id and no price: the same title, café and time of an event that waits or is on finds that one.

### `change_event`

As before, with `requested`: true when a café is asked and the old time and café stand until its answer (`answer_by`), false when it is so now.

| | To a café with a card, or to a new time at one | To a café without one, or to a new time at one |
|---|---|---|
| The event is on | A request. A later one takes the place of an open one. | At once. An open request is taken back. |
| Its first request waits | The event moves, and the request goes to that café. | It goes live. |

Time and café are locked in the last 3 hours before the start, everywhere. A request that ran out can no longer be changed (`CF011`): post it again.

A café that gets its card keeps the events posted there. Its owner sees them on the café's page and theirs, can set the perk (`owner_set_event_perk`, `owner_event_run`), and is asked about a later change.

### `organiser_events`

Each event has two new keys:

- **`asked`**: false is "Posted". True is "Accepted" when `state` is `confirmed`. It does not change when a café gets its card; it becomes true when a café accepts a change.
- **`cafe`**: `id`, `brand_id`, `name`, `short_name`, `area`, `city`, `building`, `paint` and `has_card`. Null for an organiser who is not verified, as `cafe_id`.

`answer_by`, `note`, `decline_reason` and `change` are about the newest request. All are null (`note` empty) where nobody was asked, and when the event has moved since without a request.

### Refusals

An error with the code, and the word in `details`.

| Code | `details` | Meaning |
|---|---|---|
| `22023` | `no_title`, `title`, `description`, `note` | Empty, or more than 60, 400 and 300 characters. |
| `22023` | `capacity`, `audience`, `repeat`, `id` | Not 4 to 60; not `open` or `women`; not `none`, `weekly` or `monthly`; no id. |
| `22023` | `not_partner` | No such café on the map. The word is an old one: a café without a card is fine. |
| `22023` | `ends_before_start`, `in_the_past`, `cafe_closed` | The time. `cafe_closed` only for hours that are the café's own. |
| `22023` | `price`, `refund_rule`, `refund_text`, `method`, `account_name`, `account_number`, `bank` | The price, as for `set_event_price`. |
| `CF190` | `not_approved` | A price, and the team has not allowed this host to set one. |
| `CF073` | `words` | A word on the list, in the title, the description, the note or the text about refunds. |
| `CF122` | `day` | Ten postings of this community in 24 hours, a run counted once. `hint` is the time from which it works again. |
| `CF164` | `verify` | The host is not verified. |
| `42501` | `signed_out`, `not_organiser` | Not a host of this community, or not any more, or the community is hidden. |
| `P0002` | `not_found` | The id belongs to something else. |
| `CF011`, `CF016` | `not_open`, `locked` | `change_event`: over, cancelled, declined or lapsed; the last 3 hours. |

## Who is told

| What | Who | Notice |
|---|---|---|
| Live at once, or the café said yes | Members and followers, once for a run. Live at once: the other hosts too | "Margin Notes has a new event" |
| Live at once, or moved to another café without a card | The team, once for a run and café. Kind `team`, key `team_event:<run>:<café>`, target `{"screen": "event", "eventId": "..."}`: the admin finds the event by that id | "An event at a café without a punch card". A locked screen does not say which. |
| Moved at once | Everybody going, waiting or asking, and the other hosts | "October read has moved" |
| Posted with a price | The hosts | "October read has a price", and who set where people pay |
| The café answered, or did not in time | The hosts. Kind `organiser`, opens their events | "Juniper accepted October read", in the push too. A host who is not verified reads "The café accepted", in the list only |
| Somebody walks in | The hosts, opens the event among theirs (`organiserEvent`) | "Ayesha is walking in"; the push says "Someone" |
| Three hours before | Everybody going who is verified | "Margin Notes at Fernhouse, 7 pm", "You have a place at October read.", in the push too. At every café: the counter has no part in it. |

The café's requests are as before. Who posts or moves an event is not told of it. Where a café is asked, the other hosts hear its answer and not "has a new event" as well.

A time or café that changed at once counts as a change for `post_announcement`: the message about it is not the announcement of the day.

## For the server

- `events.asked` and `events.moved_at` (when a confirmed event last moved without a request). `events` is for the team only, so no client reads them.
- `private.write_posting` is the one place that makes events, `private.check_event_time` the one that checks when and where: it holds the café's row, so whether it has a card does not change until the end. `private.checked_terms` checks a price for `set_event_price` too.
- An event is written as `requested` and confirmed at the end of the same transaction, after its price, so that `private.tell_events` tells people as after a café's yes. Nobody else ever reads it in between.
