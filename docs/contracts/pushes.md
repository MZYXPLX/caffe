# Pushes: how to tell a person something

For any job that needs a notification: verification, walk-ins, paid events, friends, chat, hangouts. The tables and functions are in `supabase/migrations/20261228100000_push_outbox.sql` and `20261228110000_push_words.sql`, the sender in `supabase/functions/send-pushes`, the app's side in `app/src/lib/push.ts` and `app/src/components/Pushes.tsx`.

You never send a push yourself. In the transaction where the thing happens, call one of these three. All are private: only server functions can call them.

| Call | What it does |
|---|---|
| `private.tell(...)` | A row in the list of 7.8, and a push. Use it for nearly everything. |
| `private.tell_team(...)` | The same for everyone in `public.admins`. |
| `private.push_only(...)` | A push with no row in the list. For chat. |

## private.tell

```sql
perform private.tell(
  p_user_id,      -- uuid, who hears it
  p_kind,         -- text, a row of private.notice_kinds
  p_title,        -- text, the list's title
  p_body,         -- text, the list's line
  p_target,       -- jsonb, the screen it opens: {"screen": "event", "eventId": "..."}, or null
  p_key,          -- text, names the happening: 'walk_in:<event>:<person>'. The same key is never told twice.
  p_at,           -- timestamptz, when it happened, now() if left out. More than a day ago is not told.
  p_push_title,   -- text, what the push says instead of the title, or null
  p_push_body,    -- text, what the push says instead of the line, or null
  p_about);       -- uuid, the person it is about or from, or null
```

The first six are needed. Use names for the rest: `p_push_body => 'Open the app to read it.'`.

- **Locked screen.** Anyone can read a push over someone's shoulder. If the title or the line says where an event or a hangout is, repeats what a person wrote, or says anything about verification, payment or a suspension, give `p_push_title` or `p_push_body` without it. Keep it short: over 140 characters is cut. Words that never change can be a row in `private.push_words` instead, by the first part of the source key. An empty `p_push_title` means the list only: nothing is sent.
- **An event's title.** With an `eventId` in the target, a push that repeats the list has the title as somebody reads it who may not know the café (`events-access.md`, "What a title gives away"). Words you give for the push yourself are sent as they are, so give them `private.shown_title(event, 'locked')`.
- **The two about events that say a café**, to who may know it: `event_soon` ("Margin Notes at Juniper, 9 pm") and a café's answer to the hosts ("Juniper accepted October read", or that it did not answer). `private.event_notice_stands` looks again when they go out: with the place given back, the event cancelled, or the person no host or not verified any more, nothing is sent.
- **`p_about`.** When one of the two has hidden or blocked the other, nothing is written and nothing is sent. Leave it out where the person must hear it anyway, such as a host who has to answer.
- **Taking it back.** Delete the row from `public.notifications` by its `source_key`. A push that has not gone yet does not go.
- A push that was read in the app before it went does not go either, and somebody banned (`private.is_banned`) gets none.

`private.tell_team(p_kind, p_title, p_body, p_target, p_key, p_push_title, p_push_body)` does it for each person of the team. Reviewers who are not in `public.admins` need their own loop over `private.tell`. Both reach the person's normal app: there is no other app for the team.

## private.push_only

```sql
perform private.push_only(p_user_id, p_kind, p_title, p_body, p_target, p_collapse, p_about);
```

`p_collapse` names what it keeps up to date, for example `'chat:<hangout id>'`. A newer push with the same one takes the place of the older one, both while it waits and on the phone. So count the unread messages yourself and say the count: title "Board games after work", body "3 new messages". Never the text of a message. Call it once per message and person; muted chats and people who have the chat open are yours to leave out.

The number on the app's icon counts unread rows of the list (`private.badge_count`, which the app reads as `my_badge_count`). Chat adds its unread messages there.

## A new kind

1. **In your migration, one row.** No constraint to change, so two jobs never undo each other:

```sql
insert into private.notice_kinds (kind, switch, channel, urgent, lasts)
values ('walk_in', null, 'work', true, '30 minutes');
```

| Column | Meaning |
|---|---|
| `switch` | The switch on Profile (7.3) that stops its push, or null when none does. The list shows it whatever the switch says (D111). |
| `channel` | Android's group: `cards`, `events`, `xp`, `messages` or `work`. Only these five: a phone without the channel shows nothing. |
| `urgent` | True: the sender starts as soon as the transaction commits, so it arrives within seconds. False: at the next minute. |
| `lasts` | After this long it is too late to send, from 1 minute to 1 day. A place held for 10 minutes: `'10 minutes'`. |

2. **In the app:** the name in `NoticeKind` (`data/types/notifications.ts`) and its icon in `NOTICE_LOOK` (`components/account/notices.ts`).
3. **A new screen to open:** its shape in `NoticeTarget` and its route in `noticeHref`, same files. The route has to be one the first version opens (`lib/firstVersion.ts`). A phone with an older app shows the row with a bell, and a tap opens the list.
4. **A new switch**, only if the owner asked for one: a row in `private.notice_switches (switch, starts_on)`. `my_settings` and `set_notice_switch` take it from there. In the app: `NOTICE_SWITCHES` (`data/types/account.ts`) and its row on Profile.
5. **A pgTAP test:** that `private.push_outbox` has the row, with the words a locked screen may show.

## Kinds there are

| Kind | Switch | Channel | Urgent | Lasts |
|---|---|---|---|---|
| `punches`, `visit_undone` | punches | cards | yes | 1 hour |
| `reward_ready`, `reward_used` | rewards | cards | yes | 6 hours |
| `reward_ending` | rewards | cards | no | 12 hours |
| `card_here` | rewards | cards | no | 12 hours |
| `challenge` (not sent) | challenges | xp | no | 6 hours |
| `season` (not sent) | season | xp | no | 12 hours |
| `event` | events | events | yes | 3 hours |
| `community` | none | events | no | 12 hours |
| `hangout` | hangouts | events | yes | 12 hours |
| `hangout_soon` | hangouts | events | no | 90 minutes |
| `hangout_message` | hangouts | messages | yes | 12 hours |
| `friend_hangout` | friend_hangouts | events | yes | 30 minutes |
| `payment` | none | events | yes | 12 hours |
| `message` | none | messages | yes | 12 hours |
| `walk_in` | none | work | yes | 30 minutes |
| `review_reply` | none | events | no | 12 hours |
| `organiser` | none | work | yes | 12 hours |
| `owner` | none | work | yes | 12 hours |
| `team` | none | work | yes | 12 hours |

Nothing about challenges or seasons is sent, listed or counted on the icon while `private.leaderboard_shown()` answers false (migration `20270117110000_quiet_xp.sql`): the Leaderboard is hidden at the launch, and XP is still counted.

`friend_hangout` is "Ayesha started a hangout", with the café, on a locked screen too: the owner's rule for this one, and the only kind that says where somebody is. It is in the list, on the icon and in the export only while the person may know the café, and a push that waits is dropped as `taken back` when they may not any more (`hangouts.md`, "Notices"). A kind like it needs its check in the same four places: the policy on `notifications`, `private.badge_count`, `my_data` and `claim_pushes`.

`hangout_message` is `message` for the chat of a hangout, so that it can have the switch of the hangouts.

`card_here` is "Juniper now has a punch card", with the brand's reward as its line, to everybody who asked for a card there. It opens the café (`{"screen": "cafe", "cafeId": "..."}`). A trigger on `cafes` sends it: never call it yourself (`supabase/README.md`, "Asking for a punch card, and giving one"). An app from before shows it with a bell, and a tap only marks it as read.

`team` is for `private.tell_team`: something waits for the Commotion team, or an event was posted at a café without a punch card (`posting-events.md`), where nothing waits.

## How it goes out

1. `tell` writes the row and, if the person has a phone that takes pushes and the switch is on, a row in `private.push_outbox`. Both belong to your transaction, so a rollback takes them back.
2. For an urgent kind, `pg_net` calls the edge function `send-pushes` after the commit, never inside your transaction. A job every minute sends the rest, and whatever an urgent call missed.
3. The function claims rows, which no other run can then take, checks the switch, the people and the phone again, and sends up to 100 at a time through Expo.
4. A failure that may pass is tried again, five times at most and never after `lasts`. Expo's receipts are read 15 minutes later; a phone that no longer takes pushes loses its token.

Rows of the outbox go after 3 days. `supabase/README.md`, "Pushes", says how to set it up and how to look at what happened.

## Rules the app keeps

- `PUSHES_WORK` in `app/src/lib/firstVersion.ts` is the one switch. While it is false no phone gives a token, so nothing is queued or sent, and the list fills as before.
- A push that arrives while the app is open shows as a banner in the app. A tap on it or on the phone's own opens the target, also when the app was closed.
- Signing out removes the token, takes the notifications off the phone and clears the number on the icon.
