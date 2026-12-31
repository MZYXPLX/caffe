// What the chat screens say and how they order things. Pure.
import type {
  Chat,
  ChatMessage,
  ChatPerson,
  ChatReaction,
  ChatRefusal,
  FriendTag,
  Waiting,
} from '../data';
import { clock, dayMonth, daysBetween, longDay, shortDay } from './dates';
import { ENOUGH_FOR_TODAY } from './dayLimit';
import { lahore } from './lahore';

export const CHATS_PATH = '/chats';
export const chatPath = (id: string) => `/chats/${encodeURIComponent(id)}`;

export const DELETED_ACCOUNT = 'Deleted account';

type Names = Pick<Chat, 'kind' | 'title' | 'person'>;
export const chatTitle = (chat: Names): string =>
  chat.kind === 'group' ? (chat.title ?? 'Hangout') : (chat.person?.name ?? DELETED_ACCOUNT);

/** "You, Bilal and Hira" (21.14). */
export function whoText(
  people: readonly ChatPerson[],
  me: string | null,
  /** Who started the hangout, where the person who reads did not: "Ayesha and you" (21.39). */
  starter?: string,
): string {
  const others = people.filter((p) => p.here && p.id !== me);
  const names = starter
    ? [
        ...others.filter((p) => p.id === starter),
        ...others.filter((p) => p.id !== starter),
        { name: 'you' },
      ]
    : [{ name: 'You' }, ...others];
  if (names.length < 2) return 'You';
  return `${names
    .slice(0, -1)
    .map((p) => p.name)
    .join(', ')} and ${names.at(-1)!.name}`;
}

export const nameIn = (people: readonly FriendTag[], id: string | null): string =>
  people.find((p) => p.id === id)?.name ?? DELETED_ACCOUNT;

/** A group closes by itself, with nothing sent at that moment. */
export const isClosed = (chat: Chat, now: Date): boolean =>
  chat.state === 'closed' || (chat.closesAt !== null && Date.parse(chat.closesAt) <= now.getTime());

/** The chats of Messages: a hangout's leaves the list when it closes (7.46). */
export const listed = <T extends Chat>(chats: readonly T[], now: Date): T[] =>
  chats.filter((chat) => chat.kind === 'friends' || !isClosed(chat, now));

/** How many messages in them are new, without the muted ones. */
export const unreadIn = (chats: readonly Chat[], now: Date): number =>
  listed(chats, now).reduce((sum, chat) => sum + (chat.muted ? 0 : chat.unread), 0);

export const unreadText = (count: number): string => (count > 99 ? '99+' : String(count));

export type Mark = 'sent' | 'delivered' | 'read';
export const MARKS: Record<Mark, string> = { sent: 'Sent', delivered: 'Delivered', read: 'Read' };

/** The mark of one's own message: what all the others have done, who are here and may see it. */
export function markOf(seq: number, people: readonly ChatPerson[], me: string | null): Mark {
  const others = people.filter((p) => p.id !== me && p.here && p.from < seq);
  if (others.length === 0) return 'sent';
  if (others.every((p) => p.read !== null && p.read >= seq)) return 'read';
  return others.every((p) => p.delivered >= seq) ? 'delivered' : 'sent';
}

export function dayText(at: Date, now: Date): string {
  const days = daysBetween(at, now);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return lahore(at).year === lahore(now).year ? longDay(at) : `${dayMonth(at)} ${lahore(at).year}`;
}

/** The time of a chat in the list: the clock today, the day before that. */
export function whenText(at: Date, now: Date): string {
  const days = daysBetween(at, now);
  if (days <= 0) return clock(at);
  return days === 1 ? 'Yesterday' : dayMonth(at);
}

export const messageText = (message: ChatMessage): string => {
  if (message.state === 'deleted') return 'Message deleted';
  if (message.state === 'removed') return 'Removed by the Commotion team';
  return message.text || (message.photo ? 'Photo' : '');
};

/** The last message of a chat in one line, with who wrote it where that is not clear. */
export function lastText(chat: Names, last: ChatMessage | null, name: string | null): string {
  if (!last) return 'No messages yet';
  const words = messageText(last);
  if (last.mine) return `You: ${words}`;
  return chat.kind === 'group' && name ? `${name}: ${words}` : words;
}

export const REACTIONS: Record<ChatReaction, string> = {
  heart: 'Heart',
  like: 'Like',
  laugh: 'Laugh',
  wow: 'Wow',
  sad: 'Sad',
  thanks: 'Thanks',
};

/** Under a message that was not sent: why, and what a tap does. */
export function notSentText(reason: ChatRefusal | null, until: string | null): string {
  switch (reason) {
    case 'terms':
      return 'Not sent. Tap to read and accept the rules first';
    case 'words':
      return 'Not sent. Some of these words are not allowed. Tap to change it';
    case 'too_much':
      return until
        ? `Not sent. That was a lot at once. Try again after ${clock(new Date(until))}`
        : 'Not sent. That was a lot at once. Try again later';
    case 'day':
      return `Not sent. ${ENOUGH_FOR_TODAY}`;
    case 'suspended':
    case 'banned':
      return 'Not sent. You cannot write messages now';
    case 'closed':
    case 'not_found':
      return 'Not sent. This chat is closed';
    case 'deleted':
      return 'Not sent. The message you answered was deleted. Tap to send it without';
    case 'refused':
      return 'Not sent. This cannot be sent. Tap for more';
    default:
      return 'Not sent. Tap to try again';
  }
}

/** Under one's own message that is not in the chat yet (7.47). It also goes by itself, with the internet. */
export function waitingText({ state, reason, until }: Waiting, offline: boolean): string {
  if (state === 'failed') return notSentText(reason, until);
  if (state === 'sending') return 'Sending';
  return offline ? notSentText(null, null) : 'Waiting to be sent';
}

/** Why nobody can write here, in place of the text field (21.15). */
export function closedText(
  chat: Chat,
  /** Its hangout was cancelled; null while that is not known. Never by whom: the team can have ended it. */
  cancelled: boolean | null = null,
): { title: string; body: string } {
  if (chat.kind === 'group') {
    return {
      title: 'This chat is closed',
      body: `${
        cancelled || !chat.closesAt
          ? 'The hangout was cancelled, so the chat is closed.'
          : `It closed on ${shortDay(new Date(chat.closesAt))} at ${clock(new Date(chat.closesAt))}${cancelled === null ? '' : ', a day after the hangout started'}.`
      } You can still read it for 30 days.`,
    };
  }
  if (!chat.person) {
    return {
      title: 'This account was deleted',
      body: 'Nobody can write here any more.',
    };
  }
  return {
    title: 'This chat is closed',
    body: `You and ${chat.person.name} are not friends now, so nobody can write here. You can still read it.`,
  };
}

/** One row of a chat. Everything a row draws is in here: a row is drawn again only for a new one. */
export type ChatRow = {
  _id: string;
  /** Stays the same when a waiting message becomes a sent one. */
  rowKey: string;
  text: string;
  createdAt: Date;
  user: { _id: string };
  mine: boolean;
  message: ChatMessage | null;
  waiting: Waiting | null;
  /** Above the first of somebody's messages in a group. */
  name: string | null;
  from: string | null;
  /** Who wrote the message this one answers. */
  quoteName: string | null;
  mark: Mark | null;
  /** The first from the same person after somebody else: a little more room above it. */
  first: boolean;
  /** Names of those who reacted, for a screen reader. */
  reacted: string;
};

/**
 * Makes the rows, the newest first, and hands out the same row while nothing in it changed, so a new
 * message does not draw a long chat again.
 */
export function createRows() {
  const kept = new Map<string, { of: unknown[]; row: ChatRow }>();
  return (
    chat: Chat,
    messages: readonly ChatMessage[],
    waiting: readonly Waiting[],
    me: string | null,
  ): ChatRow[] => {
    const { people } = chat;
    const names = chat.kind === 'group';
    const quote = (from: string | null) => (from === me ? 'You' : nameIn(people, from));
    const next = new Map<string, { of: unknown[]; row: ChatRow }>();
    const keep = (key: string, of: unknown[], make: () => ChatRow): ChatRow => {
      const before = kept.get(key);
      const same = before && before.of.every((value, i) => value === of[i]);
      const now = same ? before : { of, row: make() };
      next.set(key, now);
      return now.row;
    };

    const unsent = waiting
      .filter((w) => w.chatId === chat.id)
      .map((w, i) => {
        const first = i === 0 && !messages[0]?.mine;
        return keep(w.clientId, [w, first], () => ({
          _id: w.clientId,
          rowKey: w.clientId,
          text: w.text,
          createdAt: new Date(w.at),
          user: { _id: me ?? 'me' },
          mine: true,
          message: null,
          waiting: w,
          name: null,
          from: me,
          quoteName: w.reply?.state === 'ok' ? quote(w.reply.from) : null,
          mark: null,
          first,
          reacted: '',
        }));
      })
      .reverse();

    const sent = messages.map((m, i) => {
      const older = messages[i + 1];
      const first = !older || older.from !== m.from || older.mine !== m.mine;
      const name = names && !m.mine && first ? nameIn(people, m.from) : null;
      const mark = m.mine && m.state === 'ok' ? markOf(m.seq, people, me) : null;
      const quoteName = m.reply?.state === 'ok' ? quote(m.reply.from) : null;
      const reacted = m.reactions
        .map((r) => `${REACTIONS[r.reaction]} from ${r.people.map(quote).join(', ')}`)
        .join('. ');
      const key = m.clientId ?? m.id;
      return keep(key, [m, first, name, mark, quoteName, reacted], () => ({
        _id: m.id,
        rowKey: key,
        text: m.text,
        createdAt: new Date(m.at),
        user: { _id: m.mine ? (me ?? 'me') : (m.from ?? 'gone') },
        mine: m.mine,
        message: m,
        waiting: null,
        name,
        from: m.from,
        quoteName,
        mark,
        first,
        reacted,
      }));
    });
    kept.clear();
    next.forEach((value, key) => kept.set(key, value));
    return [...unsent, ...sent];
  };
}

/** What a screen reader says for a row: who, what, when, and how far it got. */
export function rowLabel(row: ChatRow, name: string, now: Date, offline = false): string {
  const { message, waiting } = row;
  const reply = message?.reply ?? waiting?.reply;
  const photo = message?.photo ?? waiting?.photo;
  const at = row.createdAt;
  const parts = [
    row.mine ? 'You' : name,
    reply
      ? reply.state === 'ok'
        ? `answering ${row.quoteName}: ${reply.text || 'a photo'}`
        : 'answering a message that is not there any more'
      : '',
    photo ? 'photo' : '',
    message ? (message.state === 'ok' ? message.text : messageText(message)) : row.text,
    `${dayText(at, now)}, ${clock(at)}`,
    row.mark ? MARKS[row.mark] : '',
    waiting ? waitingText(waiting, offline) : '',
    row.reacted,
  ];
  return parts.filter(Boolean).join('. ');
}
