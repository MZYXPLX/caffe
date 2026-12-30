# Contract: Home

What Home (boards 7.1, 7.2 and 7.35 to 7.39; `docs/LAUNCH-FLOWS.md`, flow 20) asks the server. Migration `20270124120000`, test 232.

| What Home shows | Where it comes from |
|---|---|
| The date and the neighbourhood, the next event, the first day | `my_home()`, below |
| Where the person is checked in, and "I've left" | `my_check_in()` and `leave_cafe()`, `check-in.md` |
| Friends out now | `friends_at_cafes()`, `check-in.md` |
| Cards and ready rewards | the wallet's own reads |
| The nearest café, and whether the person is at one | worked out on the phone, which never sends where it is |

## `my_home()`

Needs a signed-in person (`42501` otherwise). It takes nothing and is only about the caller.

```json
{
  "area": "Gulberg III",
  "event": {
    "id": "uuid", "title": "Example evening", "verify": false, "status": "confirmed",
    "community": { "id": "uuid", "name": "Example Readers", "kind": "Book circle", "mark": null },
    "day": "2027-01-28", "area": "Gulberg III", "mine": "going",
    "starts_at": "...", "ends_at": "...", "cafe": { "id": "uuid", "name": "Example Café" },
    "hosting": false,
    "place": { "lat": 31.51, "lon": 74.34 }
  },
  "first_day": false
}
```

- `area`: the exact neighbourhood the person set, for their own screen. Null when none is set. Others read the group (`people.md`).
- `event`: the next one that is confirmed and not over, that the person is going to or that a community they are an organiser or co-host of holds. Null: there is none. It is an event as in `my_events` (`events-access.md`), and has more:
  - `hosting`: they are an organiser or co-host.
  - `place`: where the café is, for the walk. Only with `verify` false.
- **Who may know what** is `private.event_access`, as everywhere: an event the person may not see is not there, also when they have a place in it. Somebody who is not verified gets the day and the neighbourhood, with `verify` true: no café, no hour and `place` null.
- `first_day`: no card, visit, friend, event or community of their own yet (7.2).
- **Never keep `place` on the phone** as if current, nor an event past its end. The app takes the place out of its saved copy.
- A check-in and friends out now are left out of `my_home()` on purpose: they are never in a saved copy.
