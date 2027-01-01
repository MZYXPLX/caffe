// The chats, from the server (docs/contracts/chat.md). This file words the question and reads the
// answer; what waits, what is on screen and the order of things are in data/chats/engine.ts.
import { File, UploadType } from 'expo-file-system';

import { keptPhoto } from '../../lib/chatFiles';
import { NoInternet, phoneConnected } from '../../lib/connection';
import { readSupabaseConfig, type TypedSupabaseClient } from '../../lib/supabase';
import {
  CHAT_REACTIONS,
  type Chat,
  type ChatAnswer,
  type ChatChanges,
  type ChatInList,
  type ChatList,
  type ChatMessage,
  type ChatPage,
  type ChatPerson,
  type ChatPhoto,
  type ChatQuote,
  type ChatReaction,
  type ChatRefusal,
  type ChatSignal,
  type ChatsSource,
} from '../types/chats';
import type { FriendTag } from '../types/friends';
import type { TagJson } from './friendPhotos';

export type ChatJson = {
  id: string;
  kind: 'friends' | 'group';
  state: 'open' | 'closed';
  title: string | null;
  hangout_id: string | null;
  closes_at: string | null;
  person: TagJson | null;
  count: number;
  muted: boolean;
  unread: number;
  rev: number;
  at: string;
  people?: ChatPerson[];
};
export type MessageJson = {
  id: string;
  client_id?: string | null;
  seq: number;
  rev: number;
  at: string;
  from: string | null;
  mine: boolean;
  state: ChatMessage['state'];
  text: string | null;
  photo: (Omit<ChatPhoto, 'path'> & { path?: string | null }) | null;
  reply:
    | { id: string; state: 'ok'; from: string | null; text: string | null; photo: boolean }
    | { id?: string; state: 'unavailable' }
    | null;
  reactions: { reaction: string; count: number; mine: boolean; people: string[] }[] | null;
};

/** `photo` stays a path here: the engine asks for the link when a row shows it. */
const tagOf = ({ id, name, initials, picture }: TagJson): FriendTag => ({
  id,
  name,
  initials,
  photo: picture ?? null,
});

export const chatOf = (json: ChatJson): Chat => ({
  id: json.id,
  kind: json.kind,
  state: json.state,
  title: json.title,
  hangoutId: json.hangout_id,
  closesAt: json.closes_at,
  person: json.person && tagOf(json.person),
  count: json.count,
  muted: json.muted,
  unread: json.unread,
  rev: json.rev,
  at: json.at,
  people: (json.people ?? []).map((p) => ({
    ...tagOf(p),
    here: p.here,
    from: p.from,
    delivered: p.delivered,
    read: p.read,
  })),
});

const quoteOf = (reply: NonNullable<MessageJson['reply']>): ChatQuote =>
  reply.state === 'ok'
    ? { ...reply, text: reply.text ?? '' }
    : { id: reply.id ?? null, state: 'unavailable' };

/** A reaction a later server adds and this version has no icon for is left out. */
const known = (reaction: string): reaction is ChatReaction =>
  (CHAT_REACTIONS as readonly string[]).includes(reaction);

export const messageOf = (json: MessageJson): ChatMessage => ({
  id: json.id,
  clientId: json.client_id ?? null,
  seq: json.seq,
  rev: json.rev,
  at: json.at,
  from: json.from,
  mine: json.mine,
  state: json.state,
  text: json.text ?? '',
  photo: json.photo && { ...json.photo, path: json.photo.path ?? null },
  reply: json.reply && quoteOf(json.reply),
  reactions: (json.reactions ?? []).flatMap((r) =>
    known(r.reaction) ? [{ ...r, reaction: r.reaction }] : [],
  ),
});

type DbError = { code?: string; details?: string | null; hint?: string | null };

const REFUSALS: Record<string, ChatRefusal> = {
  P0002: 'not_found',
  CF121: 'closed',
  CF122: 'too_much',
  CF123: 'deleted',
  CF070: 'terms',
  CF071: 'suspended',
  CF073: 'words',
  CF100: 'banned',
  '42501': 'signed_out',
  '22023': 'refused',
};

/** The contract's refusals, by the code. Null for an error that is none: it may be tried again. */
export function chatRefusalOf(error: DbError): { reason: ChatRefusal; until?: string } | null {
  const reason = REFUSALS[error.code ?? ''];
  if (!reason) return null;
  if (reason === 'refused' && error.details === 'photo') return { reason: 'photo' };
  if (reason === 'too_much' && error.details === 'day') return { reason: 'day' };
  return reason === 'too_much' && error.hint ? { reason, until: error.hint } : { reason };
}

type Signal = {
  what?: string;
  /** Of a ticket (docs/contracts/door.md), which comes on the same line. */
  event_id?: string;
  chat_id?: string;
  person_id?: string;
  delivered?: number;
  read?: number | null;
};

/** Null for something this version does not know. */
export function signalOf(payload: Signal | undefined): ChatSignal | null {
  const { what, chat_id: chatId, person_id: personId } = payload ?? {};
  if (!chatId) return null;
  if (what === 'messages' || what === 'chat') return { what, chatId };
  if (what === 'typing' && personId) return { what, chatId, personId };
  if (what !== 'seen' || !personId) return null;
  return {
    what,
    chatId,
    personId,
    delivered: payload?.delivered ?? 0,
    read: payload?.read ?? null,
  };
}

const PAGE = 50;
const LINK_SECONDS = 60;
/** The line closed by itself, which the client does not mend: a new one after this long. */
const NEW_LINE_MS = 5000;

export function liveChats({
  client,
  configured,
  signedInUser,
  onTicket,
}: {
  /** Something about the person's ticket at this event changed: the phone holds one line for both. */
  onTicket: (eventId: string) => void;
  /** Throws while the phone has no connection. */
  client: () => TypedSupabaseClient | null;
  configured: () => TypedSupabaseClient | null;
  signedInUser: (db: TypedSupabaseClient) => Promise<string | null>;
}): ChatsSource {
  async function signedIn(): Promise<TypedSupabaseClient | null> {
    const db = client();
    return db && (await signedInUser(db)) ? db : null;
  }

  /** No link is made for a photo that is deleted or hidden: there is nothing to show. */
  async function linkTo(bucket: string, path: string): Promise<string | null> {
    const db = await signedIn();
    if (!db) return null;
    const { data, error } = await db.storage.from(bucket).createSignedUrl(path, LINK_SECONDS);
    if (error && !phoneConnected()) throw new NoInternet();
    return data?.signedUrl ?? null;
  }

  async function answer<J, T>(
    run: (db: TypedSupabaseClient) => PromiseLike<{ data: unknown; error: DbError | null }>,
    read: (json: J) => T,
  ): Promise<ChatAnswer<T>> {
    const db = await signedIn();
    if (!db) return { ok: false, reason: 'signed_out' };
    const { data, error } = await run(db);
    if (!error) return { ok: true, data: read(data as J) };
    const refusal = chatRefusalOf(error);
    if (!refusal) throw error;
    return { ok: false, ...refusal };
  }
  const nothing = () => null;

  /** Lost, it is made up for by the next one: nobody is told. */
  async function quietly(
    run: (db: TypedSupabaseClient) => PromiseLike<{ error: DbError | null }>,
  ): Promise<void> {
    const db = await signedIn();
    if (!db) return;
    const { error } = await run(db);
    if (error && !chatRefusalOf(error)) throw error;
  }

  return {
    async list() {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('my_chats');
      if (error) throw error;
      const json = data as {
        unread: number;
        show_read: boolean;
        chats: (ChatJson & { last: MessageJson | null })[];
      };
      const chats = json.chats.map((chat): ChatInList => ({
        ...chatOf(chat),
        last: chat.last && messageOf(chat.last),
      }));
      return { unread: json.unread, showRead: json.show_read, chats } satisfies ChatList;
    },
    withFriend: (personId) =>
      answer((db) => db.rpc('friend_chat', { p_person_id: personId }), chatOf),
    page: (chatId, before) =>
      answer(
        (db) => db.rpc('chat_page', { p_chat_id: chatId, p_before: before, p_limit: PAGE }),
        (json: { chat: ChatJson; messages: MessageJson[]; more: boolean }): ChatPage => ({
          chat: chatOf(json.chat),
          messages: json.messages.map(messageOf),
          more: json.more,
        }),
      ),
    changes: (chatId, since) =>
      answer(
        (db) => db.rpc('chat_changes', { p_chat_id: chatId, p_since: since }),
        (json: { chat: ChatJson; messages: MessageJson[]; reload: boolean }): ChatChanges => ({
          chat: chatOf(json.chat),
          messages: json.messages.map(messageOf),
          reload: json.reload,
        }),
      ),

    send: (chatId, draft) =>
      answer(
        (db) =>
          db.rpc('send_chat_message', {
            p_chat_id: chatId,
            p_client_id: draft.clientId,
            p_text: draft.text,
            p_photo_id: draft.photoId ?? undefined,
            p_reply_to: draft.replyTo ?? undefined,
          }),
        messageOf,
      ),
    async uploadPhoto(photo, onProgress, signal) {
      const db = await signedIn();
      const token = db && (await db.auth.getSession()).data.session?.access_token;
      if (!token) return { ok: false, reason: 'signed_out' };
      const { url, anonKey } = readSupabaseConfig();
      const { status, body } = await new File(photo.uri).upload(`${url}/functions/v1/chat-photo`, {
        httpMethod: 'POST',
        uploadType: UploadType.BINARY_CONTENT,
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: anonKey,
          'Content-Type': 'image/jpeg',
        },
        onProgress: ({ bytesSent, totalBytes }) =>
          onProgress(totalBytes > 0 ? Math.min(1, bytesSent / totalBytes) : 0),
        signal,
      });
      const json = readJson(body);
      if (status === 200 && json.id) return { ok: true, data: json.id };
      const refusal = chatRefusalOf(json);
      if (refusal) return { ok: false, ...refusal };
      // Too big, or not a picture the server knows: trying again changes nothing.
      if (status === 413 || status === 415) return { ok: false, reason: 'refused' };
      throw new Error(`The photo did not go up (${status})`);
    },
    react: (messageId, reaction) =>
      answer(
        (db) =>
          db.rpc('react_to_chat_message', {
            p_message_id: messageId,
            // Null takes it back; the generated types do not know that an argument may be null.
            p_reaction: reaction as string,
          }),
        messageOf,
      ),
    remove: (messageId, everyone) =>
      answer(
        (db) => db.rpc('delete_chat_message', { p_message_id: messageId, p_everyone: everyone }),
        nothing,
      ),
    clear: (chatId) => answer((db) => db.rpc('clear_chat', { p_chat_id: chatId }), nothing),
    markRead: (chatId, seq) =>
      quietly((db) => db.rpc('mark_chat_read', { p_chat_id: chatId, p_seq: seq })),
    mute: (chatId, muted) =>
      answer((db) => db.rpc('mute_chat', { p_chat_id: chatId, p_muted: muted }), nothing),
    setShowRead: (on) => answer((db) => db.rpc('set_show_read', { p_on: on }), nothing),
    typing: (chatId) => quietly((db) => db.rpc('chat_typing', { p_chat_id: chatId })),
    setOpen: (chatId, open) =>
      quietly((db) => db.rpc('set_chat_open', { p_chat_id: chatId, p_open: open })),
    report: (messageId, reason, note) =>
      answer(
        (db) =>
          db.rpc('report_chat_message', {
            p_message_id: messageId,
            p_reason: reason,
            p_note: note,
          }),
        nothing,
      ),

    listen(onSignal) {
      const db = configured();
      if (!db) return () => {};
      let stopped = false;
      let channel: ReturnType<TypedSupabaseClient['channel']> | null = null;
      let again: ReturnType<typeof setTimeout> | null = null;

      const join = async () => {
        const userId = await signedInUser(db).catch(() => null);
        if (stopped) return;
        if (!userId) return later();
        // The line is private: the server has to know whose token this is before it lets us in.
        await db.realtime.setAuth().catch(() => {});
        if (stopped) return;
        const mine = db.channel(`chat:${userId}`, { config: { private: true } });
        channel = mine;
        mine
          .on('broadcast', { event: 'chat' }, ({ payload }) => {
            if (stopped) return;
            const said = payload as Signal | undefined;
            if (said?.what === 'ticket' && said.event_id) return onTicket(said.event_id);
            const signal = signalOf(said);
            if (signal) onSignal(signal);
          })
          .subscribe((status) => {
            if (stopped || channel !== mine) return;
            // Lost for a moment, the client joins again by itself and says SUBSCRIBED once more.
            onSignal({ what: status === 'SUBSCRIBED' ? 'joined' : 'lost' });
            if (status === 'CLOSED') later();
          });
      };
      const leave = () => {
        const old = channel;
        channel = null;
        if (old) void db.removeChannel(old);
      };
      const later = () => {
        leave();
        if (again) clearTimeout(again);
        again = setTimeout(() => void join(), NEW_LINE_MS);
      };
      void join();
      return () => {
        stopped = true;
        if (again) clearTimeout(again);
        leave();
      };
    },

    photoFile: (chatId, messageId, path) =>
      keptPhoto(chatId, messageId, () => linkTo('chat-photos', path)),
    personPicture: (path) => linkTo('verification-pictures', path),
  };
}

function readJson(body: string): { id?: string } & DbError {
  try {
    return (JSON.parse(body) ?? {}) as { id?: string } & DbError;
  } catch {
    return {};
  }
}
