// The chats in the simulated world, for the data source, with a line that says what a real one says.
// Omar and the people of the hangout answer by themselves, so a chat can be played on one phone. Hira
// only gets the messages: she can be played on this phone, and her answers are for whoever plays her.
import { keepSentPhoto, keptPhoto } from '../../lib/chatFiles';
import type { ChatAnswer, ChatSignal, ChatsSource } from '../types/chats';
import { AYESHA, HIRA } from '../invented';
import { worldNow } from './counter';
import {
  change,
  changesOf,
  friendChat,
  listOf,
  pageOf,
  put,
  react,
  remove,
  report,
  send,
} from './rules/chats';
import { actOnWorld, currentWorld, loadWorld, updateWorld, watchWorld } from './store';
import type { ChatsPart, World } from './types';

const line = new Set<(signal: ChatSignal) => void>();
const say = (signal: ChatSignal) => [...line].forEach((call) => call(signal));

/** The chat itself changed: somebody is in or out, or it closed. */
export const tellChat = (chatId: string) => say({ what: 'chat', chatId });

const newId = (kind: string) =>
  `${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

async function forMe<T>(read: (world: World, me: string, now: number) => T): Promise<T | null> {
  const world = await loadWorld();
  const me = world.auth.session?.userId;
  return me ? read(world, me, worldNow(world)) : null;
}
const SIGNED_OUT = { ok: false as const, reason: 'signed_out' as const };

const act = <T>(
  how: (world: World, me: string, now: number) => { part: ChatsPart; result: ChatAnswer<T> },
): Promise<ChatAnswer<T>> =>
  actOnWorld<ChatAnswer<T>>((world) => {
    const me = world.auth.session?.userId;
    if (!me) return { patch: null, result: SIGNED_OUT };
    const { part, result } = how(world, me, worldNow(world));
    return { patch: { chats: part }, result };
  });

/** The chat of a message, before or after it changed. */
const chatOfMessage = (id: string) =>
  currentWorld()?.chats.chats.find((c) => c.messages.some((m) => m.id === id))?.id ?? '';

// The other people.

const ANSWERS = [
  'Good idea.',
  'I am on my way, five minutes.',
  'Fine by me. Shall we say half past?',
  'Thank you, see you there.',
  'I will ask the others too.',
];
const GETS_MS = 700;
const READS_MS = 1600;
const TYPES_MS = 2300;
const ANSWERS_MS = 4600;

/** Marks a chat for one of the others, as their phone would. */
function mark(chatId: string, personId: string, read: boolean) {
  const world = currentWorld();
  const chat = world?.chats.chats.find((c) => c.id === chatId);
  if (!world || !chat) return;
  const { seq } = chat;
  updateWorld(({ chats }) => ({
    chats: {
      ...chats,
      chats: chats.chats.map((c) =>
        c.id === chatId
          ? {
              ...c,
              members: c.members.map((m) =>
                m.id === personId ? { ...m, delivered: seq, read: read ? seq : m.read } : m,
              ),
            }
          : c,
      ),
    },
  }));
  const me = world.auth.session?.userId ?? '';
  const off = world.chats.readOff.some((id) => id === me || id === personId);
  const now = chat.members.find((m) => m.id === personId)?.read ?? 0;
  say({ what: 'seen', chatId, personId, delivered: seq, read: off ? null : read ? seq : now });
}

function answerTo(chatId: string, messageId: string) {
  const chatNow = () => currentWorld()?.chats.chats.find((c) => c.id === chatId);
  /** The world may have started again, or the chat may have closed, meanwhile. */
  const later = (ms: number, then: () => void) =>
    setTimeout(() => {
      const world = currentWorld();
      const me = world?.auth.session?.userId;
      if (!world || !me || !chatNow()?.messages.some((m) => m.id === messageId)) return;
      const page = pageOf(world, me, chatId, worldNow(world));
      if (page.ok && page.data.chat.state === 'open') then();
    }, ms);
  const from = chatNow()?.messages.find((m) => m.id === messageId)?.from;
  const others = (chatNow()?.members ?? []).filter((m) => m.id !== from && !m.out);
  for (const { id } of others) later(GETS_MS, () => mark(chatId, id, false));
  const talkers = others.filter(({ id }) => id !== HIRA.id && id !== AYESHA.id);
  const count = chatNow()?.messages.length ?? 0;
  const talker = talkers[count % Math.max(1, talkers.length)];
  if (!talker || currentWorld()?.chats.quiet) return;
  for (const { id } of talkers) later(READS_MS, () => mark(chatId, id, true));
  later(TYPES_MS, () => say({ what: 'typing', chatId, personId: talker.id }));
  later(ANSWERS_MS, () => {
    updateWorld((world) => ({
      chats: {
        ...world.chats,
        chats: world.chats.chats.map((c) =>
          c.id === chatId
            ? put(
                c,
                talker.id,
                { id: newId('message'), text: ANSWERS[count % ANSWERS.length]! },
                new Date(worldNow(world)).toISOString(),
              )
            : c,
        ),
      },
    }));
    say({ what: 'messages', chatId });
  });
}

const UPLOAD_STEPS = 5;
const UPLOAD_STEP_MS = 160;

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new Error('Stopped'));
    });
  });

export const simChats: ChatsSource = {
  list: () => forMe(listOf),
  withFriend: (personId) => act((world, me, now) => friendChat(world, me, personId, now)),
  page: async (chatId, before) =>
    (await forMe((world, me, now) => pageOf(world, me, chatId, now, before))) ?? SIGNED_OUT,
  changes: async (chatId, since) =>
    (await forMe((world, me, now) => changesOf(world, me, chatId, now, since))) ?? SIGNED_OUT,

  async send(chatId, draft) {
    const before = currentWorld()?.chats.chats.find((c) => c.id === chatId)?.seq;
    const sent = await act((world, me, now) =>
      send(world, me, chatId, draft, newId('message'), now),
    );
    if (sent.ok && sent.data.seq !== before) {
      say({ what: 'messages', chatId });
      answerTo(chatId, sent.data.id);
    }
    return sent;
  },
  async uploadPhoto(photo, onProgress, signal) {
    for (let step = 1; step <= UPLOAD_STEPS; step += 1) {
      await wait(UPLOAD_STEP_MS, signal);
      onProgress(step / UPLOAD_STEPS);
    }
    const id = newId('photo');
    await keepSentPhoto(`chat-${id}`, photo.uri);
    const { width, height } = photo;
    return act((world, by) => ({
      part: {
        ...world.chats,
        photos: [...world.chats.photos, { id, by, width, height, file: true, hidden: false }],
      },
      result: { ok: true, data: id },
    }));
  },
  async react(messageId, reaction) {
    const done = await act((world, me, now) => react(world, me, messageId, reaction, now));
    if (done.ok) say({ what: 'messages', chatId: chatOfMessage(messageId) });
    return done;
  },
  async remove(messageId, everyone) {
    const done = await act((world, me) => remove(world, me, messageId, everyone));
    if (done.ok) say({ what: 'messages', chatId: chatOfMessage(messageId) });
    return done;
  },
  clear: (chatId) =>
    act((world, me) => change(world, me, chatId, ({ seq }) => ({ from: seq, read: seq }))),
  async markRead(chatId, seq) {
    await act((world, me) =>
      change(world, me, chatId, (chat, mine) => {
        const read = Math.min(chat.seq, Math.max(mine.read, seq));
        return { read, delivered: Math.max(mine.delivered, read) };
      }),
    );
  },
  mute: (chatId, muted) => act((world, me) => change(world, me, chatId, () => ({ muted }))),
  setShowRead: (on) =>
    act(({ chats }, me) => {
      const others = chats.readOff.filter((id) => id !== me);
      return {
        part: { ...chats, readOff: on ? others : [...others, me] },
        result: { ok: true, data: null },
      };
    }),
  typing: async () => {},
  setOpen: async () => {},
  async report(messageId) {
    const done = await act((world, me) => report(world, me, messageId));
    if (done.ok) say({ what: 'messages', chatId: chatOfMessage(messageId) });
    return done;
  },

  listen(onSignal) {
    line.add(onSignal);
    const joined = setTimeout(() => onSignal({ what: 'joined' }), 0);
    // A friendship that ended, a block, or a world that started again.
    const stop = watchWorld(['friends', 'pages', 'auth'], () => {
      for (const { id } of currentWorld()?.chats.chats ?? [])
        onSignal({ what: 'chat', chatId: id });
    });
    return () => {
      line.delete(onSignal);
      clearTimeout(joined);
      stop();
    };
  },
  photoFile: (of, path) =>
    // Nobody in the invented world has a photo of themselves.
    of === 'chat' ? keptPhoto(`chat-${path}`, async () => null) : Promise.resolve(null),
};
