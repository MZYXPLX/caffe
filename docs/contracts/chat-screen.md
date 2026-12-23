# Contract: opening a chat in the app

One screen shows both kinds of chat: with a friend, and the group of a hangout. The server half is in `chat.md`.

## From a hangout

`hangout_page` answers with `chat_id` for the starter and the people going (`hangouts.md`). Open it with:

```tsx
import { chatPath } from '../lib/chats';

router.push(chatPath(chatId) as Href); // /chats/<chat id>
```

Nothing else is passed. The screen reads the title, who is in it, when it closes and the messages by the id. It says itself:

- that the chat is closed, 24 hours after the start or after a cancelled hangout, also when that happens while it is open;
- that the chat is not there, for somebody who left or was taken out, and once it was deleted 30 days after it closed.

Hide the button where `chat_id` is null, and until `going` is 1 (21.10). Nothing has to be told to the chat when somebody is accepted, leaves or is removed: the server says so on the live line.

The people in the group open `/person/<id>`, the page of 7.12.

## From anywhere else

- The list of all chats is `/chats` (`CHATS_PATH`). For the Hangouts tab, `useUnreadChats()` from `src/data` gives the number not read, without the muted chats, and `Unread` in `components/chats/parts.tsx` draws it. The row "Messages" of `app/friends/index.tsx` is the example.
- The chat with a friend: `chatsData().withFriend(personId)` gives the chat, made if there was none, and then `chatPath(chat.id)`. `MessageButton` and `MessageFriend` in `components/chats/MessageButton.tsx` do that.
- A push or a notice with `{"screen": "chat", "chatId": "..."}` opens it by itself (`noticeHref`).

## What not to do

- Do not read or write chats beside `chatEngine` in `src/data`: it holds what waits to be sent, and sends it once.
- Never call the chat end-to-end encrypted.

## In the simulated world

The group "Coffee and chess" has the chat id `chat-group` and the hangout id `hangout-chess` (`src/data/sim/seed/chats.ts`). A simulated hangout gets its own with `newChat(id, people, at, { kind: 'group', title, hangoutId, closesAt })` from `sim/rules/chats.ts`.
