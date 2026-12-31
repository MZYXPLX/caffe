// One row of the notifications (7.8) for each chat with something new in it, however many messages. The
// server's list has none: a message is only ever a push. The row goes once the chat was read. "Mark all as
// read" takes its dot away and tells the other side nothing, for nobody has read the messages.
import { useMemo, useSyncExternalStore } from 'react';

import { chatTitle, listed, unreadText } from '../lib/chats';
import { dataSource } from './active';
import type { ChatInList } from './types/chats';
import type { Notice } from './types/notifications';
import { useChatState } from './useChats';

/** The newest message of each chat when its dot was taken away. */
let cleared: Readonly<Record<string, number>> = {};
const listeners = new Set<() => void>();
const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};
const readCleared = () => cleared;

export type ChatNotice = Notice & { chat: ChatInList };

const NONE: readonly ChatInList[] = [];

export function useNoticeChats(): { rows: ChatNotice[]; clear: () => void } {
  const chats = useChatState((state) => state.list?.chats ?? NONE);
  const without = useSyncExternalStore(subscribe, readCleared, readCleared);
  return useMemo(() => {
    const now = dataSource().now();
    const rows = listed(chats, now).flatMap((chat): ChatNotice[] => {
      if (chat.muted || chat.unread < 1) return [];
      return [
        {
          id: `chat-${chat.id}`,
          kind: 'message',
          title: chatTitle(chat),
          body: `${unreadText(chat.unread)} new ${chat.unread === 1 ? 'message' : 'messages'}`,
          at: chat.last?.at ?? chat.at,
          read: (without[chat.id] ?? -1) >= (chat.last?.seq ?? 0),
          target: { screen: 'chat', chatId: chat.id },
          chat,
        },
      ];
    });
    const clear = () => {
      cleared = {
        ...cleared,
        ...Object.fromEntries(rows.map(({ chat }) => [chat.id, chat.last?.seq ?? 0])),
      };
      listeners.forEach((tell) => tell());
    };
    return { rows, clear };
  }, [chats, without]);
}
