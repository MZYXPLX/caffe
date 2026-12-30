# Contract: friends and shared punches

The server half of friends and of sharing an order's punches (owner's direction of 23 Dec 2026, section 6, which changes D40 and D41). Migrations `20261231100000` to `20261231190000` and `20270128100000_share_once.sql`, tests 110 to 114 and 270. The app job builds on "Friends" and "Shared punches", the chat job on "For the chat job", the hangouts job on "For the hangouts job", the admin on "For the team".

Everything goes through functions. The tables are in the `private` schema and no client reads them. Every function of the app needs a signed-in person (`42501` otherwise). Being verified is not needed for any of it.

A person in an answer is always `{"id", "name", "initials", "photo", "picture"}`: the first name, and in `picture` the path of the approved profile picture or null. `photo` is always null (`docs/contracts/people.md`, "The picture").

## Friends

### `my_friend_code()`

The code on this person's screen now.

```json
{
  "code": "0f3c…",
  "link": "https://thecommotion.app/f/0f3c…",
  "expires_at": "2026-12-31T12:05:00+00:00",
  "refresh_at": "2026-12-31T12:04:00+00:00"
}
```

- Draw the QR from `link`, never from `code`: a phone without the app opens the link and lands on the install page. The person scans again after installing.
- A code works for 5 minutes. Call again at `refresh_at` and draw the new one; the old one still works for its last minute, so the code on screen always works. Calling earlier gives the same code.
- Several friends can scan the same code while it works. After `expires_at` nobody can.
- `code` is 32 small letters and digits. Do not save it.

### `look_at_friend_code(p_code text)`

What a link calls first (`20270114100000_friend_link_asks.sql`, test 171). A code opened as a link asks: the app shows whose it is, and calls `add_friend` only when the person says so. The scanner does not call this: scanning is the yes.

It adds nobody, tells nobody, and the code works on exactly as before.

| `status` | Also in it | Meaning |
|---|---|---|
| `person` | `person` | Show it with one button that adds them, and a way out. |
| `wrong_code` | | One answer for every code that adds nobody: it ran out, was never one, belongs to a friend already, or the other person cannot be added. It never says which. |
| `yourself` | | Their own code. |
| `you_blocked` | `person` | The caller blocked this person. |
| `wait` | `try_again_at` | 10 wrong codes in 15 minutes, looked at and added together: a `wrong_code` counts here as it does in `add_friend`. |

`person` is `{"name", "initials", "photo", "picture"}`, as in a row and **without the id**. `picture` is null unless the caller may open the person's page already, for example from a hangout they are both in.

The answer does not say how long the code still works. `add_friend` answers `wrong_code` when it ran out meanwhile: say so.

### `add_friend(p_code text)`

What the scanner calls, and a link after its button. `p_code` is the code or the whole link. The two are friends at once; there is nothing to accept.

It always answers, because a wrong try has to be counted. `status` says what happened:

| `status` | Also in it | Meaning |
|---|---|---|
| `added` | `friend` | They are friends now. |
| `already` | `friend` | They were friends. |
| `wrong_code` | | The code ran out, was never one, or the other person cannot be added. It never says which. Say that the code has run out and to ask for the new one. |
| `yourself` | | Their own code. |
| `you_blocked` | `person` | The caller blocked this person. Unblock first. |
| `wait` | `try_again_at` | 10 wrong codes in 15 minutes. |
| `day_limit` | `whose`, `try_again_at` | 20 new friends in 24 hours. `whose` is `yours` or `theirs`. |

The other phone is told nothing. While the code is on screen, read `my_friends()` every few seconds to show who was added.

### `my_friends()`

```json
{
  "count": 2,
  "friends": [{ "id": "uuid", "name": "Example", "initials": "EP", "photo": null, "picture": null, "since": "2026-12-31T12:01:00+00:00" }]
}
```

By name. Nobody else can read the list or the count.

### `remove_friend(p_person_id uuid)`

Nothing back, also when they were not friends (any more): the app cannot tell, and need not. Nobody is told. It is gone for both. Punches shared before stay where they are.

### What friends see of each other

The person page, and no more: `person_page(p_person_id)` opens for a friend. Somebody whose page is `private` stays private for friends too, and one whose page is for people in their hangouts opens. `report_person` works for a friend.

Blocking (`block_person`) ends the friendship for good: unblocking does not bring it back. Hiding does not end it, but the two cannot open each other's page.

Deleting an account removes the friendships. Restoring it brings them back.

## Shared punches

The payer of an order gives some of its punches to friends. Only the punch moves. The visit, XP, challenges and attendance stay with the payer, and the café's numbers do not change.

The rules:

- Only punches of the person's own order, for 24 hours from the scan, and not of an order that was undone.
- **Once for each order.** After one share the order is done, also when punches are left in it: those stay with the payer. An order that was shared in part before 28 Jan 2027 counts as shared.
- One punch per drink. The extra punches of an event's double punch stay with the payer, who came to the event.
- A punch that was shared cannot be shared again, by anybody.
- The punches on the running card go first. If there are not enough, the newest full card opens again and its reward goes away. A punch in a card whose reward was collected cannot be shared.
- The friend's card fills and gives a reward as usual.
- Somebody who works at any café of the brand cannot get its punches. Nobody is told that, or why: they are not in the list, and asking for them is refused as for somebody who is no friend.
- A share cannot be taken back by the payer. When the barista undoes the order, its shared punches come back from the friends. Both read "A visit was undone at Example Coffee": the payer always, and each friend whose card lost punches. A friend who had used all of them in a reward keeps the drink, loses nothing and is told nothing. When a reward goes with it, of the payer or of a friend, "Your reward is ready at Example Coffee" goes from that person's list, with a push of it that waits, and their notice of the undo ends with "Your reward went with it." The order stays closed.
- **Who is named.** One rule for the notice, the push and every list (`private.share_name`): the other person of a share is named while the two are friends. Who hid the other reads "A friend" (`person` null); who was hidden still reads the name, so they cannot tell. When a friend is removed, blocked or leaves, the name goes from old notices, from a push that waits and from the lists, in the same way each time, so a missing name does not say which. Friends again, or an account that is put back: the name comes back. Somebody who gave no name is "A friend" too.

### Refusals

An error. Decide by the code and by `details`, never by the message. Nothing was written.

| Code | `details` | Meaning |
|---|---|---|
| `P0002` | `not_found` | No such order of theirs. |
| `55000` | `undone` | The barista undid the order. |
| `55000` | `changed` | The rewards that would go away are not the ones in `p_loses`. Load the options again, say that the card changed, and ask again. |
| `CF240` | `already_shared` | Something of this order was shared before. |
| `CF111` | `too_late` | The 24 hours are over. |
| `CF112` | `not_enough` | Fewer punches are left to share than were asked for. |
| `CF113` | `not_friends` | One of them is not a friend (any more), or cannot get punches from this café. The two are not told apart, so do not say which: load the options again. |
| `22023` | `shares`, `yourself`, `request` | A value the app should not have sent. |

### `my_shareable_orders()`

The person's orders of the last 24 hours that have punches to share, or were shared. The newest first.

```json
[{
  "visit_id": "uuid",
  "cafe": { "id": "uuid", "name": "Example Coffee" },
  "brand_id": "uuid",
  "at": "2026-12-31T10:00:00+00:00",
  "until": "2027-01-01T10:00:00+00:00",
  "drinks": 4,
  "shared": 0,
  "can_share": 4
}]
```

`can_share` is 0 once anything of the order was shared, and when nothing can be. After a scan, look for the new visit here to offer the sharing.

### `share_options(p_visit_id uuid)`

One order as above, with who can get its punches, who got some, and what sharing would do to the payer's card.

```json
{
  "visit_id": "uuid", "cafe": {}, "brand_id": "uuid", "at": "", "until": "", "drinks": 4, "shared": 0, "can_share": 4,
  "friends": [{ "id": "uuid", "name": "Example", "initials": "EP", "photo": null, "picture": null, "can_receive": true }],
  "shares": [],
  "after": [
    { "punches": 1, "card": { "slots": 6, "punches": 0 }, "loses": [] },
    { "punches": 2, "card": { "slots": 6, "punches": 5 }, "loses": [{ "id": "uuid", "reward_text": "6 punches = 1 free drink" }] }
  ]
}
```

- `after` has a row for each number from 1 to `can_share`: the payer's card after sharing so many, and the rewards that go away. Sharing works it out with the same function (`private.plan_share`), so the warning can stand on the screen without another question, and `loses` of the chosen row is what `share_punches` wants. `[]` when nothing can be shared.
- `shares` has `{"id", "person", "punches", "at"}` for each friend who got some.

- `friends` is by name, and has only those who can get the punches. `can_receive` is always true; it is there for an app from before 31 Dec 2026, which looks at it. `[]` says no more than that: the same for somebody without friends and for somebody whose friends all work there. "None of your friends can get punches from this café."
- `person` in `shares` is null when nobody is named ("Who is named" above).
- An undone or older order still opens, with `can_share` 0. `P0002` for one that is not theirs.

### `share_preview(p_visit_id uuid, p_shares jsonb)`

What sharing would do, with these people: the refusals about them too. It writes nothing. `p_shares` is `[{"person_id": "uuid", "punches": 2}, ...]`: 1 to 20 people, each once, 1 to 20 punches each.

```json
{
  "punches": 3,
  "can_share_after": 0,
  "card": { "slots": 6, "punches": 3 },
  "loses": [{ "id": "uuid", "reward_text": "6 punches = 1 free drink" }]
}
```

- `card` is the payer's card afterwards. `can_share_after` is always 0.
- `loses`: rewards that go away. **When it is not empty, say so and ask before sharing.**
- The same refusals as sharing.

### `share_punches(p_visit_id uuid, p_shares jsonb, p_loses uuid[], p_request_id uuid)`

- `p_loses`: the ids of `loses` the person was shown, from `after` in the options or from the preview. `[]` for none.
- `p_request_id`: a new uuid for each time the person confirms. Send the same one when trying again after a lost connection: it shares once and answers the same.

```json
{
  "punches": 3,
  "repeat": false,
  "shares": [{ "id": "uuid", "person": {}, "punches": 3, "at": "" }],
  "loses": [],
  "card": { "brand_id": "uuid", "brand_name": "", "slots": 6, "reward_text": "", "punches": 3, "rewards_ready": 0, "rewards": [] }
}
```

`card` is the payer's card now. What the friend's card looks like is never in an answer.

The friend gets a notice of the kind `punches`, with the target `{"screen": "card", "cafeId"}` or `{"screen": "reward", "cafeId", "rewardId"}`, and `reward_ready` when it filled the card.

- "Sara sent you 2 punches at Example Coffee", and under it "4 more for your reward.", in the list and on a locked screen. It says "A friend" when nobody is named ("Who is named" above), also when that comes later: in the list, and in a push that has not gone yet.

### `my_punch_shares(p_brand_id uuid default null)`

What the person gave and got, the newest first, at most 100. For the card's history in Wallet: without it the visits there do not add up to the card.

```json
[{
  "id": "uuid", "way": "given", "person": {}, "punches": 2, "taken_back": 0,
  "cafe": { "id": "uuid", "name": "Example Coffee" }, "brand_id": "uuid", "at": "",
  "visit_id": "uuid"
}]
```

- `way` is `given` or `received`. `visit_id` is there only for `given`.
- `taken_back`: how many of them came back when the order was undone.
- `person` is null when nobody is named ("Who is named" above).

### What other readers see

- `punch_ledger` has three new reasons. `share_out`: minus the punches given, on the payer's rows, with the visit. `share_in`: plus the punches got, on the friend's rows, with no visit. `card_open`: plus a card's slots, when a full card opens again; `reverses` is the row of the full card. `share_id` says which share. The app's reads by `visit`, `event_perk` and `card_full` stay right.
- A reward that went away has `voided_at`, as after an undo.
- A card that a friend's punches started has no visit. `cards.created_at` is when they came.
- `staff_undo_visit` answers as before. When some of the visit's punches were shared it also has `shared_back`, the punches taken from friends, and `shared_kept`, those that stayed because the friend had collected the reward.

## For the chat job

| Function | |
|---|---|
| `private.are_friends(a uuid, b uuid) returns boolean` | False for a block between them, somebody who left, and yourself. |

- Friendships are rows of `private.friends (person_a, person_b, created_at)`, the smaller id first. Removing, blocking and deleting an account all delete the row: a trigger `after delete on private.friends` closes the chat in every case.
- Becoming friends again makes a new row with a new `created_at`.

## For the hangouts job

`private.hangout_tie` now says `together` for two friends, and that is what opens the page, the photos and `report_person` for them. **Keep that line when you replace the function**; test 110 fails without it.

## For the team

| Flag in `team_flags()` | `customer` | `detail` |
|---|---|---|
| `share_kept` | the friend | `punches`: a barista undid an order and these stayed with a friend who had collected the reward |
| `share_ring` | one of them | `days`, `people`, `punches`: this person gave to and got from the same 1 to 3 people on 5 or more of the last 7 days |
| `share_receiver` | who got them | `received`, `bought`, `people`: 10 or more punches in 30 days, and at least 3 times the drinks they bought |

`cafe` is null for the last two. A flag never refuses anything. The last two are looked for once a night by the job `commotion-share-flags`.

`my_data()` has `friends` (first name, since when) and `shared_punches` (when, café, how many, how many were taken back, `given` or `received`), never who the other person of a share was.

Who shared what with whom, and when, is in `private.punch_shares`, one row per share; the ledger rows of each have its `share_id`.
