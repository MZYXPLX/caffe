// The one engine of the app. It does not know the data layer: useChats.ts tells it where the chats come
// from, so that the simulated world's boards can use it without a circle of imports.
import { emptyChats, type ChatsSource } from '../types/chats';
import { createChatEngine } from './engine';

let from: () => ChatsSource = () => emptyChats;
export const readChatsFrom = (source: () => ChatsSource): void => {
  from = source;
};

export const chatEngine = createChatEngine(() => from());
