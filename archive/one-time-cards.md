# Contract: one-time cards

The server half of one-time cards, for bills paid at the table (the owner's direction of 23 Dec 2026, section 8). Migrations `20270103100000` to `20270103130000`, tests 130 to 132. The counter screens build on "For the counter phone", the customer's on "For the app", the admin pages on "For the team".

A one-time card is a printed card with a QR code. It belongs to one café.

1. The Commotion team makes a batch and prints it.
2. A barista on a shift scans a card on the counter phone, sets the drinks and switches it on. It goes to the table with the bill.
3. The customer scans it with their phone. The visit is recorded: punches, XP, challenges, as for a scan at the counter.

**One card, one day, one use.** Switching a card on the first time fixes its day. Until it is used it can be switched off and on again on that day, for a wrong number of drinks. Once it is used, or its day is over, it is thrown away: it can never be switched on again, so a photo of an old card is worth nothing.

**The day** is the café's day. It ends at midnight or when the café closes, whichever is later, by the hours in `cafes.hours`, and never less than an hour after the card was switched on: a bill is often paid just before closing.

## The code

The QR code holds `https://thecommotion.app/c/<code>`, where `<code>` is 32 characters, `0` to `9` and `a` to `f`. The database keeps only a digest, so a code cannot be read again after the batch is made.

Every function that takes `p_code` takes the whole link or the code alone, in capitals or not. Send what the camera read.

Without the app the link opens the install page, so the web needs a page at `/c/<code>`, and the app has to open the same link once it is installed. The code has to survive the install, or the customer scans the card again: that works too, the same day.

## Refusals

What a barista or a customer can meet comes back as a `status`, never as an error. Errors:

| Code | `details` | Meaning |
|---|---|---|
| `42501` | | Not signed in, or not on the Commotion team |
| `CF003` | | The barista's shift has ended. Lock the counter, as everywhere in staff mode. |
| `22023` | `drinks`, `count` | A value the screen should not have sent |
| `P0002` | `not_found` | No such café or batch (the team's functions only) |
| `55000` | `already_withdrawn` | Somebody withdrew the batch in the meantime |

## For the counter phone

Called as `anon` with the shift token, like every `staff_` function. A barista sees cards of their own café only.

### The card

```json
{
  "id": "uuid",
  "number": 12,
  "state": "on",
  "drinks": 3,
  "switched_on_at": "2027-01-03T14:20:00+00:00",
  "switched_on_by": "Example Barista",
  "works_until": "2027-01-03T19:00:00+00:00",
  "used_at": null,
  "customer": null,
  "visit_id": null,
  "undone": false
}
```

| `state` | Meaning | Can be switched on | Can be switched off |
|---|---|---|---|
| `new` | Never switched on. `drinks` and the times are null. | yes | no |
| `on` | A customer can scan it now | yes, to change the drinks | yes |
| `off` | Switched off again, or the barista who switched it on is no longer on the staff | yes, until `works_until` | no |
| `used` | A customer used it. `used_at`, `customer`, `visit_id` are set. | no | no |
| `over` | Its day ended and nobody used it | no | no |
| `withdrawn` | The team withdrew the batch | no | no |

- `number` is printed on the card. It is unique at the café.
- `customer` is the name as `staff_scan` gives it. null when the account is gone.
- `undone`: a barista took the visit back. The card stays used.

### `staff_card(p_shift_token text, p_code text)`

After scanning a card, before asking for the drinks. Changes nothing.

| `status` | What else is in it |
|---|---|
| `ok` | `card`, and `max_drinks`: the most the stepper may go to |
| `not_a_card` | nothing. Not a one-time card. A customer's pass gives this too. |
| `other_cafe` | nothing. The card belongs to another café, also one of the same brand. |

### `staff_switch_on_card(p_shift_token text, p_code text, p_drinks integer)`

| `status` | What else is in it |
|---|---|
| `on` | `card`. The barista on shift is the one it records. |
| `too_many_drinks` | `max_drinks`, as in `staff_record_visit` |
| `used`, `over`, `withdrawn` | `card` |
| `not_a_card`, `other_cafe` | nothing |

On a card that is on already, the new drinks and the barista replace the old. So the same call sent twice is safe. `p_drinks` is 1 or more (`22023`, `drinks`).

### `staff_switch_off_card(p_shift_token text, p_card_id uuid)`

Any barista on a shift at the café can switch off any of its cards. `p_card_id` is `card.id`.

| `status` | What else is in it |
|---|---|
| `off` | `card`. Also when it was off already. |
| `not_on` | `card`. It was never switched on. |
| `used`, `over`, `withdrawn` | `card`. `used`: a customer was faster. |
| `not_found` | nothing. No such card at this café. |

### `staff_cards(p_shift_token text)`

`{"on": [card], "used": [card]}`: the cards that are on now, and those used in the last 12 hours, the newest first, at most 100 of each.

**Undo.** The counter phone does not see the moment a customer scans, so this list is where a barista finds the visit. Send `visit_id` to `staff_undo_visit(p_shift_token, p_visit_id)`, as for a scan: within 10 minutes of `used_at`, with the same answers.

## For the app

### `use_card(p_code text)`

Signed in. Records the visit. Which screen each `status` needs:

| `status` | Meaning | What else is in it |
|---|---|---|
| `recorded` | Done | As `staff_record_visit` answers without an event: `visit_id`, `repeat`, `customer`, `drinks`, `punches_added`, `rewards_created`, `card`, `xp_added`, `xp`, and `challenges` when there are any. And `cafe`: `{"id", "name"}`. |
| `not_on` | Not switched on yet, or switched off: ask the staff | `cafe` |
| `used` | Somebody else used it | `cafe` |
| `over` | Its day is over | `cafe` |
| `withdrawn` | The team withdrew it | `cafe` |
| `undone` | This person used it, and a barista took the visit back | `cafe` |
| `staff_here` | They work at this café, or another of the brand. The card stays on. | `cafe` |
| `not_a_card` | No such card | nothing |
| `too_many_tries` | 10 refused tries in an hour | `try_again_at` |

- **Safe to send again.** The person who used the card gets the first answer again, with `repeat` true and nothing written twice. So on a lost connection send the same code again.
- Two people at the same moment: one gets `recorded`, the other `used`.
- `not_a_card`, `not_on`, `used`, `over` and `withdrawn` count as refused tries. `staff_here`, `undone` and repeats do not.
- The notice "3 punches added at Example Café" and the ready reward's are written as for a scan.

## What a card visit is

- A row in `visits` with `method` `card`, no device and no code window. `staff_id` is the barista who switched the card on, `created_at` the moment the customer used it. When it was switched on stays with the card.
- The same punches, XP limits, first visit, challenges and reviews as a scan: it goes through `private.record_visit_core`.
- **It never counts as attending an event**, and an event's double punch is not given: attendance needs a barista's scan at the door.
- **It does not give the white tick** on the person page, and does not count in `cafe_visits` there: no barista scanned this person. Both count `method` `pass` only.
- Flags: `large_order` and `same_customer` as for a scan, and one more, `card_customer`: one person used 3 or more cards of one barista within 7 days. Its `detail` is `{"cards", "days", "drinks"}`. An undone visit does not count, and after the team answers, only cards used since do.
- A card that is switched on and never used writes nothing.

## For the team

Signed in on the Commotion team (`42501` otherwise).

### `team_make_cards(p_cafe_id uuid, p_count integer)`

Makes 1 to 200 cards. The only time the codes can be read: print the sheet from this answer.

```json
{
  "batch": { "id": "uuid", "first": 1, "last": 24, "...": "as below" },
  "cafe": { "id": "uuid", "name": "Example Café" },
  "cards": [{ "number": 1, "code": "0123456789abcdef0123456789abcdef" }]
}
```

### `team_card_batches(p_cafe_id uuid)`

A list, the newest first.

```json
[{
  "id": "uuid",
  "first": 1,
  "last": 24,
  "made_at": "2027-01-03T09:00:00+00:00",
  "made_by": "Example Person",
  "unused": 20,
  "on": 1,
  "used": 2,
  "over": 1,
  "withdrawn_at": null,
  "withdrawn_by": null
}]
```

`unused` has the cards that can still be switched on, `new` and `off`. In a withdrawn batch `unused`, `on` and `over` are 0.

### `team_withdraw_cards(p_batch_id uuid)`

Every card of the batch that nobody used stops working at once, also one that is on. Visits already recorded stay. Returns the batch as above. It cannot be taken back: make a new batch.
