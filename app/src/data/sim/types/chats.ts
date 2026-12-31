// The chats part: every chat with its messages, as the server keeps them (docs/contracts/chat.md). Its
// rules are in ../rules/chats. Whether a friend's chat is open is read from the friends part.
import type { ChatReaction } from '../../types/chats';

export type SimChatPhoto = {
  id: string;
  /** Who sent it up. */
  by: string;
  width: number;
  height: number;
  /** False for a photo of the invented world, which is shown as a marked placeholder. */
  file: boolean;
  /** Reported: hidden for everybody but the one who sent it. */
  hidden: boolean;
};

export type SimChatMessage = {
  id: string;
  clientId: string;
  seq: number;
  rev: number;
  at: string;
  from: string;
  state: 'ok' | 'deleted' | 'removed';
  text: string;
  photoId: string | null;
  replyTo: string | null;
  /** By person. */
  reactions: Record<string, ChatReaction>;
  /** The people who deleted it for themselves. */
  goneFor: string[];
};

export type SimChatMember = {
  id: string;
  /** They left the hangout, or were taken out of it. */
  out: boolean;
  /** What came before this place is not for them. */
  from: number;
  delivered: number;
  read: number;
  muted: boolean;
};

export type SimChat = {
  id: string;
  kind: 'friends' | 'group';
  title: string | null;
  hangoutId: string | null;
  closesAt: string | null;
  members: SimChatMember[];
  seq: number;
  rev: number;
  at: string;
  messages: SimChatMessage[];
};

export type ChatsPart = {
  chats: SimChat[];
  photos: SimChatPhoto[];
  /** The people who switched "show when I have read messages" off. */
  readOff: string[];
  /** Why the team stopped somebody, by person. */
  suspended: Record<string, string>;
  reports: { messageId: string; by: string }[];
  /** The people who say nothing back, so that a board stays as it opened. */
  quiet: boolean;
};
