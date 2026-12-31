// The chats, as the server has them (docs/contracts/chat.md). Pure.
// - Two friends have one chat. It closes when they are no longer friends, and a block takes it out of
//   sight. A hangout's group closes 24 hours after the start.
// - The terms come before a first message, and a client id sent twice is one message.
// - Every change of a message gives it and its chat the next `rev`; the order is by `seq`.
import type {
  Chat,
  ChatAnswer,
  ChatDraft,
  ChatInList,
  ChatList,
  ChatMessage,
  ChatPage,
  ChatReaction,
  ChatRefusal,
} from '../../types/chats';
import { CHAT_LIMITS } from '../../types/chats';
import type { ChatsPart, SimChat, SimChatMember, SimChatMessage, World } from '../types';
import { areFriends, tagOf } from './friends';
import { accessOf } from './pages';

export const PAGE = 50;
/** More than this since the last look, and the page is read again. */
const MOST_CHANGES = 200;

const no = (reason: ChatRefusal) => ({ ok: false as const, reason });
const ok = <T>(data: T) => ({ ok: true as const, data });
type Act<T = null> = { part: ChatsPart; result: ChatAnswer<T> };
const refuse = <T>(part: ChatsPart, reason: ChatRefusal): Act<T> => ({ part, result: no(reason) });

const memberOf = (chat: SimChat, id: string) => chat.members.find((m) => m.id === id && !m.out);
const otherOf = (chat: SimChat, me: string) => chat.members.find((m) => m.id !== me)!.id;

const blockedApart = (world: World, a: string, b: string) =>
  world.pages.blocks.some((x) => (x.by === a && x.id === b) || (x.by === b && x.id === a));

/** The chat, when this person may see it. */
export function chatFor(world: World, me: string, chatId: string): SimChat | null {
  const chat = world.chats.chats.find((c) => c.id === chatId);
  if (!chat || !memberOf(chat, me)) return null;
  return chat.kind === 'friends' && blockedApart(world, me, otherOf(chat, me)) ? null : chat;
}

export function isOpen(world: World, chat: SimChat, now: number): boolean {
  if (chat.kind === 'group') return !chat.closesAt || Date.parse(chat.closesAt) > now;
  const [a, b] = chat.members;
  return (
    areFriends(world, a!.id, b!.id) && !world.pages.left.some((x) => x === a!.id || x === b!.id)
  );
}

/** What somebody who left wrote goes out of sight with them. */
const seenBy = (world: World, chat: SimChat, member: SimChatMember) =>
  chat.messages.filter(
    (m) =>
      m.seq > member.from && !m.goneFor.includes(member.id) && !world.pages.left.includes(m.from),
  );

const chatJson = (world: World, chat: SimChat, me: string, now: number): Chat => {
  const mine = memberOf(chat, me)!;
  const off = world.chats.readOff;
  return {
    id: chat.id,
    kind: chat.kind,
    state: isOpen(world, chat, now) ? 'open' : 'closed',
    title: chat.title,
    hangoutId: chat.hangoutId,
    closesAt: chat.closesAt,
    person: chat.kind === 'friends' ? tagOf(world, otherOf(chat, me)) : null,
    count: chat.members.filter((m) => !m.out).length,
    muted: mine.muted,
    unread: Math.min(
      100,
      seenBy(world, chat, mine).filter(
        (m) => m.from !== me && m.seq > mine.read && m.state === 'ok',
      ).length,
    ),
    rev: chat.rev,
    at: chat.at,
    people: chat.members.flatMap((m) => {
      const tag = tagOf(world, m.id);
      if (!tag) return [];
      const hidden = m.id !== me && (off.includes(me) || off.includes(m.id));
      const { from, delivered, read, out } = m;
      return [{ ...tag, here: !out, from, delivered, read: hidden ? null : read }];
    }),
  };
};

export function messageJson(
  world: World,
  chat: SimChat,
  message: SimChatMessage,
  me: string,
): ChatMessage {
  const fine = message.state === 'ok';
  const photo = fine && world.chats.photos.find((p) => p.id === message.photoId);
  const answered = message.replyTo && chat.messages.find((m) => m.id === message.replyTo);
  const member = memberOf(chat, me);
  const quoted =
    answered &&
    answered.state === 'ok' &&
    answered.seq > (member?.from ?? 0) &&
    !world.pages.left.includes(answered.from)
      ? answered
      : null;
  const mine = message.from === me;
  const hidden = photo && photo.hidden && !mine;
  const by = Object.entries(fine ? message.reactions : {});
  const kinds = [...new Set(by.map(([, reaction]) => reaction))];
  return {
    id: message.id,
    clientId: mine ? message.clientId : null,
    seq: message.seq,
    rev: message.rev,
    at: message.at,
    from: tagOf(world, message.from) ? message.from : null,
    mine,
    state: message.state,
    text: fine ? message.text : '',
    photo: photo
      ? {
          id: photo.id,
          state: hidden ? 'hidden' : 'ok',
          path: photo.file && !hidden ? photo.id : null,
          width: photo.width,
          height: photo.height,
        }
      : null,
    reply:
      !fine || !message.replyTo
        ? null
        : quoted
          ? {
              id: quoted.id,
              state: 'ok',
              from: tagOf(world, quoted.from) ? quoted.from : null,
              text: quoted.text,
              photo: quoted.photoId !== null,
            }
          : { id: message.replyTo, state: 'unavailable' },
    reactions: kinds.map((reaction) => {
      const people = by.flatMap(([id, one]) => (one === reaction ? [id] : []));
      return { reaction, count: people.length, mine: people.includes(me), people };
    }),
  };
}

export function listOf(world: World, me: string, now: number): ChatList {
  const chats = world.chats.chats
    .flatMap((one): ChatInList[] => {
      const chat = chatFor(world, me, one.id);
      if (!chat) return [];
      const last = seenBy(world, chat, memberOf(chat, me)!).at(-1);
      // A chat with a friend that nobody wrote in yet is not in the list.
      if (!last && chat.kind === 'friends') return [];
      return [
        {
          ...chatJson(world, chat, me, now),
          people: [],
          last: last ? messageJson(world, chat, last, me) : null,
        },
      ];
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const unread = chats.reduce((sum, c) => sum + (c.muted ? 0 : c.unread), 0);
  return { unread, showRead: !world.chats.readOff.includes(me), chats };
}

export function pageOf(
  world: World,
  me: string,
  chatId: string,
  now: number,
  before = Infinity,
): ChatAnswer<ChatPage> {
  const chat = chatFor(world, me, chatId);
  if (!chat) return no('not_found');
  const all = seenBy(world, chat, memberOf(chat, me)!).filter((m) => m.seq < before);
  return ok({
    chat: chatJson(world, chat, me, now),
    messages: all
      .slice(-PAGE)
      .reverse()
      .map((m) => messageJson(world, chat, m, me)),
    more: all.length > PAGE,
  });
}

export function changesOf(world: World, me: string, chatId: string, now: number, since: number) {
  const chat = chatFor(world, me, chatId);
  if (!chat) return no('not_found');
  const changed = seenBy(world, chat, memberOf(chat, me)!).filter((m) => m.rev > since);
  return ok({
    chat: chatJson(world, chat, me, now),
    messages: changed.reverse().map((m) => messageJson(world, chat, m, me)),
    reload: changed.length > MOST_CHANGES,
  });
}

const withChat = (part: ChatsPart, chat: SimChat): ChatsPart => ({
  ...part,
  chats: part.chats.map((c) => (c.id === chat.id ? chat : c)),
});
const withMember = (chat: SimChat, id: string, patch: Partial<SimChatMember>): SimChat => ({
  ...chat,
  members: chat.members.map((m) => (m.id === id ? { ...m, ...patch } : m)),
});
const withMessage = (
  chat: SimChat,
  id: string,
  change: (m: SimChatMessage) => Partial<SimChatMessage>,
): SimChat => ({
  ...chat,
  rev: chat.rev + 1,
  messages: chat.messages.map((m) => (m.id === id ? { ...m, ...change(m), rev: chat.rev + 1 } : m)),
});

export const newChat = (
  id: string,
  members: readonly string[],
  at: string,
  rest: Partial<SimChat> = {},
): SimChat => ({
  id,
  kind: 'friends',
  title: null,
  hangoutId: null,
  closesAt: null,
  members: members.map((m) => ({
    id: m,
    out: false,
    from: 0,
    delivered: 0,
    read: 0,
    muted: false,
  })),
  seq: 0,
  rev: 1,
  at,
  messages: [],
  ...rest,
});

export function friendChat(world: World, me: string, personId: string, now: number): Act<Chat> {
  const part = world.chats;
  const old = part.chats.find(
    (c) => c.kind === 'friends' && memberOf(c, me) && memberOf(c, personId),
  );
  if (old && chatFor(world, me, old.id)) {
    return { part, result: ok(chatJson(world, old, me, now)) };
  }
  if (!areFriends(world, me, personId)) return refuse(part, 'not_found');
  const at = new Date(now).toISOString();
  const chat = newChat(`chat-${me}-${personId}`, [me, personId], at);
  return {
    part: { ...part, chats: [...part.chats, chat] },
    result: ok(chatJson(world, chat, me, now)),
  };
}

/** Adds a message, with no rule asked. */
export function put(
  chat: SimChat,
  from: string,
  message: { id: string; clientId?: string; text: string; photoId?: string; replyTo?: string },
  at: string,
): SimChat {
  const seq = chat.seq + 1;
  const { id, clientId = id, text, photoId = null, replyTo = null } = message;
  const added: SimChatMessage = {
    id,
    clientId,
    seq,
    rev: chat.rev + 1,
    at,
    from,
    state: 'ok',
    text,
    photoId,
    replyTo,
    reactions: {},
    goneFor: [],
  };
  const next = { ...chat, seq, rev: chat.rev + 1, at, messages: [...chat.messages, added] };
  // Who writes has read what is above it.
  return withMember(next, from, { delivered: seq, read: seq });
}

/** Words the team refuses, invented: the real list is the server's. */
const REFUSED_WORDS = /\bbadword\b/i;

export function send(
  world: World,
  me: string,
  chatId: string,
  draft: ChatDraft,
  id: string,
  now: number,
): Act<ChatMessage> {
  const part = world.chats;
  const chat = chatFor(world, me, chatId);
  if (!chat) return refuse(part, 'not_found');
  const before = chat.messages.find((m) => m.from === me && m.clientId === draft.clientId);
  if (before) return { part, result: ok(messageJson(world, chat, before, me)) };
  if (part.suspended[me]) return refuse(part, 'suspended');
  if (accessOf(world.pages, me).terms) return refuse(part, 'terms');
  if (!isOpen(world, chat, now)) return refuse(part, 'closed');
  const text = draft.text.trim();
  if ((!text && !draft.photoId) || text.length > CHAT_LIMITS.text) return refuse(part, 'refused');
  if (REFUSED_WORDS.test(text)) return refuse(part, 'words');
  if (draft.photoId && !part.photos.some((p) => p.id === draft.photoId && p.by === me)) {
    return refuse(part, 'photo');
  }
  const answered = chat.messages.find((m) => m.id === draft.replyTo);
  if (draft.replyTo && answered?.state !== 'ok') return refuse(part, 'deleted');
  const { clientId, photoId, replyTo } = draft;
  const next = put(
    chat,
    me,
    { id, clientId, text, photoId: photoId ?? undefined, replyTo: replyTo ?? undefined },
    new Date(now).toISOString(),
  );
  return {
    part: withChat(part, next),
    result: ok(messageJson(world, next, next.messages.at(-1)!, me)),
  };
}

/** The chat a message is in, when this person may see both. */
function find(world: World, me: string, messageId: string) {
  const chat = world.chats.chats.find((c) => c.messages.some((m) => m.id === messageId));
  const seen = chat && chatFor(world, me, chat.id);
  const message = seen && seenBy(world, seen, memberOf(seen, me)!).find((m) => m.id === messageId);
  return message ? { chat: seen, message } : null;
}

export function react(
  world: World,
  me: string,
  messageId: string,
  reaction: ChatReaction | null,
  now: number,
): Act<ChatMessage> {
  const part = world.chats;
  const found = find(world, me, messageId);
  if (!found) return refuse(part, 'not_found');
  if (!isOpen(world, found.chat, now)) return refuse(part, 'closed');
  if (found.message.state !== 'ok') return refuse(part, 'deleted');
  const chat = withMessage(found.chat, messageId, (m) => {
    const { [me]: _mine, ...others } = m.reactions;
    return { reactions: reaction ? { ...others, [me]: reaction } : others };
  });
  const message = chat.messages.find((m) => m.id === messageId)!;
  return { part: withChat(part, chat), result: ok(messageJson(world, chat, message, me)) };
}

export function remove(world: World, me: string, messageId: string, everyone: boolean): Act {
  const part = world.chats;
  const found = find(world, me, messageId);
  if (!found || (everyone && found.message.from !== me)) return refuse(part, 'not_found');
  const chat = everyone
    ? withMessage(found.chat, messageId, () => ({ state: 'deleted' }))
    : {
        ...found.chat,
        messages: found.chat.messages.map((m) =>
          m.id === messageId ? { ...m, goneFor: [...m.goneFor, me] } : m,
        ),
      };
  return { part: withChat(part, chat), result: ok(null) };
}

export function change(
  world: World,
  me: string,
  chatId: string,
  how: (chat: SimChat, member: SimChatMember) => Partial<SimChatMember>,
): Act {
  const chat = chatFor(world, me, chatId);
  if (!chat) return refuse(world.chats, 'not_found');
  const next = withMember(chat, me, how(chat, memberOf(chat, me)!));
  return { part: withChat(world.chats, next), result: ok(null) };
}

export function report(world: World, me: string, messageId: string): Act {
  const part = world.chats;
  const found = find(world, me, messageId);
  if (!found || found.message.from === me) return refuse(part, 'not_found');
  if (found.message.state !== 'ok') return refuse(part, 'deleted');
  const { photoId } = found.message;
  const reported = {
    ...part,
    reports: [...part.reports, { messageId, by: me }],
    photos: part.photos.map((p) => (p.id === photoId ? { ...p, hidden: true } : p)),
  };
  // The message changed for everybody who sees its photo no more.
  const chat = photoId ? withMessage(found.chat, messageId, () => ({})) : found.chat;
  return { part: withChat(reported, chat), result: ok(null) };
}
