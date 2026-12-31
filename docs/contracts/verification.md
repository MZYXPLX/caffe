# Contract: verifying people

The server half of the owner's direction of 23 Dec 2026, section 4. Migrations `20261229100000` to `20261229140000`, tests 100 to 103. The app's screens build on "For the app", events and hangouts on "For the other jobs", the admin page and the clean-up on the last parts.

A person gives a profile picture and a short live video, once. A reviewer compares the two and approves, or declines with a reason. The video is deleted after the decision. The tables are in the `private` schema and no client reads them. Every function of the app needs a signed-in person (`42501` otherwise) and returns JSON unless it says nothing.

## What verified means

| Function | Exactly |
|---|---|
| `private.is_verified(p_user uuid) returns boolean` | The person has an account now, they are not banned (`auth.users.banned_until`, which a ban by the team sets too, `docs/contracts/erase-and-ban.md`), and a request of theirs was approved. It stays true while a new picture waits, and when a new picture is declined. False for null, for a person who left, and for the empty accounts that hold the visits of people who left. |
| `private.is_verified_woman(p_user uuid) returns boolean` | `is_verified`, and the reviewer said yes to "Is this person a woman?" on the approved request that is in use. What the person said themselves is not enough. |

- **These two are the only way to ask.** No other job reads `private.verification_tries`, `my_verification` or anything else here to decide who may do what.
- A suspension (`private.is_suspended`, `docs/contracts/people.md`) is a different thing and does not change the answer. A job that has to look at both asks both.
- Approval does not run out. The team can take it back or correct "woman": `docs/contracts/events-access.md`, "For the team".

## For the other jobs

| Function | |
|---|---|
| `private.is_verified(uuid)`, `private.is_verified_woman(uuid)` | As above. |
| `private.require_verified(p_user uuid)` | Returns nothing. Raises `CF164 verify` for a person who is not verified. Before a place at an event, a request to join, starting an event or a hangout. The app answers it with the screen "Verify it's you". |
| `private.profile_picture(p_viewer uuid, p_person uuid) returns text` | The path of the person's approved picture in the bucket `verification-pictures`, or null: none, the person left, or the viewer may not see it (`people.md`, "The picture"). Your own always. **Give the path only to somebody your job lets see this person:** whoever is signed in and has the path can make a link to the file until the picture changes. |

For women-only events and hangouts, ask `is_verified_woman` and leave the thing out, or answer as if it is not available. Do not raise `CF164`: it would say why.

## Refusals

A refusal is an error. Decide by the code and by `details`, which holds the word, never by the message.

| Code | `details` | Meaning |
|---|---|---|
| `CF160` | `waiting` | A request is waiting for its answer. A new one can start after that. |
| `CF161` | `limit` | Too many tries. `my_verification()` gives `again_at`. |
| `CF162` | `expired` | The turns ran out, were used, or a newer try took their place. Start again with new turns. |
| `CF163` | `no_video`, `no_picture` | This file was not uploaded. |
| `CF164` | `verify` | Not verified. Only from `private.require_verified`. |
| `CF071` | `suspended` | The team suspended this person. |
| `22023` | `woman`, `seconds`, `step`, `reason`, `note`, `state` | A value that should not have been sent. |
| `P0002` | `not_found` | No such try, or not the caller's. |
| `55000` | `answered`, `no_video` | For reviewers: somebody answered it in the meantime; the video or the picture is missing. |
| `42501` | | Not signed in, banned, or not a reviewer. |

## For the app

### `my_verification()`

What the person may know about themselves. Never show it from a saved copy as if it were current.

```json
{
  "verified": false,
  "woman": false,
  "state": "declined",
  "says_woman": true,
  "sent_at": "2026-12-29T09:00:00+00:00",
  "declined": { "reason": "turns", "text": "The turns do not match what was asked", "note": "", "at": "2026-12-29T09:40:00+00:00" },
  "picture": null,
  "new_picture": null,
  "can_start": true,
  "blocked_by": null,
  "again_at": null,
  "answer_hours": { "from": "12:00", "to": "22:00" }
}
```

- `verified` says whether they get in. `state` says how the last request stands: `not_started`, `waiting`, `approved` or `declined`. A verified person who sent a new picture has `verified` true and `state` `waiting`; when it is declined, `verified` true and `state` `declined`.
- `woman` is `is_verified_woman`: true only once a reviewer confirmed it. `says_woman` is what the person said last, null before a first request. Both are private: show them to nobody else.
- `declined` is null in any other state. Show `text`, and `note` under it when it is not empty: the reviewer wrote it for this person.
- `picture` is the path of the approved picture, or of its small copy ("The small copy" below), `new_picture` the picture that waits. Both in the bucket `verification-pictures`.
- `can_start` false: `blocked_by` is `waiting`, `limit` (with `again_at`) or `suspended`.
- `answer_hours`: when requests are looked at, every day, in Lahore.

### A try, step by step

1. **`start_verification()`** gives the turns. Call it when the person taps "Start" and has a picture ready, just before the camera opens: the clock runs from here. It closes an earlier try that was not sent.

   ```json
   {
     "id": "uuid",
     "turns": ["straight", "right", "left"],
     "expires_at": "2026-12-29T09:15:00+00:00",
     "video": { "bucket": "verification-videos", "path": "<person>/<try>/video", "max_bytes": 20971520, "types": ["video/mp4", "video/quicktime"], "min_seconds": 2, "max_seconds": 20 },
     "picture": { "bucket": "verification-pictures", "path": "<person>/<try>/picture", "small": "<person>/<try>/small", "max_bytes": 5242880, "types": ["image/jpeg", "image/png", "image/webp"] }
   }
   ```

   `turns` is `straight` first, then `left` and `right` in an order the server picks for each try. `left` is the person's own left. Show them one at a time, in this order. Never make up an order or use one again. Refusals: `CF160`, `CF161`, `CF071`.

2. **Record** in the app, live. The gallery is not offered for the video. Stop at `max_seconds`. Record **without sound**, so no microphone permission is asked for. Record at 480p and in H.264 on both platforms (on iPhone `codec: 'avc1'`), so every browser plays it and it stays far under the limit. Do not mirror the file (the preview may be mirrored): the reviewer is told that the person's left is on the right side of the video.

3. **Upload** both files, and the small copy of the picture ("The small copy" below), to exactly these paths, with the right `contentType` and without `upsert`: `supabase.storage.from(video.bucket).upload(video.path, file, { contentType: 'video/mp4' })`. There is no file ending in the path. Each path takes one file, once, while the try is open: an upload that broke off can be sent again, a finished one cannot be replaced, so let the person look at the picture and the recording before the upload. `403` from storage means the try is no longer open. Nobody can read, list or delete a video, not even the person.

4. **`send_verification(p_try_id uuid, p_woman boolean, p_seconds numeric)`** sends the request and returns `my_verification()`. `p_woman`: the person's answer to whether they are a woman, and one of the two has to be chosen (`22023 woman`). `p_seconds`: how long the recording is, 2 to 20 (`22023 seconds`). Refusals: `CF162`, `CF163`, `CF071`, `P0002`. Sending the same try twice is safe: after a lost answer the second call says how it stands.

A change of picture is the same four steps. The approved picture stays in use, and the person stays verified, until the new one is approved.

### Limits

- 15 minutes from the turns to the request. After that the try is over and its files are deleted.
- One request waiting at a time, 3 requests in 24 hours, 10 starts in 24 hours.
- A person whom the team suspended or sign-in banned cannot start or send.

### `count_verification_step(p_step text)`

Nothing back. Call it with `seen` when the screen "Verify it's you" comes up, and `not_now` when "Not now" is tapped. Once for each time it opens, not for each redraw. Started and finished are counted by the server. Only a number for the day is kept, never who. One person counts up to 20 times a day for each of the two: more is not refused and not counted, and that counter goes after two days. `22023 step`.

### Notices

The answer comes as a notification of the kind `community` with the target `{"screen": "verification"}`. The push for it says only "A message from the Commotion team". The app has no such screen yet: the app job adds it to `NoticeTarget`. A notice for a reviewer has no target, because the page is in the admin.

### Tests and previews

On a test database only (`private.test_database`), `test_set_my_verification(p_state text, p_woman boolean default false)` puts the signed-in person in a state, with no picture and no video, and returns `my_verification()`. `p_state` is `not_started`, `waiting`, `approved` or `declined`. Anywhere else it refuses with `42501`.

## For the team (the admin)

A reviewer is not the same as an admin. The team gives the role in the SQL editor (`supabase/README.md`), each with a `scope`: `all`, `women` (only people who say they are a woman) or `others`, and takes it away on the admin's Team page (`team_remove_reviewer`, `docs/contracts/sign-in.md`). A reviewer sees, and is told about, only what is in their scope.

| Function | Who | |
|---|---|---|
| `is_verification_reviewer()` | signed in | true or false. |
| `verification_numbers()` | reviewer or admin | `{"waiting", "oldest_at", "days": [{"day", "seen", "started", "finished", "not_now"}], "not_deleted": [{"id", "kind", "since", "tries", "last_error", "late"}]}`. The last 14 days, the newest first. No people in it. `late`: not deleted after an hour. |
| `verification_queue(p_woman boolean default null)` | reviewer | `{"scope", "waiting": [{"id", "name", "sent_at", "says_woman", "new_picture", "earlier", "video_there"}]}`, the oldest first. `p_woman` true or false keeps only those who said yes or no. `earlier`: how many requests they sent before. |
| `verification_request(p_try_id uuid)` | reviewer | One request, see below. |
| `open_verification_video(p_try_id uuid)` | reviewer | Writes down who looked and when, and gives `{"bucket", "path"}`. Storage makes a link for that reviewer only in the two minutes after this call. `55000 no_video`. |
| `decide_verification(p_try_id uuid, p_approve boolean, p_woman boolean default null, p_reason text default null, p_note text default '')` | reviewer | Approve needs `p_woman`, decline needs `p_reason`, and `p_note` too when the reason is `other`. Returns `{"state", "delete": [{"id", "bucket", "path"}]}`: the files to delete now. `55000 answered`, `55000 no_video`. |
| `verification_files_to_delete()` | reviewer or admin | `[{"id", "bucket", "path"}]`: every file that has to go and is still there. |
| `verification_files_checked(p_ids bigint[], p_error text default null)` | reviewer or admin | Call it after trying. The server looks for itself whether each file is gone, and gives how many are still there. |

**Nobody answers their own request while another reviewer can** (`20270220120000_own_verification.sql`, test 372). It is not in their queue and they get no notice of it; `verification_request`, `open_verification_video` and `decide_verification` answer `CF241 own`. Another reviewer is one who is not banned and whose scope has this request. When there is none, the only reviewer answers their own, with `p_woman` as they sent it once somebody else could answer the other kind. `own` in `earlier`, in `changes` and in `verification_people` says that an approval or an answer was given by the person themselves, and the team's page says so.

`verification_request`:

```json
{
  "id": "uuid",
  "person": { "id": "uuid", "name": "Example Person", "initials": "EP", "since": "2026-12-01T08:00:00+00:00", "suspended": false },
  "sent_at": "2026-12-29T09:00:00+00:00",
  "says_woman": true,
  "turns": ["straight", "right", "left"],
  "seconds": 8.4,
  "video": { "there": true },
  "picture": { "path": "...", "small": "...", "there": true },
  "picture_in_use": null,
  "views": [{ "by": "Example Reviewer", "at": "2026-12-29T09:30:00+00:00" }],
  "earlier": [{ "id": "uuid", "sent_at": "...", "state": "declined", "turns": ["straight", "left", "right"], "says_woman": true, "woman": null, "reason": "The turns do not match what was asked", "note": "", "decided_at": "...", "decided_by": "Example Reviewer", "own": false, "views": [] }],
  "reasons": [{ "key": "turns", "text": "The turns do not match what was asked" }]
}
```

`picture_in_use` is the approved picture when this is a change of picture. `state` in `earlier` is `approved` (in use), `replaced` (approved, and a newer one took its place) or `declined`. Earlier videos are gone, and so are the pictures that were declined or replaced.

The reasons are in `private.verification_reasons`: `face_not_clear`, `turns`, `picture_not_clear`, `not_the_same`, `video_broken`, `other`. The person reads the text and the note.

## Files, and that they really go

| Bucket | Takes | Who reads |
|---|---|---|
| `verification-videos` | mp4 and mov, 20 MB, one per try | A reviewer in whose scope it is, while the request waits, in the two minutes after `open_verification_video`. Nobody else, ever. |
| `verification-pictures` | jpeg, png and webp, 5 MB, a picture and its small copy per try | The person. A reviewer, while it waits or is in use. An approved picture: whoever may open the person's page at that moment, and the hosts of an event they have a place at (`people.md`, "The picture"). Knowing the path is not enough. |

- Nobody can list a folder, change a file, or make a signed upload link. The only files a reviewer or an admin can delete are the ones that have to go.
- **What has to go:** the video once a request is decided; the picture too when it is declined; the old picture once a new one is approved; everything of a try that ran out or was replaced; the video and an unapproved picture of an account that is deleted. The row for it is written in the same transaction, in `private.verification_deletions`.
- **Who deletes:** the database asks the storage service in the same transaction, over HTTP (`pg_net`) with `project_url` and `service_role_key` from the vault, the same two secrets and the same way as the erase of deleted accounts. The admin page also deletes right after a decision, so that a video goes even where the vault is not set up.
- **For certain:** a row leaves the list only when storage no longer has the file. The job `verification-cleanup` (`pg_cron`, every 10 minutes) asks again for what is still there. After an hour the reviewers get a notice, and the admin page shows each file with the last error and a button to try again.
- The job also looks through both buckets for files that belong to no open, waiting or approved try. A try that was abandoned part-way is gone within half an hour.

### When an account is deleted, and when it is erased

- **Deleted (archived):** the video and any picture that was not approved are asked away at once, in the transaction that deletes the account. The approved picture stays, readable by nobody, so that the account can be put back whole.
- **Erased for good, 30 days later:** nothing has to be called. Every file here is `<person>/<try>/video`, `<person>/<try>/picture` or `<person>/<try>/small`, in the person's own folder, so `private.erase_archive` finds it in any bucket. The job above would find the picture as well, because by then it belongs to nothing.
- The rows cascade from `public.users`, and are in the archive like every other table. No row that outlives the person says anything about them.
- `private.verification_data(p_user uuid) returns jsonb` is `verification` in `my_data()`: the person's requests, without files and without who decided.

### The small copy

A circle of 40 does not need 1,080 pixels, and pictures were nearly all of the app's traffic. So the phone makes a second copy of the picture, 216 pixels wide (about a tenth of the size), and sends it beside the picture (`20270221100000_small_pictures.sql`, test 380). Supabase could make it too, but only on the paid plan, for a price a picture, and with a request of its own for each link instead of one for a whole list.

- **Its name follows from the picture's:** `<person>/<try>/small` beside `<person>/<try>/picture`, once, while the try is open. The app sends the request also when the small copy did not arrive.
- **What answers give:** every `picture` of a person in an answer (rows, chats, hangouts, notices, pages, `my_verification`) is the path of the small copy where it had arrived when the request was sent, and else of the picture, as for every picture from before 31 Dec 2026. The app shows circles from that path as it is. Where it shows somebody large it shows the small copy at once and asks for a link to the full one: the same path with `picture` in place of `small` (`fullOf` in `app/src/lib/pictures.ts`).
- **It has no life of its own.** Who may read it is answered for its picture, by the same lines of the same function. It goes when the picture goes: declined, replaced, taken back, never sent, the account deleted before an approval, and at the erase, where it is in the person's folder.
- **The reviewer sees both,** because the phone makes it: somebody who changed the app could send another picture as the small copy, and that is the one everybody sees. One that arrives after the request is never shown. A provider in place of the reviewer has to look at both, or make the small copy itself.

## Where an outside provider plugs in

Two functions, and nothing else has to change:

- **In:** `private.verification_sent(p_try uuid)` runs in the transaction that sends a request. Now it tells the reviewers. A provider job replaces it, with `create or replace`, to hand the request on.
- **Out:** `private.record_verification(p_try uuid, p_approve boolean, p_woman boolean, p_reason text, p_note text, p_checker text, p_by uuid)` is the only place where a request becomes approved or declined. `decide_verification` is the door for a person, with `p_checker` `team`. A provider's edge function gets a door of its own for the service role, with its own name as `p_checker`. Verified, the picture in use, the deletion of the video, the notice and the history all follow from it.

The turns are written with the try, so a provider that asks for others needs only the check on `verification_tries.turns` changed.

## Not built, and known limits

- The server cannot tell how long a video is, whether it was recorded live or in which order the person turned. It keeps what the app says about the length, and the reviewer judges the rest. There are only two orders, so an old recording has the right one half of the time.
- `seen` and `not_now` count screens, not people, because nothing personal is kept.
