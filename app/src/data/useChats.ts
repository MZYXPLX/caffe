// The chats for the screens (D129). Everything they show is held in chats/engine.ts; components/chats/
// ChatLine.tsx starts and stops it with the app.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { unreadIn } from '../lib/chats';
import { dataSource } from './active';
import type { ChatsState, OpenChat, Waiting } from './chats/engine';
import { chatEngine, readChatsFrom } from './chats/held';
import type { ChatsSource } from './types/chats';

export type { ChatsState, HeldChat, OpenChat, Waiting } from './chats/engine';

/** What needs no memory: opening the chat with a friend, and a report. */
export const chatsData = (): ChatsSource => dataSource().chats;
readChatsFrom(chatsData);
export { chatEngine };

/** `pick` must answer the same thing while nothing changed. */
export function useChatState<T>(pick: (state: ChatsState) => T): T {
  const read = () => pick(chatEngine.state());
  return useSyncExternalStore(chatEngine.subscribe, read, read);
}

const NOT_YET: OpenChat = { status: 'loading', held: null, older: 'idle', typing: [] };

/** One chat, while it is on screen. */
export function useOpenChat(id: string, onScreen: boolean): OpenChat {
  useEffect(() => (onScreen && id ? chatEngine.show(id) : undefined), [id, onScreen]);
  return useChatState(useCallback((state) => state.chats[id] ?? NOT_YET, [id]));
}

export const useWaiting = (): Waiting[] => useChatState((state) => state.waiting);

/** In the chats that Messages lists, without the muted ones. */
export const useUnreadChats = (): number =>
  useChatState((state) => (state.list ? unreadIn(state.list.chats, dataSource().now()) : 0));

/** A message's photo as a file on this phone. `null`: it could not be had. */
export function useChatPhoto(
  chatId: string,
  messageId: string,
  path: string | null,
): { uri: string | null | undefined; again: () => void } {
  return usePhoto(
    useCallback((at) => chatEngine.photo(chatId, messageId, at), [chatId, messageId]),
    path,
  );
}

/** The address of somebody's picture. A chat names it by its path. */
export const usePersonPicture = (path: string | null): string | null =>
  usePhoto(chatEngine.personPicture, path).uri ?? null;

function usePhoto(
  read: (path: string) => Promise<string | null>,
  path: string | null,
): { uri: string | null | undefined; again: () => void } {
  const [got, setGot] = useState<{ path: string; uri: string | null } | null>(null);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!path) return;
    let on = true;
    read(path).then(
      (uri) => on && setGot({ path, uri }),
      () => on && setGot({ path, uri: null }),
    );
    return () => {
      on = false;
    };
  }, [read, path, turn]);
  return {
    uri: path && got?.path === path ? got.uri : path ? undefined : null,
    again: () => {
      setGot(null);
      setTurn((now) => now + 1);
    },
  };
}
