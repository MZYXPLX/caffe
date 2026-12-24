# Contract: the person page and keeping people safe

The server half of the person page (boards 7.12 to 7.32) and of blocking and reporting (7.20, 7.21, 21.19, 21.20), by D98, D114 and D117. Migrations `20261225200000` to `20261225230000`, tests 60 to 62. The app helpers build on "For the app", the hangouts server job on "For the hangouts job".

Everything here goes through functions. The tables are in the `private` schema and no client reads them. Every function of the app needs a signed-in person (`42501` otherwise) and returns JSON unless it says nothing.

Friends can open each other's page (`docs/contracts/friends.md`). Until hangouts exist nobody else can: `person_page` gives `unavailable` for every other person.

## Refusals

A refusal is an error. Decide by the code and by `details`, which holds the word, never by the message.

| Code | `details` | Meaning |
|---|---|---|
| `CF070` | `terms` | The terms for meeting people are not accepted yet. Show them, call `accept_meeting_terms`, try again. |
| `CF071` | `suspended` | The team suspended this person from hangouts, photos and messages. |
| `CF072` | `six_photos` or `three_prompts` | The page is full. |
| `CF073` | `words` | The text has a word the team does not allow. The app does not know which one. |
| `CF074` | `contact` | "Leave out phone numbers and links" (7.25). |
| `CF075` | `no_file` | No photo was uploaded at this path. |
| `CF122` | `day` | Too much in 24 hours: 50 reports, 100 blocks or 100 hides. `hint` has the time from which it works again. |
| `22023` | `path`, `answer`, `prompt`, `visibility`, `reason`, `note`, `version`, `adult`, `yourself`, `reports` | A value the app should not have sent. |
| `P0002` | `not_found` | No such person, photo or prompt, or not one the caller may act on. Never says which. |
| `55000` | `changed`, `removed`, `already_suspended`, `not_suspended` | Something changed in the meantime. Load again. |

## For the app

### `person_page(p_person_id uuid)`

Somebody's page as the caller may see it. `state` says which board to show.

| `state` | Board | What else is in it |
|---|---|---|
| `open` | 7.12 to 7.16, 7.22, 7.27 | Everything below |
| `private` | 7.18 | `name`, `initials` |
| `left` | 7.19 | nothing |
| `unavailable` | "does not open" | nothing. The caller hid or blocked them, they hid or blocked the caller, or the two share no hangout. It never says which. |

```json
{
  "state": "open",
  "you": false,
  "name": "Example Person",
  "initials": "EP",
  "scanned": true,
  "area": "Model Town",
  "city": "Lahore",
  "photos": [{ "id": "uuid", "path": "<person id>/<file id>.jpg" }],
  "prompts": [{ "key": "usual_order", "prompt": "My usual order", "answer": "Flat white" }],
  "communities": [{ "id": "uuid", "name": "Example Readers", "kind": "Book circle" }],
  "shared": [{ "id": "uuid", "name": "Example Readers" }],
  "season": { "xp": 120, "rank": 14 },
  "since": "2026-06",
  "cafe_visits": 14,
  "hangouts": 0
}
```

- `you`: this is the caller's own page, as others see it (7.22). It opens whatever `visibility` is, and `shared` is then empty.
- `scanned`: the white tick. A barista scanned their code at a café or an event, once is enough. A visit added by phone number, or taken back, does not count.
- `area` and `city` are null together when no home neighbourhood is set.
- `photos`: in order, the first is the main one. Empty: show the initials (7.14).
- `prompts`: in order.
- `communities`: only when the person shows their name in communities (12.9). `shared`: those both are in, and both show their name.
- `season` is null when the person hides from the leaderboard: leave both chips out. `rank` null: "Not ranked yet".
- `since` is a month, `YYYY-MM`.
- `cafe_visits`: barista scans at cafés and events.
- There is never a phone number, age, card or reward, and no exact join date.

### `my_page()`

What Edit your page needs (7.23 to 7.28).

```json
{
  "visibility": "everyone",
  "photos": [{ "id": "uuid", "path": "..." }],
  "prompts": [{ "key": "reading", "prompt": "I am reading", "answer": "..." }],
  "choices": [{ "key": "usual_order", "prompt": "My usual order", "answered": false }],
  "area": null,
  "communities": [{ "id": "uuid", "name": "Example Readers", "kind": "Book circle", "shown": false }],
  "limits": { "photos": 6, "prompts": 3, "answer": 80 }
}
```

- `choices` is the list on 7.24, in its order. The team can change it.
- `communities` is every one they are in. Showing the name is one answer for all of them, `users.show_name`, so `shown` is the same on each.

### Changing the page

Each saves at once and returns `my_page()` as it is afterwards.

| Function | Notes | Refusals |
|---|---|---|
| `set_page_visibility(p_visibility text)` | `everyone` (the default), `hangouts` (only people in your hangouts) or `private` (nobody). The boards draw the first two; the third is there if it is wanted. | `22023 visibility` |
| `add_page_photo(p_path text)` | After the upload. Goes last. For Undo within a minute of a removal, call it with the same path: the photo is back in its place. | `CF070`, `CF071`, `CF072`, `CF075`, `22023 path`, `55000 removed` (the team removed this one) |
| `order_page_photos(p_photo_ids uuid[])` | Every photo of the page once, in the new order. | `55000 changed` |
| `remove_page_photo(p_photo_id uuid)` | The file is kept, and nobody can read it any more. | `P0002` |
| `set_page_prompt(p_prompt text, p_answer text)` | `p_prompt` is the key. Adds or changes. Undo works as for a photo. One line, 1 to 80 characters. | `CF071`, `CF072`, `CF073`, `CF074`, `22023 prompt`, `22023 answer` |
| `remove_page_prompt(p_prompt text)` | | `P0002` |

### Photos

- The bucket is `person-photos`. It is private, takes jpeg, png and webp, and at most 5 MB a file.
- **Upload** with `supabase.storage.from('person-photos').upload('<own person id>/<new uuid>.jpg', ...)`, without `upsert`, then call `add_page_photo` with the same path. The end is `jpg`, `jpeg`, `png` or `webp`, in small letters. The upload is refused before the terms are accepted, while suspended, and after 30 files in a day. A file cannot be replaced or deleted by a client.
- **Reading** is checked by a policy on the file, with the same check as the page (`private.may_open_page`). The policy was chosen over links made by the server because it needs no edge function and no secret key, and there is one check and not two. The app may make a link with `createSignedUrls(paths, 60)`: the policy is checked when the link is made, and the link works until it runs out, so keep it at 60 seconds or less.
- Nobody can list a folder, not even their own. The paths come from `person_page` and `my_page`.
- A photo that two different people reported is left out for others. It shows again only when the team dismisses the reports. When the team suspends or bans its owner over a report on it, it stays left out for good, also after one report and after the suspension or the ban is lifted (`20270101160000_reported_photos.sql`). Its owner still sees it and is told nothing, because in a small hangout that would point at who reported it. When the team removes it, the owner gets a notice with the reason.

### Before the first hangout, photo or message

| Function | |
|---|---|
| `meeting_access()` | `{"terms": "2026-12-23", "suspended": null, "ask_photo": true}`. `terms`: the version to accept, null when there is nothing to accept. `suspended`: null, or `{"reason", "since"}`, the reason as the team wrote it. `ask_photo`: whether to show 7.28. |
| `accept_meeting_terms(p_version text, p_adult boolean)` | Nothing back. `p_adult` must be true: the person confirms they are 18 or over. The app sends true when they tap Accept, under the line that says so; there is no box. `22023 version` when the version is not the current one, `22023 adult`. |
| `mark_photo_asked()` | Nothing back. 7.28 was on their screen, whichever button they tapped; it never shows again. |

### Blocking and hiding

| Function | |
|---|---|
| `block_person(p_person_id uuid)` | The two see nothing of each other from now on: page, photos, reviews with the name, names in communities and events, and the name on the leaderboard. A café's score and all counts stay as they are. The other person is never told. |
| `unblock_person(p_person_id uuid)` | |
| `hide_person(p_person_id uuid)` | "Hide this person" (7.17): for the caller only, the same list as `hide_review_author`. The two cannot open each other's page. |
| `unhide_person(p_person_id uuid)` | |
| `my_blocked_people()` | `{"blocked": [{"id", "name", "initials", "since"}], "hidden": [...]}`, the newest first. `name` is the first name. |

The first four give nothing back. Doing one twice changes nothing. `P0002` for no such person, `22023 yourself`.

### Reporting

| Function | |
|---|---|
| `report_person(p_person_id uuid, p_reason text, p_note text default '')` | Also from a hangout or the chat, also when either blocked the other. |
| `report_page_photo(p_photo_id uuid, p_reason text, p_note text default '')` | A photo on a page the caller can open. |
| `report_community(p_community_id uuid, p_reason text, p_note text default '')` | Anybody signed in. Not one the team has hidden. |
| `report_event(p_event_id uuid, p_reason text, p_note text default '')` | Whoever `event_page` answers, so also somebody who is not verified. For everybody else it is `P0002 not_found`, the same as for an event that never was: the answer never says that there is one for women only. |

All return `{"id", "status": "open", "answer_by"}`. The team answers within 24 hours, and within 3 days for a community or an event. Reporting the same thing again while a report is open returns the first one; a photo the team decided to keep returns the answered report, with its `status`. `P0002` when the caller cannot see it, `22023 yourself`, `22023 reason`, `22023 note` over 300 characters.

The reasons, word for word: `Not their own photo`, `It is not a real plan to meet`, `Rude or hateful`, `Asks for money or sells something`, `Makes me feel unsafe`, `Something else`. 7.20 shows all but the second, 21.19 all but the first. For a community and an event (12.11): `Someone made me feel unsafe`, `Rude, hateful or threatening`, `Not what it says it is`, `Selling or spam`, `Something else`.

A report of a community or an event (`20270114110000_community_reports.sql`, test 172) hides nothing by itself, however many there are, and the organisers are told nothing. All reports here share one limit, 50 in 24 hours: `CF122` with `day`.

### The data export

`my_data()` also has `page` (visibility, photos with their paths, prompts), `blocked_people`, `people_reports` (the person's own), `meeting_terms` and `suspensions`. The parts of the later jobs are `friends` and `shared_punches` (`friends.md`), `verification` (`verification.md`), and `sign_ins`, `terms` and `review_terms` (`sign-in.md`).

## For the team (the admin)

`42501` for anybody else.

| Function | |
|---|---|
| `team_people_reports()` | `{"open", "answered", "suspended"}`, see below. |
| `team_dismiss_people_reports(p_report_ids uuid[])` | How many it answered. |
| `team_answer_community_reports(p_report_ids uuid[], p_answer text, p_note text default '')` | For reports of a community or an event. `p_answer` is `dismissed` or `actioned` (dealt with), as for a flag. The note has up to 300 characters and only the team reads it. How many it answered. Nobody is told, and nothing else follows: hiding a community is `team_hide_community`. `22023 answer`, `22023 note`, `P0002` for no such report, `55000 report_answered`. |
| `team_remove_page_photo(p_photo_id uuid, p_reason text, p_report_ids uuid[] default '{}')` | Hides it from everybody for good, keeps the row and the file, answers every open report on it and the ones given, and tells the owner the reason. `55000 removed`. |
| `team_clear_page_prompt(p_person_id uuid, p_prompt text, p_reason text, p_report_ids uuid[] default '{}')` | The same for an answer. The person can write a new one. |
| `team_suspend_person(p_person_id uuid, p_reason text, p_report_ids uuid[] default '{}')` | From hangouts, photos and messages. Their page stays. They are told the reason. `55000 already_suspended`. |
| `team_lift_suspension(p_person_id uuid)` | They are told. `55000 not_suspended`. |

A reason has 1 to 300 characters. The person reads it as written.

- `open`: one entry per thing: `{kind, thing, person: {id, name, suspended} or null, name, answer_by, overdue, unsafe, held, reports, page}`. Overdue first, then those with "Makes me feel unsafe" or "Someone made me feel unsafe", then the one due soonest. `kind` is `person`, `photo`, `hangout`, `message`, `payment`, `community` or `event`. `person` is null when they left, and always for a community or an event; `name` is what it was. `held`: two people reported the photo, so others do not see it. `reports`: `[{id, reason, note, created_at, answer_by, snapshot}]`. `page`: what is on their page now, `{photos: [{id, path, held}], prompts: [{key, prompt, answer}]}`, or null.
- `snapshot`: what was reported, as it was at that moment. For a person `{name, photos: [{id, path}], prompts}`, for a photo `{name, id, path}`. For a community `{name, community_id, about, whatsapp}`, for an event `{name, community, community_id, cafe, about, starts_at, women_only}`, where `name` is its title.
- `answered`: the last 50, `{id, kind, status, reason, name, note, answered_at, answered_by}`. `note` is the team's own, for a community or an event. `status` is `dismissed`, `actioned`, `photo_removed`, `prompt_cleared`, `suspended`, `banned`, `hangout_removed` or `message_removed`.
- `suspended`: who is now, `{person_id, name, reason, since, by}`.
- Who sent a report is not given, as with review reports.

The words the filter refuses are in `private.blocked_words`; `supabase/README.md` says how the team fills it.

Since `20270112100000_words_everywhere.sql` the same list and the same refusal, `CF073` `words`, cover every text that strangers read:

- a person's name in their own row (`public.users.display_name`). A refused name from Google or Apple is left empty instead (`sign-in.md`);
- `post_review` and `owner_reply_review`;
- `submit_community_request`, `edit_community_page`, `post_announcement`;
- `propose_event` (title, description, note to the café), `change_event`, `cancel_event`, and the reason in `owner_answer_event` and `counter_answer_event`;
- `set_event_price` (`p_refund_text`, not the account's name or the bank) and the note in `answer_payment`.

Text that is saved already stays, and is not looked at again when something beside it changes. Notes with a report and what the team writes are not looked at. The app says: "A word here is not allowed on Commotion. Change it and try again."

## For the hangouts job

Replace these two with `create or replace`, with the same arguments and `security definer`. Nothing else has to change for pages to open. `hangout_tie` already says `together` for two friends (`docs/contracts/friends.md`): keep that when you replace it.

| Function | Now | To become |
|---|---|---|
| `private.hangout_tie(p_viewer uuid, p_person uuid) returns text` | null for everybody | `together`: both going to the same hangout, the person asked to join the viewer's, or the person started one the viewer asked to join (7.18). `seen`: the viewer can tap the person in some other way, such as the starter or somebody going on a hangout page, or a name in a chat. null: neither. Do not look at blocks here. |
| `private.hangouts_been_to(p_person uuid) returns integer` | 0 | How many hangouts the person was going to when they started. |

`private.may_open_page(p_viewer uuid, p_person uuid) returns boolean` is the one check for a page and its photos. It asks `hangout_tie`, so **do not replace it**: it also holds the blocks, the hides, the switch and people who left.

| `visibility` | `seen` | `together` |
|---|---|---|
| `everyone` | opens | opens |
| `hangouts` | private | opens |
| `private` | private | private |

To use as they are:

| Function | |
|---|---|
| `private.require_meeting(p_user uuid)` | Before a hangout, a request to join or a message: raises `CF070` or `CF071`. |
| `private.blocked_between(a uuid, b uuid) returns boolean` | True when either blocked the other. Leave out hangouts, requests, people and messages with it. |
| `private.check_words(p_text text)` | Any text that strangers read: raises `CF073`. |
| `private.has_blocked_word(p_text text) returns boolean` | The same question without a refusal. |
| `private.check_contact(p_text text)` | Raises `CF074` for a phone number or a link. For prompts now; whether a message may have one is for that job. |
| `private.person_tag(p_viewer uuid, p_person uuid) returns jsonb` | A row or a name in the chat: `{"id", "name", "initials", "photo"}`. The first name, and the path of the main photo, or null when the viewer may not open the page. null for a person who left. |
| `private.write_people_report(p_kind text, p_thing text, p_person uuid, p_reason text, p_note text, p_snapshot jsonb) returns jsonb` | For the kinds `hangout` and `message`. `p_thing` is the id as text, `p_person` the starter or the writer. Check first that the caller sees the thing, and put its words and a `name` in the snapshot. |
| `private.answer_people_reports(p_ids uuid[], p_kind text, p_thing text, p_status text) returns integer` | Answers the given reports and every open one on the thing. For removing a hangout or a message: `hangout_removed`, `message_removed`. |

What happens to a hangout two people share when one blocks the other, or when somebody is suspended, is for that job: a trigger on `private.person_blocks` or `private.people_suspensions`.

New tables that point at a person need a foreign key that cascades or is set to null, or test 46 fails (D114).

## Known limits

- An account made new after a deletion starts clean: blocks and a suspension belong to the old one, which the team can still read in the archive for 30 days. A ban does not: `docs/contracts/erase-and-ban.md`.
- The server cannot tell whose face is on a photo or how old a person is.
