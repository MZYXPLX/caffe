# Contract: check in, and friends at a café

The server half of `docs/LAUNCH-FLOWS.md`, flow 7. Migrations `20270123100000` to `20270123120000`, tests 215 to 221.

**What the server is told is which café, and nothing else.** The phone checks that it is within 150 m. No function here takes a place, no table has one, and nothing writes one in a log.

A check-in gives no punch and no XP, and tells nobody by notification. It needs an account, not verification. It works at every café that people can see, with or without a punch card, also when the hours say closed.

The table is `private.check_ins`. No client reads it, nor does the team. Every function needs a signed-in person (`42501` otherwise).

## The person's own check-in

Four functions, and one shape:

```json
{
  "id": "0d6b…",
  "cafe": { "id": "9c1f…", "name": "Fernhouse", "area": "Gulberg III" },
  "at": "2027-01-24T10:00:00+00:00",
  "until": "2027-01-24T12:00:00+00:00",
  "share": null,
  "on": true
}
```

- `until`: the visit ends two hours after the check-in. Showing it to friends ends then too, without a job.
- `share`: null until they answered "Allow friends to see you're here", then true or false. It belongs to this check-in, so it is asked again at the next.
- `on`: not left, and not over.

| Function | What it does |
|---|---|
| `check_in(p_cafe_id uuid, p_id uuid)` | Checks in. `p_id` is made on the phone for each tap that means "Check in"; the same call again gives the same check-in, also after they left. Still checked in here, from this phone or another: that one, with its own id. Elsewhere: that one ends. |
| `share_check_in(p_id uuid, p_share boolean)` | The answer, or a change of it. A no is always taken. |
| `leave_cafe(p_id uuid)` | "I've left". Answers as `my_check_in()`: null, or the check-in another phone made since. |
| `my_check_in()` | The one that is on, or null. |

### Limits

- Five cafés a day, by the day in Lahore. Back at one of them is no sixth.
- Twenty check-ins a day, however few the cafés: leaving and coming back has an end too.

### Refusals

| Code | Word | Meaning |
|---|---|---|
| `CF071` | `suspended` | The team suspended them from hangouts, photos and messages. They can still leave and say no |
| `P0002` | `not_found` | No such café that people can see, or no such check-in of theirs |
| `CF220` | `day_limit` | Five other cafés today already |
| `CF220` | `too_often` | Twenty check-ins today already |
| `55000` | `over` | The check-in is over, so there is nothing to show |
| `22023` | `id`, `share` | Something is missing, or this id was another café's |

## `friends_at_cafes()`

```json
{
  "friends": [
    {
      "person": { "id": "5a2e…", "name": "Omar", "initials": "OF", "photo": "5a2e…/1.jpg" },
      "cafe": { "id": "9c1f…", "name": "Fernhouse", "area": "Gulberg III" },
      "until": "2027-01-24T11:40:00+00:00"
    }
  ]
}
```

By name. One call for the map, the café's page, Friends and Home: whoever wants one café or one friend picks it from this. **There is no second place where this is decided, and no other function's answer says it.** Do not add it to one.

Somebody is in it only when all of this is true at the moment of the call:

- they said yes to this check-in, have not left, and `until` is still to come;
- they and the caller are friends now, and neither blocked the other;
- neither of the two is suspended or banned, and their account is not deleted.

So it ends at once with "I've left", a no, a check-in elsewhere, removing the friend, a block, a suspension and deleting the account.

**Ask again about once a minute while a screen shows it, and never keep it on the phone.** The app does this in `app/src/data/useCheckIn.ts`; `app/src/data/copies.ts` takes it out of anything that would be kept.

## Reviews

At a café without a punch card a check-in of the last 30 days gives the right to a review. At a café with one it takes a barista's scan, as before. A scan at an event gives no right at a café without a card.

`access`, in `review_draft` and `cafe_reviews`:

| `kind` | More | Meaning |
|---|---|---|
| `open` | `visited_at`, `checked_in`, and `terms` when there are review terms to accept first | They may |
| `noVisit` | `needs`: `scan` or `check_in`; `last_visit_at`: null, or their last visit, which is over 30 days old | Not in the last 30 days |
| `staff` | | They work here |
| `removed` | | The team removed their review |
| `signedOut` | | Nobody is signed in |

`last_visit_at` tells apart who was never here and who has punches here from longer ago. "Get a punch here first" is wrong for the second.

Each review has `checked_in`. True: say "Checked in", not a verified visit. It is stored with the review, so it stays when the check-in is deleted and when the café gets its card. Its `visited_at` is noon of that day: the hour is not told, because the person may still be there.

## A café's visits

At a café without a card its check-ins are its visits: for "busy", "popular", `visits_30_days` and the team's number per month. One for each person and day. When the café gets its card they count no more, so the count starts again.

## What is kept

- A check-in is deleted 30 days after it was made (`commotion-daily-old-check-ins`).
- Deleting the account takes the person out of their check-ins at once. The archive holds nothing of them, so an account that is put back is nowhere. The café keeps its count.
- `my_data()` has the person's own of the last 30 days under `check_ins`: `cafe`, `at`, `until`, `friends_could_see`.
- **Flag** `check_in_burst`, once a night over the last seven full days: 5 cafés within two hours, or 5 cafés a day on 3 of 7 days. It refuses nothing. `detail` has `cafes`, `hours` and `days`, and never which cafés. The team reads flags, and nowhere where a person is.
