# Contract: check in, and friends at a café

The server half of `docs/LAUNCH-FLOWS.md`, flow 7. Migrations `20270123100000` to `20270123130000`, and `20270125110000` and `20270125120000` for a hangout that is on. Tests 215 to 222 and 240 to 244.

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
  "answer": 0,
  "on": true,
  "hangout": null
}
```

- `until`: the visit ends two hours after the check-in, or with the hangout that was started in it. Showing it to friends ends then too, without a job.
- `share`: null until they answered "Allow friends to see you're here", then true or false. It belongs to this check-in, so it is asked again at the next.
- `answer`: the number of the last answer, 0 before any. The next one is sent with one more.
- `on`: not left, and not over.
- `hangout`: `{"id", "title", "waiting"}` of their own hangout that is on now (`hangouts.md`), with how many wait for an answer; else null. Only ever the caller's own.

| Function | What it does |
|---|---|
| `check_in(p_cafe_id uuid, p_id uuid, p_end_hangout boolean default false)` | Checks in. `p_id` is made on the phone for each tap that means "Check in"; the same call again gives the same check-in, also after they left. Still checked in here, from this phone or another: that one, with its own id. Elsewhere: that one ends, and with it their hangout there, which has to be said: without `p_end_hangout` it is refused with `CF187 hangout_on`, after every other reason to refuse. Ask, and call it again with the same `p_id` and `true`. |
| `share_check_in(p_id uuid, p_share boolean, p_answer integer)` | The answer, or a change of it. `p_answer` counts the answers to this check-in, from 1. One that arrives after a newer one changes nothing and gets what stands, so a yes that hung on a bad connection cannot undo the no tapped since. Two phones can send the same number: then the no stands. |
| `leave_cafe(p_id uuid default null)` | "I've left". Ends their hangout that is on now too, and never asks. Answers as `my_check_in()`: null, or the check-in another phone made since. Without an id it ends the one that is on. |
| `my_check_in()` | The one that is on, or null. |

The app counts the answers itself (`app/src/data/live/checkIn.ts`): a screen calls `share(id, on)` and no more. It sends them one after the other, and one that hangs holds the next up for 2 seconds at most.

**Signing out leaves the café.** Before the phone goes on without the account, also when somebody else signs in on it, the app calls `leave_cafe()` and waits 1.5 seconds at most (`app/src/lib/leaveCafe.ts`). Signed out without internet, friends see the person, and their hangout goes on, until the two hours are over.

### Limits

- Five cafés a day, by the day in Lahore. Back at one of them is no sixth.
- Twenty check-ins a day, however few the cafés: leaving and coming back has an end too.

### Refusals

| Code | Word | Meaning |
|---|---|---|
| `CF071` | `suspended` | The team suspended them from hangouts, photos and messages. They can still leave and say no |
| `P0002` | `not_found` | No such café that people can see, or no such check-in of theirs |
| `CF187` | `hangout_on` | Their hangout is on at another café. `hint` is its id. Nothing was changed |
| `CF220` | `day_limit` | Five other cafés today already |
| `CF220` | `too_often` | Twenty check-ins today already |
| `55000` | `over` | The check-in is over, so there is nothing to show |
| `22023` | `id`, `share`, `answer` | Something is missing, or this id was another café's |

## `friends_at_cafes()`

```json
{
  "friends": [
    {
      "person": { "id": "5a2e…", "name": "Omar", "initials": "OF", "photo": null, "picture": "5a2e…/7c10…/picture" },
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

**While their own hangout is on now, a "Not now" or no answer does not hide them from the friends who see where that hangout is.** Those are the ones to whom `private.hangout_place` gives the café: every friend, or for a women-only one the friends who are verified women. For no second longer than the hangout, and nothing in this answer says that there is one. A yes works as always, for all friends they did not hide; but somebody who may not see the hangout reads `until` as two hours after the check-in, and does not see the person after that, so a longer visit does not give a women-only one away.

**To a friend they hid, a yes is a "Not now"** (`20270220100000_hidden_friends_here.sql`, test 370). That friend reads the same as if nothing had been said, here and everywhere else, so they cannot tell. It works one way only: whoever hid somebody goes on seeing where that friend is. A hangout two people are both in stays for both, with its place, also when one hides the other.

So it ends at once with "I've left", a no, a check-in elsewhere, removing the friend, hiding them, a block, a suspension and deleting the account.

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

Each review has `checked_in`. True: say "Checked in", not a verified visit. It is stored with the review, so it stays when the check-in is deleted and when the café gets its card.

**No hour in somebody else's review**, whichever visit it rests on, for customers and the café's owner alike: `visited_at`, `created_at` and `edited_at` are noon in Lahore of their day (`private.day_only`), in `cafe_reviews`, `owner_reviews`, `owner_review` and `review_to_report`. A person's own review has its real times, except that a check-in is stored as its day alone. The order is that of the times on the server. The team's list of reports has the real times. When a café's score was last counted (`cafe_scores.computed_at`) is not readable any more: it was the minute of its newest review.

What stays: somebody who looks again and again sees that a review appeared, and it may have been written at the table. That is so after a barista's scan too. Writing one is the person's own choice, and it is public.

## A café's visits

At a café without a card its check-ins are its visits: for "busy", "popular", `visits_30_days` and the team's number per month. One for each person and day. When the café gets its card they count no more, so the count starts again; those from before that day never count again, also when the card is taken away.

**Who works for the brand is no visit.** Owners and baristas check in at a café of theirs without a card like anybody else, and their friends see them, but it counts nowhere.

**No number moves when one person arrives**, for scans and check-ins alike. A number that did would tell anybody, signed out too, that somebody had just come in, also after "Not now". So in `explore_map`, `explore_cafes`, `search_cafes` and `cafe_page`:

- `visits_30_days`, `popular_place` and `is_popular` count the 30 whole days up to yesterday in Lahore, and say nothing below 10 visits;
- `check_ins_last_hour` is 10 for 10 or more and 0 for fewer: "busy" or not, never how many. The one thing that still shows at once is a café becoming busy, with the tenth person.

Do not add a count of today, or one below 10, to an answer.

**Test 222 holds all of this.** It takes every function and table that the app's roles may use from the catalogue, and asks each one before and after a check-in with "Not now": signed out, and as a stranger, a friend with a chat and a hangout, somebody blocked either way, the café's barista and owner, the organiser of her event, and the team. No answer may differ. After a review only the review and the café's score may, with the day alone. A new function is asked by itself, or fails the test until its arguments have a value there or it has a reason to be left out. Test 243 does the same for a hangout. What the two share is in `supabase/tests/who_can_tell.inc`.

## What is kept

- A check-in is deleted the night after its day is 30 days back in Lahore (`commotion-daily-old-check-ins`): whole days, so at most 31 days after it was made, and one night more for somebody who was busy at that second.
- What stays of it, for the numbers on the person's own page: one more visit in a number per person, and that the person has been to this café. No day and no time (`people.md`, "The numbers").
- Deleting the account takes the person out of their check-ins at once, and deletes what stayed of the old ones. The archive holds nothing of either, so an account that is put back is nowhere. The café keeps its count.
- `my_data()` has the person's own of the last 30 days under `check_ins`: `cafe`, `at`, `until`, `friends_could_see`; and what stayed of older ones under `old_check_ins`: `visits`, `cafes`.
- **Flag** `check_in_burst`, once a night in a step of its own (`commotion-daily-find-check-in-flags`), over the last seven full days: 5 cafés within two hours, or 5 cafés a day on 3 of 7 days. It refuses nothing. `detail` has `cafes`, `hours` and `days`, and never which cafés. The team reads flags, and nowhere where a person is.
