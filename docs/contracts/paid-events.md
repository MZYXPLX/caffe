# Contract: paid events

The server half of the owner's direction of 23 Dec 2026, section 5, the paid lines (D127). Migrations `20270105100000` to `20270105190000`, tests 141 to 146, the edge function `payment-proof`. It stands on `docs/contracts/events-access.md`, `verification.md`, `pushes.md` and `erase-and-ban.md`.

**The one rule.** Commotion never holds, moves or promises money. It shows the host's details to the person who is taking a place, keeps a picture of the payment, and records what the host and the person say. No screen, notice or push may say that Commotion received, guarantees or returns a payment. Write "The host says it arrived", "The host says it was refunded", never "Paid" or "Refunded" on Commotion's own word.

"The host" here is the community's organisers and co-hosts, never the café. The host café and its staff see no proof and no payment details anywhere, and staff mode shows no price. Somebody who works there and is verified sees the price like any other customer.

## How it goes

1. An organiser the team approved for it puts a price on an event, with a refund rule and where to pay: in the posting (`p_price` of `post_event`, `posting-events.md`) or later (`set_event_price`), with the same checks.
2. A verified person taps Going. The place is **held**, for 24 hours before the event and for 10 minutes while it is on. They see the details, pay the host outside the app and send one picture as proof.
3. The place stays held while the host has not answered. The host taps "Received" or "Not received".
4. Received: the person is going. Not received: one more proof can be sent, then the place goes.

A held place is the status `held` in `event_rsvps`. It counts in `places_left` and nowhere else: not in `going`, not in the names shown, not at the scan.

### How long a place is held

Time runs on the server. Every answer that has a time also has `now`, the server's clock, so the app counts down from the difference.

| Hold | Length | When |
|---|---|---|
| `tap` | 24 hours | The person tapped Going before the event is on. |
| `tap` | 10 minutes | The same, from 30 minutes before the start. |
| `walk_in` | 10 minutes | A walk-in place taken from home, from 30 minutes before the start to the end. |
| `early` | 24 hours | The organisers approved a request, or an event people were going to got a price. |
| `waitlist` | 12 hours | A place came free and they were first on the waitlist. |
| one more proof | 12 hours | The host said "Not received" for the first time. |

The long ones end at the start of the event if that is sooner, and never last less than 10 minutes. When a hold runs out with no proof, the place goes back and the waitlist moves; after the start nobody moves up, as at a free event, and the place is free for the next walk-in. A job on the server looks every minute; a hold that ran out counts as a free place at once, also before the job has seen it. An upload that began in time gets up to two minutes more, once for each picture.

**The owner's rule** (D127): "Going early gives 24 hours to pay. A place taken from home while the event is on is held for 10 minutes to pay and upload the proof, then goes back." The event is on from 30 minutes before the start, when walk-ins begin, to its end. There is no reminder before a hold runs out: the button and the pay screen show the time, and `pay_lapsed` says that it ran out.

### The answers that are decided here

Each is listed again in the pull request under "Choices the owner can change".

- **The same place again and again.** After three holds that the person took themselves (`tap`, `walk_in`) at one event and that ended without a proof (run out or given back), `rsvp_going` and `walk_in` refuse that event with `CF192`.
- **Three unpaid places at once.** A person holds at most three places without a proof, over all events. A fourth tap, or walk-in, is refused with `CF198`; asking to join and waiting are not. The waitlist passes somebody who holds three, and they keep their turn. A yes from an organiser and a new price are not refused, and count.
- **The host never answers.** The organisers are told at once, again after 12 hours, and 2 hours before the start. From 1 hour before the start a proof that is not answered counts as a place: the person is going and is scanned in as anyone. The payment stays open on the host's list and can still be answered. The person never loses a place they sent a proof for because the host was silent.
- **Not received.** The first time, the person is told the reason and can send one more proof within 12 hours; the place stays held. A second "Not received", or no new proof in time, and the place goes. From 30 minutes before the start, when tickets can be scanned, or when the event has become free, "Not received" is only written down: it takes no place, no other proof can be sent, and it still counts as an answer. The ticket works, and the scan says that the payment is open. It does not depend on whether they are in (`door.md`, "Payments of a blocked guest").
- **Two "Not received" answers stop a person** from holding places at paid events (`CF193`), whether both are at one event or at two. An answer that the host later changed to "Received" does not count. The team can lift it, and sees who gave each answer and how often that host says it.
- **A host can change "Not received" to "Received"**, at any time, because a transfer can arrive late. If the place is gone and there is room before the start, the person gets it back; otherwise a refund is owed. "Received" cannot be changed.
- **Organisers take no place at their own events**, so there is nothing to pay: `CF225 host` (`events-access.md`, "Hosts"). Who becomes a host gives up the places they hold there and is owed what they paid, whatever the rule says, and a proof that is answered with "Received" later gives them no place but a refund.
- **Walking in from home is paid in the app.** On an event with a price `walk_in` answers `"status": "held"` with `payment`. Once the proof is sent the person is going, `walk_in` is true and the organisers are told who walks in. They can give the place back until the scan. Somebody who just comes to the door does the same on their phone: there is no other way in, because only a ticket is scanned (`door.md`). When the host has not answered about a payment by then, the guest is in and the scan says so. The barista never handles or sees any of it. Attendance, XP and punches do not change with a price.
- **A proof is deleted 90 days after the event ends**, and with the account when it is erased. The host's payment details, the host's notes and the record of who read the details go at the same time. While a report on a payment is open, they wait. The amounts, the answers and the refunds stay.

## Refund rules

The host chooses one, and can add up to 200 characters of their own. Both are shown before paying and kept for each person as they were when their place was held.

| `refund_rule` | Say |
|---|---|
| `none` | No refund if you cancel. |
| `until_48h` | Full refund if you cancel at least 48 hours before the start. |
| `until_24h` | Full refund if you cancel at least 24 hours before the start. |
| `until_start` | Full refund if you cancel before the start. |

Whatever the rule says, a refund is owed when the organisers cancel the event or the team cancels it, with `team_cancel_event` or by hiding the community (for a payment whose last proof the host has not refused), and when the person cancels after the time or the café changed since their place was held.

`refund` on a payment is null, or:

| `state` | Meaning | Say |
|---|---|---|
| `owed` | The host has to refund. `why` is `rule`, `event_cancelled`, `event_changed` or `no_place`. | "The host owes you a refund" |
| `not_owed` | The person cancelled outside the rule they accepted. `why` is `rule`. | "No refund under the rule you accepted" |
| `marked` | The host says they refunded, `marked_at`. | "The host says it was refunded" |
| `confirmed` | The person says it arrived. | |
| `reported` | The person says it did not arrive. A report is open. | |

## For the app: a person

### What an event says

The full shape of an event (`events-access.md`) has two more keys. The locked shape has neither.

```json
"price": { "rs": 1500, "refund_rule": "until_24h", "refund_text": "Half back until the day.", "taking": true },
"payment": { "id": "uuid", "state": "holding", "place": "held", "until": "2027-01-10T14:10:00+00:00", "now": "2027-01-10T14:00:04+00:00", "rs": 1500 }
```

- `price` is null for a free event. `taking` false: the event takes no new paid places right now (see "An organiser who leaves").
- `payment` is the person's own newest payment at this event, or null. `rs` is the price that was fixed for them.
- `mine.status` can be `held`. `my_events` lists held places too.
- The payment details are never in an event.
- `price` is also null for somebody who sees the whole event without being verified (the host café's staff). They cannot take a place.
- The events in `explore_cafes` have neither key. Before "Going" or "Walk in" on a café's page or the map, read `event_page`: a price is always shown before the tap.

`button.kind`, beside the ones there are:

| `kind` | When | Tap |
|---|---|---|
| `going`, `request`, `joinWaitlist` | As before. On an event with a price, show the price and the refund rule first. | `rsvp_going` |
| `pay`, with `until` and `now` | The place is held and no proof is with the host. Also after a first "Not received". | The pay screen: `my_payment` |
| `paymentSent` | The proof is with the host. | The pay screen, read only |

`youAreGoing` once the host said "Received", or from 1 hour before the start with a proof that is not answered.

### Functions

| Function | Who | |
|---|---|---|
| `rsvp_going(p_event_id uuid)` | verified | As before. On an event with a price and a place free it answers `"status": "held"` and `"payment"` as in an event. With approval it is still `pending`, full is still `waitlist`. |
| `walk_in(p_event_id uuid)` | verified | As before. On an event with a price it answers `"status": "held"` and `"payment"`. Show the price and the refund rule before the tap. |
| `rsvp_cancel(p_event_id uuid)` | signed in | As before, for a held place too, a walk-in one also after the start. With a payment it also answers `"refund"`: null when no proof was sent, or the refund as above. Ask "Cancel and lose your place?" with the rule first. |
| `my_payment(p_event_id uuid)` | signed in | The pay screen in one request, or null when the person has no payment at this event. Not a read-only function: each answer that has `details` is recorded. |
| `start_payment_proof(p_event_id uuid)` | signed in | For the edge function only. `{"id", "path"}` while a proof can be sent. `finish_payment_proof(p_payment_id, p_path)` is for the server's key alone. At most 30 in 24 hours, then `CF122` `day`. |
| `confirm_refund(p_payment_id uuid)` | signed in | The refund arrived. From `owed`, `marked` or `reported`. Answers the payment as `my_payment` does, without `details`. |
| `report_payment(p_payment_id uuid, p_problem text, p_note text default '')` | the person, or an organiser of the event | A report in the team's queue: `{"id", "status", "answer_by"}`. |
| `my_payments()` | signed in | Every payment of the person that had a proof or is open, the newest first, each as in `my_payment` without `details`, with `"event": {"id", "title", "day", "status"}`. |

`my_payment`:

```json
{
  "id": "uuid", "event_id": "uuid", "state": "holding", "place": "held",
  "until": "2027-01-10T14:10:00+00:00", "now": "2027-01-10T14:00:04+00:00",
  "rs": 1500, "refund_rule": "until_24h", "refund_text": "Half back until the day.",
  "details": { "method": "jazzcash", "bank": null, "name": "Sana Example", "number": "03001234567" },
  "taking": true, "changed": false,
  "proof": "0500…/0a1b…-1.jpg", "proof_at": null,
  "answers": [ { "received": false, "reason": "cannot_read", "note": "", "at": "…" } ],
  "ended": null, "refund": null
}
```

| `state` | Meaning |
|---|---|
| `holding` | The place is held until `until`. No proof yet. |
| `sent` | The proof is with the host. `until` is null. |
| `again` | The host said "Not received" once. One more proof until `until`. |
| `received` | The host said "Received". |
| `not_received` | The host said "Not received" and the place went. |
| `lapsed` | Time ran out before a proof. |
| `released` | The place was given back or lost before a proof. |

- A place that was held when the event became free is no payment: `my_payment` and `payment` are null for it.
- `place` is `held`, `going` or `gone`. `ended` says why it is gone: `cancelled` (the person), `event_cancelled`, `removed` (the person may not come any more), `not_received`, `lapsed`, or `walked_in` (they were scanned in without a proof and pay there).
- `details` are there while the person holds or has the place and the event is not over; null otherwise, null when whoever set them deleted their account, and null when no proof was sent and the host they would pay may not take payments now. `method` is `jazzcash`, `easypaisa` or `bank`; `bank` is the bank's name for `bank`. Show them on the pay screen only. Never put them in a share sheet, a link, a notice or a log, and do not keep them on the phone.
- `changed` true: the time or the café changed since the place was held. Cancelling then gives a refund whatever the rule says.
- `proof` is a path in the bucket `payment-proofs`. The person reads their own with a signed link.
- `reason` of a "Not received": `nothing_arrived`, `wrong_amount`, `cannot_read`, `other_account`, `other`. `note` is the host's own words, up to 200 characters.
- `p_problem` of `report_payment`: `paid_not_received` (I paid and the host says no), `no_refund`, `wrong_details`, `false_proof` (organisers), `other`. `p_note` up to 300 characters.

### Sending the proof

`POST /functions/v1/payment-proof?event=<event id>` with the person's token, `Content-Type: image/jpeg` and the file as the body. 5 MB and 4,096 pixels a side at most. One picture; the app turns a screenshot into a JPEG first. The function takes the hidden details out (where and when it was taken, the phone) and stores what is left. No client can write to the bucket.

Answer: `200 {"id", "state": "sent"}`, `400` with the database's refusal (`code`, `details`), `401` not signed in, `405`, `413` too big, `415` not a JPEG, `500` try again. A proof that arrives after `until` is refused with `CF195`.

### Refusals

| Code | `details` | Meaning |
|---|---|---|
| `CF190` | `not_approved` | The team has not approved this organiser for paid events. |
| `CF191` | `too_late` | A first price cannot be put on an event that starts within 24 hours when people already have places. |
| `CF192` | `hold_limit` | Three holds at this event ended without a proof. |
| `CF198` | `too_many_held` | The person holds three places they have not paid for. "You have three places to pay for. Pay for one or give it back first." |
| `CF193` | `stopped` | Two "Not received" answers. "You cannot take places at paid events right now. Write to us." |
| `CF194` | `paused` | The event takes no new paid places right now. |
| `CF195` | `no_hold` | No place is held for this person to pay for, or the time ran out. |
| `CF196` | `no_proof`, `received`, `same` | `answer_payment`: there is no proof to answer, it was answered "Received", or that is the answer already. |
| `CF197` | `no_refund` | `mark_refunded`, `confirm_refund`: there is nothing to mark or confirm. |
| `CF073` | `words` | The words about refunds, or the note with "Not received", have a word that is not allowed. "A word here is not allowed on Commotion. Change it and try again." |
| `22023` | `price`, `refund_rule`, `refund_text`, `method`, `account_name`, `account_number`, `bank`, `reason`, `note`, `problem` | An argument is not right. |
| `P0002` | `not_found` | No such event or payment, or not this person's. |
| `42501` | `not_organiser`, `signed_out` | As before. |

`CF164 verify` and the refusals of `rsvp_going` are as before.

## For the app: an organiser

| Function | Who | |
|---|---|---|
| `may_set_prices()` | signed in | True when the team approved the caller for paid events. |
| `set_event_price(p_event_id uuid, p_price integer, p_refund_rule text, p_refund_text text, p_method text, p_account_name text, p_account_number text, p_bank text default null, p_whole_run boolean default false)` | an approved, verified organiser or co-host of the event's community | Sets or changes the price, the rule and the details. Answers `{"events": n, "held": n}`: how many events it changed, and how many people who were Going now have 24 hours to pay. |
| `clear_event_price(p_event_id uuid, p_whole_run boolean default false)` | an organiser of the community | The event is free again. People who hold a place are going. Answers `{"events": n}`. |
| `event_payments(p_event_id uuid)` | organisers of the community, and whoever set the details people paid to | The host's list, below. |
| `payments_to_answer()` | signed in | `[{"event_id", "community_id", "title", "starts_at", "status", "waiting", "refunds_owed"}]` for the caller's events that have either, the soonest first. For a badge. |
| `answer_payment(p_payment_id uuid, p_received boolean, p_reason text default null, p_note text default '')` | as `event_payments` | "Received" or "Not received". A reason is needed for "Not received", and a note with `other`. Answers the payment as in the list. |
| `mark_refunded(p_payment_id uuid)` | as `event_payments` | The host says they refunded this person. From `owed`, `not_owed` or `reported`, and for a payment they said arrived, when they refund of their own accord. |

- **Price:** whole rupees, 100 to 25,000. **Details:** `p_method` `jazzcash` or `easypaisa` with an 11-digit mobile number that starts with 03, or `bank` with `p_bank` (2 to 40 characters) and an account number or IBAN of 8 to 34 letters and digits. `p_account_name` 2 to 60 characters. `p_refund_text` up to 200 characters, may be empty.
- A price can be set while the event is requested or confirmed and has not started.
- **Changing anything applies to new places only.** Whoever holds a place or paid keeps the price, the rule and the details they were shown. Every organiser of the community is told when the details change, the one who changed them too, because a changed number is how a stolen account would be misused.
- `organiser_events` does not change. Read prices and payments with `event_payments`.

`event_payments`:

```json
{
  "event": { "id": "uuid", "title": "December read", "starts_at": "…", "status": "confirmed" },
  "terms": { "rs": 1500, "refund_rule": "until_24h", "refund_text": "", "method": "jazzcash", "bank": null,
             "name": "Sana Example", "number": "03001234567", "set_by": "Sana", "set_at": "…", "taking": true },
  "counts": { "holding": 1, "waiting": 2, "received": 9, "refunds_owed": 0 },
  "payments": [ {
    "id": "uuid", "person": { "id": "uuid", "name": "Bilal", "picture": null },
    "state": "sent", "place": "held", "rs": 1500, "hold": "tap", "held_at": "…", "until": null,
    "proof": "0500…/0a1b…-1.jpg", "proof_at": "…", "old_proof": null,
    "answers": [ { "received": false, "reason": "cannot_read", "note": "", "by": "Sana", "at": "…" } ],
    "ended": null, "ended_at": null, "refund": null, "checked_in": false
  } ],
  "walk_ins": [ { "name": "Hira", "picture": null, "at": "…", "checked_in": true } ]
}
```

- Each payment also has `refund_rule`, `refund_text` and `changed`, as they are for that person.
- `terms` is what a new place gets now, or null for a free event. Somebody who left the community reads only the payments with a proof made to them: `terms` is null and `walk_ins` empty. `payments` has every payment that ever had a proof and every place held now, those waiting for an answer first, then the newest. **A payment with a proof never leaves this list**, whatever happens to the person, the event or the organiser.
- `person` is null when the person deleted their account: write "Deleted account". `proof` and `old_proof` are then null too, at once, and `proof_at` stays: do not offer the picture. The place, the amount, the answers, the refund and the counts stay. The team still opens the picture once somebody reported the payment. When the account is put back, name and picture are back. After 30 days the picture and the host's notes are deleted for good.
- Of somebody the host blocked, or who blocked them, `person` is `{"id": null, "name": "Guest with a ticket", "picture": null}` and `checked_in` is false (`door.md`). It is false about everybody for a host who was removed or is not verified any more, and `walk_ins` is empty then. Everything else is as for others, the proof too.
- `terms.name` and `terms.number` are null when whoever set the details deleted their account. `taking` is false then.
- `walk_ins`: who came without a proof, the organisers left out. Since the tickets there is nobody new in it: every place at an event with a price has a payment. Of somebody the host blocked, or who blocked them, the name is "Guest with a ticket". Somebody who walked in from home and sent a proof is in `payments`, `hold` `walk_in`.
- An organiser reads a proof with a signed link, for payments of their own events only.

## What happens when something changes

| What | Answer |
|---|---|
| The price, the rule or the details change after people paid | Nothing changes for whoever holds a place or paid. New places get the new ones. |
| The event becomes free | Every held place becomes going. Payments with a proof stay on the list, and the host decides about a refund (`mark_refunded`). |
| The time or the café changes after a place was held | The payment gets `changed`. The person can cancel until the start and a refund is owed, whatever the rule. They are told. |
| The organisers cancel, the team hides the community | Every payment with a proof gets a refund `owed`, `why` `event_cancelled`. Also of somebody who deleted their account, whatever the rule gave them then. Holds without a proof are released. The organisers get the list and are told how many to refund; each person is told. |
| The person cancels | A held place without a proof is released. With a proof: the refund is `owed` or `not_owed` by the rule they accepted, at that moment. |
| The person is banned, deletes their account, or is no longer verified | The place goes, as at a free event. A payment with a proof stays on the list, `ended` `removed`, with the refund the rule gives at that moment. A deleted person has no name and no picture there, and the organisers are told of a refund owed to them, with "They deleted their account. Tell us from the payment on your list, and the Commotion team helps." |
| The person becomes a host | The place goes. With a proof the refund is `owed`, `why` `no_place`, or `rule` where the rule gives it already, and `ended` is `cancelled`; without one the hold is released. The person is told, and so are the other hosts and who set the details. |
| The person is suspended | Nothing: a suspension is from hangouts, photos and messages. |
| The organiser who set the details leaves the community, loses the approval, is banned or is not verified any more | The event takes no new paid places (`taking` false, `CF194`), the waitlist waits, and nobody is shown the details again. Holds do not run out meanwhile, and get 24 hours once the event takes payments again. When another approved organiser sets the details, those holds get the new details and 24 hours, at the price and with the rule they were shown. Who paid stays on the list of the organisers who remain, and the one who left still reads the list of payments made to them and can mark refunds. |
| The host says "Received" after the place went | The place comes back if there is room before the start, otherwise a refund is `owed`, `why` `no_place`. |

## Who reads what

| | Price, rule | Details | A proof | The list |
|---|---|---|---|---|
| Signed out, or not verified | no | no | no | no |
| Verified, no place | yes | no | no | no |
| Whoever set the details, after leaving the community | as a verified person | no | of payments made to them | payments made to them |
| Verified, holding or having the place | yes | yes, each reading recorded | their own | their own payment |
| Organiser or co-host of the event's community | yes | yes | of their events | yes |
| Another community's organiser | as a verified person | no | no | no |
| The host café's owner and staff | as a verified person, never in staff mode | no | no | no |
| The team | in a report | in a report | in a report | the payments of that event, in a report |

## Notices

A new kind, `payment`: no switch, channel `events`, urgent, lasts 12 hours. Target `{"screen": "payment", "eventId": "…"}` for the person, `{"screen": "eventPayments", "communityId": "…", "eventId": "…"}` for an organiser (kind `organiser`). The app adds `payment` to `NoticeKind` and both screens to `NoticeTarget`.

A push never says a price, a name, a number or the word payment: on a locked screen it reads "About your place at an event", for a host "Something is waiting for your answer" or "About one of your events", and always "Open the app to read it." Inside the app a notice has no price, name of an account or number either, and its title never says where the event is.

| Key | To | Says |
|---|---|---|
| `pay_hold:` | the person | A place is held for them, until when. (Waitlist, approval, a new price.) |
| `pay_lapsed:` | the person | The time ran out and the place went back. |
| `pay_answer:` | the person | The host's answer, with the reason. |
| `pay_refund:` | the person | A refund is owed, or the host says it was refunded. |
| `pay_changed:` | the person | The time or café changed; they can cancel for a refund. |
| `pay_proof:`, `pay_wait:` | the organisers | A proof waits for their answer. |
| `pay_refunds:` | the organisers | The event was cancelled: how many to refund, and how many of them deleted their account. Or one person gave up a place, or deleted their account, and is owed a refund. |
| `pay_details:` | the organisers | The payment details of an event were changed, by whom. |

## For the team

| Function | |
|---|---|
| `team_paid_organisers(p_search text default '')` | `[{"person_id", "name", "communities": ["…"], "allowed", "since", "by", "note", "answered", "not_received"}]`: everyone who runs a community, the allowed first. `answered` and `not_received` count their answers to payments. |
| `team_allow_paid_events(p_person_id uuid, p_allowed boolean, p_note text)` | The switch. Who and when is kept. `p_note` 1 to 300 characters. `55000 no_change`. |
| `team_paid_stops()` | `[{"person_id", "name", "since", "answers": [{"event", "community", "by_id", "by", "reason", "note", "at", "host_not_received", "host_answered"}]}]`: people stopped now, with each "Not received" that counted, who said it and how often that host says it. |
| `team_lift_paid_stop(p_person_id uuid, p_note text)` | The person can hold paid places again. Answers given before do not count any more. `55000 no_change` when they are not stopped. |
| `team_payment(p_payment_id uuid)` | For a payment somebody reported, and only then: the payment with its proofs, both sides' answers, the terms with the details, how often the details were read, the reports, and `history`: the other payments of that event, without proofs. `P0002` when nobody reported it. |

A payment report is a row of the existing queue (`team_people_reports`), kind `payment`, `thing` the payment's id, with a snapshot of the event's title, the amount, the state and the problem. `team_dismiss_people_reports` closes it. The team reads a proof with a signed link while a report on that payment exists.

To refund somebody who deleted their account, the host reports the payment (`other`) from their list. The team then opens it with its picture, and finds who it was, for 30 days, in the SQL editor:

```sql
select a.id, a.phone, a.data -> 'auth.users' -> 0 ->> 'email' as email, a.data -> 'public.users' -> 0 ->> 'display_name' as name
  from private.archived_accounts a
 where a.links @> '[{"table": "private.payments", "key": {"id": "<payment id>"}}]';
```

## For other jobs

- `private.my_payments_data(p_user uuid) returns jsonb` is the person's export: `{"payments": [...], "own_accounts": [{"set_at", "rs", "method", "bank", "name", "number"}], "detail_reads": n, "stopped": false, "stops": [{"lifted_at"}]}`. `my_data()` has it as `payments` (replaced here from `20270104140000`). It has the person's own payments with their answers, and the accounts they gave as a host. It never has the details of a host they paid: those are another person's. An event that is not available to them any more has no title and no day there; `my_payments` still names it, because a refund may be open.
- `private.is_paid(p_event public.events) returns boolean`, `private.paid_stopped(p_user uuid) returns boolean`.
- Replaced here, from their newest versions in `20261230110000` and `20261230120000`: `places_left`, `private.move_up_waitlist`, `rsvp_going`, `rsvp_cancel`, `private.give_up_places`, `answer_join_request`, `private.event_item`, `private.event_button_kind`, `my_events`, `walk_in`, and `my_data` from `20270104140000`. A job that changes one of them after this one has to start from the version here.
- Files are in `payment-proofs` under `<user id>/`, so the erase of an account takes them.

## Known limits

- The app cannot know whether money moved. Every state is what one side said.
- A host who answers nothing lets people in from 1 hour before the start with a proof nobody checked. The host sees who that is on the list and at the door.
- Somebody who holds a place without a proof has no ticket: their hold is no place yet. They send the proof, and from 1 hour before the start it is a place at once.
- A host can read the name of a blocked guest on their proof, and cannot look for the money without it (`door.md`).
- In the last 30 minutes before the start "Not received" keeps nobody out. The host settles it at the door.
- A stop goes with the account. Somebody who deletes theirs and signs up again starts without one.
- The rules are all or nothing. A part refund is the host's own text and is not worked out by the app.
- The method and the number are fixed for a person when their place is held. If the host's account closes in those minutes, the host has to answer by hand.
- An account that is deleted and put back within the 30 days gets its places back as the events job decides. A payment that ended with the deletion stays ended (`removed`) on the host's list; the host and the person sort out the place between them, or the person reports it.
