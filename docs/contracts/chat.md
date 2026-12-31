# Contract: chat

The server half of the chat (D129, owner's direction of 23 Dec 2026, section 6). Migrations `20270101100000` to `20270101190000`, tests 120 to 124, edge function `chat-photo`. The chat screens build on "For the app", the hangouts server job on "For the hangouts job", the admin on "For the team".

There are two kinds of chat and no other way to write to anybody:

- `friends`: one to one, between two friends (`docs/contracts/friends.md`).
- `group`: of one hangout, made by the hangouts job.

Everything goes through functions. The tables are in the `private` schema and no client reads them. Every function of the app needs a signed-in person (`42501` otherwise). Being verified is not needed: a hangout lets only verified people in, so its group has only those.

The chat is not end-to-end encrypted. Never say or suggest that it is, anywhere.

## Refusals

An error. Decide by the code and by `details`, never by the message. Nothing was written.

| Code | `details` | Meaning |
|---|---|---|
| `P0002` | `not_found` | No such chat, message or photo, or not one the caller is in. Never says which. |
| `CF121` | `closed` | Nobody can write here any more: they are not friends now, or the hangout's chat is over. Load the chat again. |
| `CF122` | `minute`, `day`, `photos` | Too much at once. `hint` is the time from which it works again, as ISO text. |
| `CF123` | `deleted` | The message was deleted, so it takes no reply and no reaction. |
| `CF070` | `terms` | The terms for meeting people come first: `accept_meeting_terms`, as before a photo on the page. |
| `CF071` | `suspended` | The team suspended this person. They can read and not write. |
| `CF073` | `words` | The text has a word the team does not allow. The server does not say which one, and the app should not guess. |
| `CF100` | `banned` | As everywhere. |
| `22023` | `text`, `photo`, `reply`, `reaction`, `client_id`, `yourself`, `reason`, `note`, `title`, `closes_at` | A value the app should not have sent. |

A message that was refused stays on the phone as not sent. Send it again after the reason is gone, with the same client id.

## For the app

### A chat

```json
{
  "id": "uuid", "kind": "friends", "state": "open",
  "title": null, "hangout_id": null, "closes_at": null,
  "person": { "id": "uuid", "name": "Example", "initials": "EP", "photo": null, "picture": null },
  "count": 2, "muted": false, "unread": 3, "rev": 41, "at": "2027-01-02T10:00:00+00:00",
  "people": [{ "id": "uuid", "name": "Example", "initials": "EP", "photo": null, "picture": null, "here": true, "from": 0, "delivered": 41, "read": 38 }]
}
```

- `state`: `open`, or `closed`: it can be read and not written in. A group is closed once `closes_at` has passed; look at the clock too, nothing is sent at that moment.
- `person`: the friend, for `friends`. **Null when they deleted their account**: write "Deleted account". `title`, `hangout_id` and `closes_at` are for `group`.
- `count`: how many people are in it now, the caller too.
- `unread`: at most 100. Show 100 as "99+".
- `people` is not in `my_chats`. It has everybody who is or was in the chat, the caller too, but not somebody either of the two blocked. `here`: still in it. Names of messages come from here.
- `delivered` and `read` are places in the chat: everything up to that `seq` reached their phone, or was read. `read` is null when either of the two has "read" switched off.

**Ticks of an own message**, from the others in `people` with `here` true and `from` below its `seq`: read when `read` is at least `seq` for all of them, delivered when `delivered` is, otherwise sent.

### A message

```json
{
  "id": "uuid", "client_id": "uuid", "seq": 40, "rev": 41, "at": "2027-01-02T10:00:00+00:00",
  "from": "uuid", "mine": true, "state": "ok", "text": "See you at six",
  "photo": { "id": "uuid", "state": "ok", "path": "<person id>/<file id>.jpg", "width": 1200, "height": 1600 },
  "reply": { "id": "uuid", "state": "ok", "from": "uuid", "text": "Where do we meet", "photo": false },
  "reactions": [{ "reaction": "heart", "count": 2, "mine": true, "people": ["uuid", "uuid"] }]
}
```

- Order messages by `seq`, never by time. Two phones that send at once get two places, the same on every phone. There are gaps.
- `rev` goes up when the message changes. Of two copies keep the one with the higher `rev`, and of two with the same `rev` the one that came last.
- `client_id` only on the caller's own.
- `state`: `ok`, `deleted` (its writer deleted it for everyone) or `removed` (the Commotion team did). In both cases `text` is empty and `photo` and `reply` are null. Draw one quiet line.
- `photo` is null when there is none. Its `state` is `ok`, `hidden` (somebody reported it, and the team has not dismissed the report; never on the caller's own) or `gone` (kept for older apps: a message of somebody who deleted their account does not come at all). `path` is only there for `ok`.
- `reply` is null when it is not an answer. Its `state` is `ok` or `unavailable`, with nothing else in it, when that message is deleted or not for the caller to see, or its writer deleted their account. `text` is cut at 120 characters.
- `reaction` is one of `heart`, `like`, `laugh`, `wow`, `sad`, `thanks`. Draw them as icons of the set, not as emoji. One per person and message.

### Reading

| Function | Gives |
|---|---|
| `my_chats()` | `{"unread", "show_read", "chats": [chat + "last"]}`, the last active first. `last` is the last message the caller can see, or null. `unread` is the total, without muted chats. A friend is in the list once there is a message. |
| `friend_chat(p_person_id uuid)` | The chat with a friend, made if there was none. Use it for "Message" on a friend's page or row. With somebody who is no friend any more it gives the closed chat, if there was one. |
| `chat_page(p_chat_id uuid, p_before bigint default null, p_limit integer default 50)` | `{"chat", "messages", "more"}`. The newest messages, or those before the `seq` given, at most 100, the newest first. `more`: there are older ones. |
| `chat_changes(p_chat_id uuid, p_since bigint)` | `{"chat", "messages", "reload"}`: every message that is new or changed since that `rev`, by `seq`. A photo that was reported comes again each time while it is hidden, and for 7 days after the report was dismissed, with its `rev` as it was. `reload` true: too much happened, or somebody in the chat deleted their account or came back. Call `chat_page` and start again with nothing of what the phone kept. |

Remember the `rev` of the last `chat` you got for each chat, and pass it as `p_since`.

Reading marks everything as delivered, in all chats for `my_chats` and in one for the others. Call `my_chats()` when the app opens.

### Writing

| Function | |
|---|---|
| `send_chat_message(p_chat_id uuid, p_client_id uuid, p_text text default '', p_photo_id uuid default null, p_reply_to uuid default null)` | The message. Text of 1 to 2,000 characters, a photo, or both. |
| `react_to_chat_message(p_message_id uuid, p_reaction text)` | The message. Another reaction takes the place of the first, null takes it back. |
| `delete_chat_message(p_message_id uuid, p_everyone boolean)` | Nothing. False: for the caller only, any message. True: for everyone, the caller's own only, at any time. |
| `clear_chat(p_chat_id uuid)` | Nothing. "Delete chat": all messages so far, for the caller only. A chat with a friend leaves the list until somebody writes again. |
| `mark_chat_read(p_chat_id uuid, p_seq bigint)` | The total of unread messages. Call it with the `seq` of the newest message on screen. |
| `mute_chat(p_chat_id uuid, p_muted boolean)` | Nothing. No pushes, and not in the total. |
| `set_show_read(p_on boolean)` | Nothing. Off: nobody sees what the caller has read, and the caller does not see what others have read. |
| `chat_typing(p_chat_id uuid)` | Nothing. Call it while the person types, at most every 3 seconds; more is ignored. Never raises for a closed chat. |
| `set_chat_open(p_chat_id uuid, p_open boolean)` | Nothing. True when the chat comes on screen and every 30 seconds while it is there, false when it leaves the screen or the app goes to the background. No push comes for a chat that is open; it counts for 45 seconds. |

**Sending is safe to repeat.** Make a new uuid for each message, `p_client_id`, and save it with the text before sending. After a lost connection send the same again: it is saved once and the answer is the same message. Send one at a time in each chat, so that the order is the one they were written in.

**Limits:** 30 messages a minute and 1,000 a day, 60 reactions a minute, 60 photos a day, for each person over all chats.

Links and phone numbers are allowed in a message.

### Live

One private channel for each person, whatever the number of chats:

```ts
supabase.channel(`chat:${userId}`, { config: { private: true } })
  .on('broadcast', { event: 'chat' }, ({ payload }) => ...)
  .subscribe();
```

| `payload.what` | Also in it | Do |
|---|---|---|
| `messages` | `chat_id`, `rev` | `chat_changes(chat_id, <last rev>)`, also when `rev` is one the phone has. For a chat that is not on screen `my_chats()` is enough. |
| `seen` | `chat_id`, `person_id`, `delivered`, `read` | Move the ticks. No call is needed. `read` can be null. |
| `typing` | `chat_id`, `person_id` | Show it for 5 seconds, or until a message of theirs comes. |
| `chat` | `chat_id` | The chat itself changed: it closed, opened again, the caller was added or removed, or somebody in it is blocked. Forget what the phone has of it, then `chat_page`. `P0002`: take it off the list. |

- **There is never any text in it.** It says that something happened; the text comes from a function that checks again who asks.
- Something can get lost. Call `chat_changes` for the chat on screen, or `my_chats()`, each time the channel says `SUBSCRIBED`, when the app comes back to the foreground, and when the last read of what is on screen was 30 seconds ago.
- Only be connected while the app is in the foreground, and leave the channel on signing out. Each phone that is connected is one of the 200 of the free plan.
- A client cannot send on the channel, only listen.

### Photos

One photo in a message. The client never writes to the bucket: `POST` the file to the edge function `chat-photo`, then send the message with the id it gives.

- Before the upload make it a JPEG of at most 2,048 pixels on the long side (`expo-image-manipulator`), also from HEIC and PNG. The function takes JPEG only, at most 5 MB.
- `POST <project>/functions/v1/chat-photo`, header `Authorization: Bearer <the person's token>`, `Content-Type: image/jpeg`, the file as the body.
- 200: `{"id", "width", "height"}`. Otherwise `{"error", "code", "details", "hint"}`: 401 not signed in, 413 too big, 415 not a JPEG, 400 with a refusal from the table above, 500 try again.
- **The function takes the hidden details out** (where and when the photo was taken, the phone, a small copy, notes, a clip behind the picture) and keeps only the picture, its colours and which way up it is. Nothing else can put a file in the bucket, so no photo is ever there with its details in, whatever the app does.
- A photo that is not sent within a day is deleted.

To show one: `supabase.storage.from('chat-photos').createSignedUrls(paths, 60)`. A policy checks who asks each time a link is made; keep it at 60 seconds. Nobody can list a folder. No link is made once the message is deleted, or the photo hidden.

On the phone a photo that was opened stays as a file, in a folder for its chat, and is downloaded once. It goes when the message or the photo is deleted, hidden or removed, when the chat closes or is no longer in `my_chats` (once it is off the screen), and at sign-out. People's pictures are never kept on the phone (`docs/contracts/native.md`, "Pictures from a link").

### Reporting

| Function | |
|---|---|
| `report_chat_message(p_message_id uuid, p_reason text, p_note text default '')` | `{"id", "status", "answer_by"}`. The reasons are those of `report_person` (`docs/contracts/people.md`). Also for a photo, for a message deleted in the last 7 days, and in a chat that closed. |
| `report_person(...)` | As before, for a friend or somebody the caller blocked. |

Say before sending: "The Commotion team will see this message and up to 5 before and after it." A photo is hidden after one report for everyone but the person who sent it, and shows again only when the team dismisses the report. The words of a message are never hidden by a report, only when the team removes it. **They see no difference:** they still open it, nothing comes over the line and no `rev` moves, because in a chat of two it would tell them who reported it. If the team removes it they are told the reason, never who reported it. Offer the report before the block: a blocked friend's chat does not open any more.

### Pushes

A push of the kind `message`, channel `messages`, with no row in the list of 7.8. Title: the friend's first name or the hangout's title. Body: "1 new message", "3 new messages". Never any text. Target `{"screen": "chat", "chatId": "uuid"}`. One line per chat on the phone, and at most one push in 30 seconds for each chat. None while muted, while the chat is open, or from somebody the person hid. The kind and its screen have to be added in the app (`docs/contracts/pushes.md`, "A new kind").

`my_badge_count()` now has the unread messages in it.

## How a chat ends

- **Removing a friend** closes the chat for both at once. Both can still read it, and delete it for themselves. Nobody can write, whatever the app thinks: each message looks up the friendship itself.
- **Blocking** also takes it out of sight for both. After unblocking it is there again, closed.
- **Friends again:** the same chat opens again, with its old messages. Only scanning a new code does that.
- **In a group,** two people who blocked each other both stay. Neither sees the other's messages, reactions, name or typing, old or new, and an answer to such a message shows it as unavailable. The others see everything. `count` does not change.
- **A group** closes 24 hours after the hangout starts, can be read for 30 days more and is then deleted for good.
- **Removed from a group, or left:** the chat is gone for that person at once. What they wrote stays for the others.
- **Deleting an account** (`20270111100000_deleted_chats.sql`): everything they wrote is out of sight at once, for everybody else in the chat: messages, photos, reactions, and the quote in an answer (`unavailable`). It is not in `last` and not in the unread count either. One to one, the chat is closed, `person` is null, and the other keeps their own messages; if they wrote nothing the chat leaves the list. A group whose hangout they started is called "A hangout". A phone that was off meanwhile gets `reload`. The team still opens a report that was made, and a message can still be reported by its id. Restoring the account within the 30 days brings all of it back as it was. After them the messages are deleted for good.

## What is kept

| | |
|---|---|
| Deleted for everyone, or removed by the team | Out of sight at once. Kept for 7 days so that a report of it can be judged, then the text and the photo are gone for good. |
| Deleted for one person | Stays for the others. When everybody deleted it, it goes for good the next night. |
| The copy in a report | Until 30 days after the answer. |
| A group | 30 days after it closed. |
| One to one | Until it is deleted, or the account is. |

## For the hangouts job

Private functions: call them from a `security definer` function owned by `postgres`. They check nothing about who asks.

| Function | |
|---|---|
| `private.open_group_chat(p_hangout_id uuid, p_title text, p_closes_at timestamptz) returns uuid` | Makes the chat, with nobody in it. The same hangout again gives the same chat. The title has 1 to 80 characters. Pass the start plus 24 hours. |
| `private.set_group_chat(p_chat_id uuid, p_title text, p_closes_at timestamptz) returns void` | When the title or the time changes. A time that has passed closes it now, for a hangout that was cancelled. |
| `private.join_group_chat(p_chat_id uuid, p_person uuid) returns void` | The starter when it is made, others when they are accepted. They see what is written from then on. Doing it twice changes nothing. |
| `private.leave_group_chat(p_chat_id uuid, p_person uuid) returns void` | Left, or removed by the starter. It stops for them in the same transaction. |

- `private.chats.hangout_id` has no foreign key yet. Add one to your table, `on delete cascade`, if hangouts are ever deleted.
- Nothing else is needed for messages, photos, pushes and reports.
- Somebody who deletes their account leaves every group by themselves. A person who is suspended stays and cannot write; whether they leave the hangout is for that job. So is a ban.
- `private.hangout_tie`: two people in one hangout are `together` there, so pages open from the chat without anything here.

## For the data export

`private.my_chat_data(p_user uuid) returns jsonb`: `{"show_read", "chats": [{"kind", "with", "since", "muted", "messages": [{"at", "text", "photo"}]}], "reactions": [{"at", "reaction"}]}`. Only what the person wrote, never what others wrote. For `my_data()`, as `chat`.

## For the team

`42501` for anybody else.

The team can read a reported message and what was copied with it, and no other. There is no function, view or page that opens a chat. Do not build one.

| Function | |
|---|---|
| `team_people_reports()` | As before. An entry of the kind `message` has the message's id as `thing` and in each `snapshot` `{"name", "chat": "friends" or "group", "photo": true or false}`. **The text is not in it.** |
| `team_open_chat_report(p_report_id uuid)` | The copy: `{"id", "reason", "note", "status", "messages": [{"reported", "from", "at", "text", "photo", "state"}], "opened": [{"by", "at"}]}`. Up to 5 messages before and 5 after, as they were at the moment of the report. **Each call is logged**, with who and when, and `opened` has them all. `from` is `{"id", "name"}` or null. `P0002` once the copy is gone. |
| `team_remove_chat_message(p_message_id uuid, p_reason text, p_report_ids uuid[] default '{}')` | Takes a reported message away from everybody, answers its reports with `message_removed` and tells its writer the reason. `P0002` for a message nobody reported, `55000 removed`. |
| `team_dismiss_people_reports`, `team_suspend_person`, `team_ban_person` | As before. **Only a dismissal shows a hidden photo again.** After a suspension or a ban it stays hidden for everyone but the person who sent it, for good, also when the suspension or the ban is lifted. |

A photo in the copy opens with `createSignedUrls` on `chat-photos`, only for whoever opened that report, and only while the copy is there. `photo` is `{"path", "width", "height"}` or null.

## Why it is built this way

**One line for each person, sent by the database, with no text in it.** Supabase has two ways:

- *Database changes* runs the row policies again for every listener and every change, needs the tables open to clients, and sends the row itself. Supabase advises against it as numbers grow.
- *Broadcast from the database* sends what a function decides, to whom it decides. That is what this uses.

The usual form is one channel per chat, with a policy that lets members in. Supabase checks that policy when a phone joins and then not again until its token is renewed, up to an hour later. Somebody who was removed or blocked would go on listening. With one channel per person the policy is simple, only you hear your own line, and the server looks up at every message who is in the chat now. A person who is out gets nothing from that moment.

What goes over the line is kept by Supabase for three days, so it has no text: otherwise a deleted message would live on there.

**The free plan:** 200 phones connected at once and 2 million messages a month. A line costs 1 when the server sends and 1 when a phone gets it.

| | One to one | Group of 9 |
|---|---|---|
| A new message | 2 | 16 |
| Delivered and read, to its writer | 2 to 4 | 16 to 32 |
| Typing | about 4 | about 16 |
| **A message, all phones on** | **about 10** | **about 55** |

2 million is about 200,000 one to one messages, or 36,000 group messages, a month. A pilot with 300 people who each write 60 messages to friends a month, and 100 hangouts with 60 messages each, uses about 180,000 plus 330,000: a quarter of it. The 200 connections come first: that is 200 people with the app open in the same minute, about 4,000 to 6,000 people who use it in a week. Past that the Pro plan has 500 connections and 5 million messages.

When Realtime is over its limit or away, messages are still saved, pushes still go and the app gets everything at its next call.
