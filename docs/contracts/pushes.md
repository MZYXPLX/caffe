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
- **The two about events that say a café**, to who may know it: `event_soon` ("Margin Notes at Juniper, 9 pm") and a café's answer to the hosts ("Juniper accepted October read", or that it did not answer). `private.event_notice_stands` looks again when they go out: with the place given back, the event cancelled, or the person no host or not verified any more, nothing is sent. It looks again at the hosts' two reminders too: `scan_now` until the end, `not_scanned` while somebody is missing (`door.md`).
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
| `reward_ready`, `reward_used` | rewards; `reward_ready` also punches | cards | yes | 6 hours |
| `reward_ending` | rewards | cards | no | 12 hours |
| `card_here` | none | cards | no | 12 hours |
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

`card_here` is "Juniper now has a punch card", with the brand's reward as its line, to everybody who asked for a card there. It opens the café (`{"screen": "cafe", "cafeId": "..."}`). It has no switch: it comes once, to somebody who asked. A trigger on `cafes` sends it: never call it yourself (`supabase/README.md`, "Asking for a punch card, and giving one"). An app from before shows it with a bell, and a tap only marks it as read.

`team` is for `private.tell_team`: something waits for the Commotion team, or an event was posted at a café without a punch card (`posting-events.md`), where nothing waits.

## Every push at the launch

The list the owner approved (board 7.9), beside what the server sends. Checked once against the newest version of every function on 31 Dec 2026, with migration `20270128110000_notice_words.sql`. **Locked screen** is what anybody can read; the list in the app (7.8) says more where it is not the same. The switch is one of the five of Settings (7.3).

### Cards, rewards, friends

| When | Sent by, key | Kind | Switch | Locked screen | Opens |
|---|---|---|---|---|---|
| The barista confirms, and the card is not full | `tell_visit`, `visit:` | `punches` | punches | 2 punches at Grove Coffee. 4 more for your reward. | `card`, 10.3 |
| The barista confirms, and that fills the card | `tell_visit`, `reward:` and the first reward | `reward_ready` | rewards or punches | Your reward is ready at Lantern. 2 punches filled your card. 1 free drink. Get it at the counter. Twice in one order: Your 2 rewards are ready at Lantern. 13 punches filled your card twice. 1 free drink each. Get them at the counter. | `reward`, 10.4, with its `rewardId` when there is one |
| 7 days before a reward ends, at noon | `tell_rewards_ending`, `reward_ending:` | `reward_ending` | rewards | Your reward at Lantern ends in 7 days. 1 free drink. Get it at the counter. | `reward` with its `rewardId`, 10.4 |
| The barista gives the free drink | `tell_reward_used`, `used:` | `reward_used` | rewards | You used your reward at Lantern. 1 free drink. Your card is at 1 of 6. | `card`, 10.3 |
| The barista takes an order back: the payer | `tell_undone`, `undone:` | `visit_undone` | punches | A visit was undone at Grove Coffee. 2 punches from that visit were taken off. When a reward went too: "Your reward went with it.", and its `reward_ready` and `reward_ending` go from the list. | `card`, 10.3 |
| The same, a friend whose card lost shared punches | `staff_undo_visit`, `share_undone:` | `visit_undone` | punches | A visit was undone at Grove Coffee. 2 punches from a friend went off your card, because the order was undone at the counter. When a reward went too: "Your reward went with it.", and its `reward_ready` and `reward_ending` go from the list. | `card`, 10.3 |
| A café they asked for got its card | `tell_card_asks`, `card_here:` | `card_here` | none | Juniper now has a punch card. 6 punches = 1 free drink | `cafe`, 8.6 |
| The café replies to a review. The push only once in 24 hours for one café, however often the reply is written again | `tell_reply`, `reply:` | `review_reply` | none | Grove Coffee replied to your review. Open the app to read it. | `reviews`, 8.10 |
| A friend shares punches | `receive_share`, `share:` | `punches` | punches | Sana sent you 1 punch at Grove Coffee. 4 more for your reward. "A friend" to somebody who hid the other, and once the two are not friends any more. | `card`, 10.3 |
| A friend shares punches, and that fills the card | `receive_share`, `share:` | `reward_ready` | rewards or punches | Sana sent you 1 punch at Grove Coffee. Your card is full. A free drink is ready. Get it at the counter. Twice: That fills your card twice. 1 free drink each. Get them at the counter. | `reward`, 10.4, with its `rewardId` when there is one |
| A friend writes | `push_chat`, `chat:` (no row in the list) | `message` | none, mute in the chat | Sana. 1 new message | `chat`, 7.47 |
| A friend starts a hangout, at most 3 a day from one | `tell_friends_of_hangout`, `friend_hangout:` | `friend_hangout` | friends' hangouts | Sana started a hangout. Coffee and a chat, now at Fernhouse | `hangout`, 21.36 |

A reward that is used or gone while its push waits: the push is dropped (`private.drop_reward_pushes`). One order is one push, also when it fills a card or two: a person is never told the same thing twice (since 31 Dec 2026). It stands for a push about punches and one about a reward, so it goes out while either switch is on. The push of two rewards is dropped when either is used before it leaves.

### Events and communities

| When | Sent by, key | Kind | Switch | Locked screen | Opens |
|---|---|---|---|---|---|
| A new event of a community they follow or are in | `tell_events`, `new_event:` | `community` | none | Margin Notes has a new event. Its title and time. | `event`, 12.6 |
| An announcement | `tell_announcement`, `announcement:` | `community` | none | An announcement from Margin Notes. Open the app to read it. | `community`, 12.3, or `event` when it is about one |
| 3 hours before | `tell_events_soon`, `event_soon:` | `event` | your events | Margin Notes, 9 pm. The café is in the list only. | `event`, 12.6 |
| A place opened for the first who waits | `tell_rsvp`, `place:` | `event` | your events | You have a place at October read. | `event`, 12.6 |
| It moved, or is cancelled | `tell_events`, `moved:`, `cancelled:` | `event` | your events | October read has moved, or is cancelled. No café. | `event`, 12.6 |
| The host answers who asked to join | `tell_rsvp`, `answer:`, `queued:` | `event` | your events | You are going to October read, October read could not take you, or October read is full. | `event`, 12.6 |
| Anything about their payment | `tell_payer`, `pay_*:` | `payment` | none | About your place at an event. Open the app to read it. | `payment` |
| Host: the café accepted, declined, or did not answer | `tell_event_answer`, `tell_event_lapsed` | `community` | none | The café accepted October read, or declined. The request for October read has lapsed. | `organiser`, 13.6 |
| Host: somebody wants to join | `tell_rsvp`, `asked:` | `organiser` | none | Someone wants to join October read. | `joinRequests`, 13.10 |
| Host: a walk-in | `tell_walk_in`, `walk_in:` | `walk_in` | none | Hira is walking in. | `event` |
| Host: the event starts | `tell_hosts_scan`, `scan_now:` | `organiser` | none | You can scan tickets now. October read. | `scanTickets`, 11.4 |
| Host: it is over, and somebody with a place was not recorded. Once, within an hour of the end | `tell_hosts_missed`, `not_scanned:` | `organiser` | none | 2 guests weren't scanned. October read. You can mark who came until Fri 1 Jan, 11 pm. Never a name | `markGuests`, 11.7 |
| Host: a payment waits | `tell_hosts`, `pay_proof:`, `pay_wait:` | `organiser` | none | Something is waiting for your answer. Open the app to read it. | `eventPayments` |
| Host: the payment details changed, or guests are owed money | `tell_hosts`, `pay_details:`, `pay_refunds:` | `organiser` | none | About one of your events. Open the app to read it. | `eventPayments` |
| Café owner: an event request | `tell_event_request`, `request:` | `owner` | none | An event request is waiting. Margin Notes: October read, and the time. | `ownerRequest`, 14.3 |
| Café owner: the team looked at their report | `tell_report`, `report:` | `owner` | none | The Commotion team checked your report. The review was removed, or stays up. | `ownerReviews`, 14.4 |
| Asked for a community: yes | `tell_community_request`, `community_request:` | `community` | none | Gulberg Chess Nights is approved. | `community`, 13.13 |
| The same: no | the same | `community` | none | Gulberg Chess Nights was not approved. | `communityRequest`, 12.21 |

### Hangouts

| When | Sent by, key | Kind | Switch | Locked screen | Opens |
|---|---|---|---|---|---|
| Starter: somebody asks to join | `ask_hangout`, `hangout_ask:` | `hangout` | your hangouts | Someone asks to join your hangout. | `hangoutRequests`, 21.11 or 21.30 |
| Starter: somebody left | `take_out_of_hangout`, `hangout_left:` | `hangout` | your hangouts | Someone left your hangout. | `hangout`, 21.10 |
| The starter accepts | `answer_hangout_request`, `hangout_in:` | `hangout` | your hangouts | You are going to a hangout. Open the app to see where it is. | `hangout`, 21.9 |
| The starter declines or removes | the same, `hangout_no:` | `hangout` | your hangouts | There is no place for you in this hangout. | `hangout`, 21.6 |
| It changed | `change_hangout`, `hangout_moved:` | `hangout` | your hangouts | A hangout has changed. Its title and time, and what changed, are in the list only; the place is in neither. | `hangout`, 21.9 |
| It is cancelled | `end_hangout`, `hangout_off:` | `hangout` | your hangouts | A hangout is cancelled. | `hangout` |
| 2 hours before | `tell_hangouts_soon`, `hangout_soon:` | `hangout_soon` | your hangouts | Your hangout is in 2 hours. | `hangout`, 21.9 |
| One that is on ended early | `end_hangout`, `hangout_over:` | `hangout` | your hangouts | The hangout has ended. Never why. | who was in it: `chat`, 21.14, or `hangout` when the team ended it, which closes the chat; who waited: `hangout` |
| New messages in its chat | `push_chat`, `chat:` (no row in the list) | `hangout_message` | your hangouts | Board games after work. 3 new messages | `chat`, 21.14 |

### From the team

All of them are "A message from the Commotion team. Open the app to read it." on a locked screen: the answer to a check, a photo, an answer or a message that was removed, a suspension and its end, a hangout the team ended. The kind is `community`, or `hangout` for the last, with no target or `verification`: the reason is in the list. One is not so yet: a community's picture that was removed (`community_picture:`) says it on a locked screen too.

To the team itself, in the same app and not on the approved list: "Somebody new to verify", "A video or picture is not deleted yet", and an event at a café without a punch card.

Nothing goes out about XP, seasons, challenges or a check-in.

### When the app asks for notifications (18.3)

`notice_ask_due()` answers true after the first punch or the first Going, once more after the first full card since, and then never. A first Going that asked "Show your name?" (12.14) does not ask this as well, and a second Going does not either: it waits for the next punch. Going again after cancelling is not a first Going (`event_rsvps.again`). The app calls it when the moment is over (`lib/askNotifications.ts`) and `mark_notice_asked()` when the screen shows.

## How it goes out

1. `tell` writes the row and, if the person has a phone that takes pushes and the switch is on, a row in `private.push_outbox`. Both belong to your transaction, so a rollback takes them back.
2. For an urgent kind, `pg_net` calls the edge function `send-pushes` after the commit, never inside your transaction. A job every minute sends the rest, and whatever an urgent call missed.
3. The function claims rows, which no other run can then take, checks the switch, the people and the phone again, and sends up to 100 at a time through Expo.
4. A failure that may pass is tried again, five times at most and never after `lasts`. Expo's receipts are read 15 minutes later; a phone that no longer takes pushes loses its token.

Rows of the outbox go after 3 days. `supabase/README.md`, "Pushes", says how to set it up and how to look at what happened.

## Rules the app keeps

- `PUSHES_WORK` in `app/src/lib/firstVersion.ts` is the one switch. While it is false no phone gives a token, so nothing is queued or sent, and the list fills as before.
- A push that arrives while the app is open shows as a banner in the app. A tap on it or on the phone's own opens the target, also when the app was closed.
- A tap by somebody who is signed out by then asks them to sign in first, and then opens the target.
- When the thing is gone, its screen says so. `app/__tests__/notice-opens.test.tsx` opens every target that way: a new one needs its line there.
- Signing out removes the token, takes the notifications off the phone and clears the number on the icon.
