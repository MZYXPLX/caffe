// The chats (docs/contracts/chat.md): one to one between two friends, and the group of a hangout.
// Who may write, the order of messages and the marks are the server's; the phone only keeps what
// waits to be sent (data/chats/engine.ts). Chats are not end-to-end encrypted: never say they are.
import type { FriendTag } from './friends';
import type { PersonReportReason } from './people';

/** The server's six, drawn as icons. One per person and message. */
export const CHAT_REACTIONS = ['heart', 'like', 'laugh', 'wow', 'sad', 'thanks'] as const;
export type ChatReaction = (typeof CHAT_REACTIONS)[number];

export const CHAT_LIMITS = { text: 2000, reportNote: 300, photoSide: 2048 } as const;

/** Somebody who is or was in the chat. `delivered` and `read` are places in it, by `seq`. */
export type ChatPerson = FriendTag & {
  here: boolean;
  /** They see what was written after this place. */
  from: number;
  delivered: number;
  /** Null when either of the two has "read" switched off. */
  read: number | null;
};

export type Chat = {
  id: string;
  kind: 'friends' | 'group';
  /** Closed: it can be read and not written in. A group also closes by itself at `closesAt`. */
  state: 'open' | 'closed';
  title: string | null;
  hangoutId: string | null;
  closesAt: string | null;
  /** The friend, in a chat with one. Null when they deleted their account. */
  person: FriendTag | null;
  count: number;
  muted: boolean;
  unread: number;
  rev: number;
  at: string;
  /** Empty in the list of chats. */
  people: ChatPerson[];
};

export type ChatPhoto = {
  id: string;
  /** hidden: reported, until the team dismisses the report. gone: its owner left Commotion. */
  state: 'ok' | 'hidden' | 'gone';
  /** The file to ask `photoFile` for; null for a photo of the invented world. */
  path: string | null;
  width: number;
  height: number;
};

export type ChatQuote =
  | { id: string; state: 'ok'; from: string | null; text: string; photo: boolean }
  /** Deleted, or not for this person to see. */
  | { id: string | null; state: 'unavailable' };

export type ChatReactionCount = {
  reaction: ChatReaction;
  count: number;
  mine: boolean;
  people: string[];
};

export type ChatMessage = {
  id: string;
  /** Only on the person's own. */
  clientId: string | null;
  /** The place in the chat: messages are ordered by it, never by time. */
  seq: number;
  rev: number;
  at: string;
  /** Null when they deleted their account. */
  from: string | null;
  mine: boolean;
  /** deleted: by its writer for everyone. removed: by the Commotion team. */
  state: 'ok' | 'deleted' | 'removed';
  text: string;
  photo: ChatPhoto | null;
  reply: ChatQuote | null;
  reactions: ChatReactionCount[];
};

export type ChatInList = Chat & { last: ChatMessage | null };
/** `unread` is without the muted chats. */
export type ChatList = { unread: number; showRead: boolean; chats: ChatInList[] };
/** The newest first. `more`: there are older ones. */
export type ChatPage = { chat: Chat; messages: ChatMessage[]; more: boolean };
/** `reload`: too much happened, read the page again. */
export type ChatChanges = { chat: Chat; messages: ChatMessage[]; reload: boolean };

export type ChatRefusal =
  | 'not_found'
  | 'closed'
  /** Too much at once: `until` says when it works again. */
  | 'too_much'
  /** Too much in a day: trying again today cannot work. */
  | 'day'
  | 'deleted'
  | 'terms'
  | 'suspended'
  | 'words'
  | 'banned'
  /** The photo waited longer than the server keeps it, and has to go up again. */
  | 'photo'
  | 'signed_out'
  | 'refused';

export type ChatAnswer<T = null> =
  { ok: true; data: T } | { ok: false; reason: ChatRefusal; until?: string };

/** What the live line says. There is never any text in it. */
export type ChatSignal =
  /** The line is up, for the first time or again: something may have been missed. */
  | { what: 'joined' }
  /** The line is down: until it is up again, the chat on screen is read now and then. */
  | { what: 'lost' }
  | { what: 'messages'; chatId: string }
  | { what: 'seen'; chatId: string; personId: string; delivered: number; read: number | null }
  | { what: 'typing'; chatId: string; personId: string }
  /** The chat itself changed: closed, opened, somebody in or out. Read it afresh. */
  | { what: 'chat'; chatId: string };

export type ChatDraft = {
  /** Made on the phone. The same id sent twice is one message. */
  clientId: string;
  text: string;
  photoId: string | null;
  replyTo: string | null;
};

/** A photo made small and written to a file on the phone. */
export type ChatPhotoFile = { uri: string; width: number; height: number };

/** Every read and write throws when it did not get there, and answers `ok: false` when refused. */
export type ChatsSource = {
  /** The last active first; null where there is no data. */
  list(): Promise<ChatList | null>;
  /** The chat with a friend, made if there was none. */
  withFriend(personId: string): Promise<ChatAnswer<Chat>>;
  /** The newest messages, or those before the place given. */
  page(chatId: string, before?: number): Promise<ChatAnswer<ChatPage>>;
  /** What is new or changed since that `rev`. */
  changes(chatId: string, since: number): Promise<ChatAnswer<ChatChanges>>;

  send(chatId: string, draft: ChatDraft): Promise<ChatAnswer<ChatMessage>>;
  /** Answers the photo's id. Stopping it with `signal` throws. */
  uploadPhoto(
    photo: ChatPhotoFile,
    onProgress: (done: number) => void,
    signal: AbortSignal,
  ): Promise<ChatAnswer<string>>;
  react(messageId: string, reaction: ChatReaction | null): Promise<ChatAnswer<ChatMessage>>;
  remove(messageId: string, everyone: boolean): Promise<ChatAnswer>;
  /** Every message so far, for this person only. */
  clear(chatId: string): Promise<ChatAnswer>;
  markRead(chatId: string, seq: number): Promise<void>;
  mute(chatId: string, muted: boolean): Promise<ChatAnswer>;
  setShowRead(on: boolean): Promise<ChatAnswer>;
  typing(chatId: string): Promise<void>;
  /** While a chat is on screen no push comes for it. Said again every 30 seconds. */
  setOpen(chatId: string, open: boolean): Promise<void>;
  report(messageId: string, reason: PersonReportReason, note: string): Promise<ChatAnswer>;

  /** The live line, while the app is open. Answers the way to leave it. */
  listen(onSignal: (signal: ChatSignal) => void): () => void;
  /**
   * A file on the phone with this message's photo in it, or null. It goes when the photo is deleted or
   * hidden, when the chat closes, and at sign-out.
   */
  photoFile(chatId: string, messageId: string, path: string): Promise<string | null>;
  /** A link to somebody's picture: never kept on the phone. */
  personPicture(path: string): Promise<string | null>;
};

const no = async () => null;
const refused = async () => ({ ok: false as const, reason: 'refused' as const });
const nothing = async () => {};

export const emptyChats: ChatsSource = {
  list: no,
  withFriend: refused,
  page: refused,
  changes: refused,
  send: refused,
  uploadPhoto: refused,
  react: refused,
  remove: refused,
  clear: refused,
  markRead: nothing,
  mute: refused,
  setShowRead: refused,
  typing: nothing,
  setOpen: nothing,
  report: refused,
  listen: () => () => {},
  photoFile: no,
  personPicture: no,
};
