// What the phone holds of the chats while the app runs: the list, the chats that were opened, who is
// typing, and the messages that wait to be sent. The server decides everything else: the order, the
// marks and who may write (docs/contracts/chat.md). Only what waits is kept across a restart, and it
// goes at sign-out. No React here: useChats.ts lets the screens read it.
import {
  clearChatFiles,
  dropPhoto,
  dropWaitingPhoto,
  keepPhotosOf,
  waitingPhoto,
} from '../../lib/chatFiles';
import { isClosed } from '../../lib/chats';
import { noInternet, onBackOnline } from '../../lib/connection';
import { readSaved, removeSaved, writeSaved } from '../../lib/savedReads';
import { dateNow } from '../../lib/serverClock';
import type {
  Chat,
  ChatAnswer,
  ChatList,
  ChatMessage,
  ChatPhotoFile,
  ChatQuote,
  ChatReaction,
  ChatRefusal,
  ChatSignal,
  ChatsSource,
} from '../types/chats';

/** Said again this often while a chat is on screen; the server counts one for 45 seconds. */
export const OPEN_EVERY_MS = 30_000;
/** What is on screen is read again this long after it was last read: a signal can get lost. */
export const READ_AGAIN_MS = 30_000;
/** At most one "typing" in this time. */
export const TYPING_EVERY_MS = 3000;
export const TYPING_SHOWS_MS = 5000;
/** A send that did not get there, with internet, is tried this many times by itself. */
export const TRIES = 3;
const RETRY_MS = 2000;
/** Several signals at once are one read of the list. */
const LIST_SETTLE_MS = 250;

const SAVED = 'chatWaiting';
/** The list, beside the ids of the chats. */
const LIST = 'list';

/** A message on this phone that the server does not have yet, as far as the phone knows. */
export type Waiting = {
  clientId: string;
  chatId: string;
  text: string;
  photo: ChatPhotoFile | null;
  /** The photo went up already. */
  photoId: string | null;
  reply: ChatQuote | null;
  at: string;
  /** failed: it needs the person. */
  state: 'waiting' | 'sending' | 'failed';
  /** Null for a failure that was no refusal. */
  reason: ChatRefusal | null;
  /** When a refusal for too much ends. */
  until: string | null;
  /** Of the photo, 0 to 1. */
  progress: number | null;
};

export type HeldChat = { chat: Chat; messages: ChatMessage[]; more: boolean };
export type OpenChat = {
  /** gone: not there, or not for this person. It never says which. */
  status: 'loading' | 'ready' | 'error' | 'gone';
  held: HeldChat | null;
  older: 'idle' | 'loading' | 'error';
  /** The people typing now. */
  typing: string[];
};
export type ChatsState = {
  list: ChatList | null;
  listStatus: 'loading' | 'ready' | 'error';
  chats: Readonly<Record<string, OpenChat>>;
  waiting: Waiting[];
};

const EMPTY: ChatsState = { list: null, listStatus: 'loading', chats: {}, waiting: [] };
const LOADING: OpenChat = { status: 'loading', held: null, older: 'idle', typing: [] };

/** Of two copies the one with the higher `rev`, and of two with the same the one that came last. */
export function mergeMessages(
  held: readonly ChatMessage[],
  came: readonly ChatMessage[],
  more: boolean,
): ChatMessage[] {
  const oldest = held.at(-1)?.seq ?? 0;
  const all = new Map(held.map((m) => [m.id, m]));
  for (const message of came) {
    const before = all.get(message.id);
    // One from before what is loaded would leave a gap: it comes with its own page.
    if (!before && more && message.seq < oldest) continue;
    if (!before || message.rev >= before.rev) all.set(message.id, message);
  }
  return [...all.values()].sort((a, b) => b.seq - a.seq);
}

/** The newer chat, with marks that only move forward: a signal can be ahead of an answer. */
export function mergeChat(before: Chat | undefined, chat: Chat): Chat {
  if (!before) return chat;
  return {
    ...chat,
    people: chat.people.map((person) => {
      const was = before.people.find((p) => p.id === person.id);
      if (!was) return person;
      return {
        ...person,
        delivered: Math.max(person.delivered, was.delivered),
        read: person.read === null ? null : Math.max(person.read, was.read ?? 0),
      };
    }),
  };
}

/** What this gives, asked for once; nothing found is asked for again. */
function once(
  kept: Map<string, Promise<string | null>>,
  key: string,
  ask: () => Promise<string | null>,
): Promise<string | null> {
  const before = kept.get(key);
  if (before) return before;
  const answer = ask();
  kept.set(key, answer);
  const forgetIt = () => kept.get(key) === answer && kept.delete(key);
  answer.then((uri) => uri ?? forgetIt(), forgetIt);
  return answer;
}

export function createChatEngine(source: () => ChatsSource) {
  let state: ChatsState = EMPTY;
  const listeners = new Set<() => void>();
  /** Whose chats these are. A late answer for somebody else is dropped by `life`. */
  let who: string | null = null;
  let life = 0;
  let leaveLine: (() => void) | null = null;
  let stopWaiting: (() => void) | null = null;
  let front = false;
  let beat: ReturnType<typeof setInterval> | null = null;
  let listSoon: ReturnType<typeof setTimeout> | null = null;
  /** The chats on screen, with how many screens show each. */
  const shown = new Map<string, number>();
  /** How many screens show the list. */
  let listShown = 0;
  /** The next quiet read of what is on screen: a chat's, or the list's. */
  const nextReads = new Map<string, ReturnType<typeof setTimeout>>();
  /** The chats whose copy here may be wrong: who is in it, or who hid whom, changed. */
  const stale = new Set<string>();
  const running = new Map<string, { again: boolean }>();
  const sending = new Set<string>();
  const uploads = new Map<string, AbortController>();
  const tries = new Map<string, number>();
  const retries = new Map<string, ReturnType<typeof setTimeout>>();
  const typed = new Map<string, number>();
  const typers = new Map<string, ReturnType<typeof setTimeout>>();
  const marked = new Map<string, number>();
  /** By chat and message. */
  const files = new Map<string, Promise<string | null>>();
  const pictures = new Map<string, Promise<string | null>>();
  const drafts = new Map<string, string>();
  /** The saved copy of the one before is gone before the next one is read. */
  let cleared: Promise<unknown> = Promise.resolve();

  function set(patch: Partial<ChatsState>) {
    state = { ...state, ...patch };
    [...listeners].forEach((call) => call());
  }
  const setChat = (id: string, patch: Partial<OpenChat>) =>
    set({ chats: { ...state.chats, [id]: { ...(state.chats[id] ?? LOADING), ...patch } } });

  /** One run of a job at a time; asked for again meanwhile, it runs once more after. */
  async function single(key: string, job: () => Promise<void>): Promise<void> {
    const now = running.get(key);
    if (now) {
      now.again = true;
      return;
    }
    const mine = { again: false };
    running.set(key, mine);
    const born = life;
    try {
      do {
        mine.again = false;
        await job();
      } while (mine.again && born === life);
    } finally {
      if (running.get(key) === mine) running.delete(key);
    }
  }

  /**
   * Reads what is on screen, and once more when nothing else read it for a while. Only a read counts:
   * the line can carry "typing" and lose the message. Off the screen or in the background it stops.
   */
  async function readAndAgain(key: string, read: () => Promise<void>, quietly = read) {
    const born = life;
    stopReading(key);
    await read();
    stopReading(key);
    if (born !== life || !front || !(key === LIST ? listShown > 0 : shown.has(key))) return;
    nextReads.set(
      key,
      setTimeout(() => void readAndAgain(key, quietly), READ_AGAIN_MS),
    );
  }
  function stopReading(key: string) {
    clearTimeout(nextReads.get(key));
    nextReads.delete(key);
  }

  // The list.

  const readList = () =>
    single(LIST, async () => {
      const born = life;
      try {
        const list = await source().list();
        if (born !== life) return;
        set({ list, listStatus: 'ready' });
        if (list) dropClosed(list.chats);
      } catch {
        if (born === life && !state.list) set({ listStatus: 'error' });
      }
    });
  const refreshList = () => readAndAgain(LIST, readList);
  function listSoonAgain() {
    listSoon ??= setTimeout(() => {
      listSoon = null;
      void refreshList();
    }, LIST_SETTLE_MS);
  }

  /** A chat that closed, or that is no longer there: its photos go from the phone, once off the screen. */
  function dropClosed(chats: Chat[]) {
    const now = dateNow();
    const open = new Set(chats.filter((chat) => !isClosed(chat, now)).map((chat) => chat.id));
    shown.forEach((_, id) => state.chats[id]?.status !== 'gone' && open.add(id));
    for (const key of files.keys()) if (!open.has(key.split(' ')[0]!)) files.delete(key);
    keepPhotosOf([...open]);
  }

  // One chat.

  function gone(id: string) {
    state.waiting.filter((w) => w.chatId === id).forEach((w) => discard(w.clientId));
    setChat(id, { status: 'gone', held: null, typing: [] });
    if (state.list) {
      set({ list: { ...state.list, chats: state.list.chats.filter((chat) => chat.id !== id) } });
    }
  }

  function hold(id: string, held: HeldChat) {
    const before = state.chats[id]?.held;
    // A photo that is hidden, deleted or removed goes from the phone too, also when that happened
    // while the app was closed: the file has the message's id.
    const now = new Map(held.messages.map((message) => [message.id, message]));
    // An older one that is not in this page is not gone.
    const oldest = held.more ? (held.messages.at(-1)?.seq ?? 0) : 0;
    for (const message of [...(before?.messages ?? []), ...held.messages]) {
      if (message.seq < oldest || (message.state === 'ok' && !message.photo)) continue;
      if (now.get(message.id)?.photo?.state === 'ok') continue;
      files.delete(`${id} ${message.id}`);
      dropPhoto(id, message.id);
    }
    // What the server has now no longer waits.
    const landed = new Set(held.messages.map((m) => m.clientId));
    const waiting = state.waiting.filter((w) => !landed.has(w.clientId));
    if (waiting.length < state.waiting.length) {
      state.waiting.filter((w) => landed.has(w.clientId)).forEach(forgetPhoto);
      keepWaiting(waiting);
    }
    setChat(id, { status: 'ready', held });
  }

  const loadPage = async (id: string, quietly: boolean) => {
    const born = life;
    if (!quietly && !state.chats[id]?.held) setChat(id, { status: 'loading' });
    try {
      const answer = await source().page(id);
      if (born !== life) return;
      if (answer.ok) hold(id, { ...answer.data });
      else if (answer.reason === 'not_found') gone(id);
      else setChat(id, { status: 'error' });
    } catch {
      if (born !== life) return;
      // The old copy stays on screen, and the next look reads the page again.
      if (state.chats[id]?.held) stale.add(id);
      else setChat(id, { status: 'error' });
    }
  };

  /** Everything since the last answer about this chat; the whole page where there is none yet. */
  const readChat = (id: string, quietly: boolean) =>
    single(`chat ${id}`, async () => {
      const born = life;
      // Not there, or not for this person. That changes with a signal, or when it is opened again.
      if (quietly && state.chats[id]?.status === 'gone') return;
      const since = state.chats[id]?.held?.chat.rev;
      if (stale.delete(id) || since === undefined) return loadPage(id, quietly);
      const answer = await source()
        .changes(id, since)
        .catch(() => null);
      const held = state.chats[id]?.held;
      if (born !== life || !answer || !held) return;
      if (!answer.ok) {
        if (answer.reason === 'not_found') gone(id);
        return;
      }
      const { chat, messages, reload } = answer.data;
      if (reload) return loadPage(id, quietly);
      for (const message of messages) if (message.from) stopsTyping(id, message.from);
      const now = mergeChat(held.chat, chat);
      // Nothing new: the screen is not drawn again.
      if (messages.length === 0 && JSON.stringify(now) === JSON.stringify(held.chat)) return;
      hold(id, {
        ...held,
        chat: now,
        messages: mergeMessages(held.messages, messages, held.more),
      });
    });
  const catchUp = (id: string) =>
    readAndAgain(
      id,
      () => readChat(id, false),
      () => readChat(id, true),
    );

  async function loadOlder(id: string): Promise<void> {
    const now = state.chats[id];
    const oldest = now?.held?.messages.at(-1);
    if (!now?.held?.more || !oldest || now.older === 'loading') return;
    const born = life;
    setChat(id, { older: 'loading' });
    const answer = await source()
      .page(id, oldest.seq)
      .catch(() => null);
    const held = state.chats[id]?.held;
    if (born !== life || !held) return;
    // The page was read again meanwhile: these would leave a gap.
    if (held.messages.at(-1)?.id !== oldest.id) return setChat(id, { older: 'idle' });
    if (!answer?.ok) return setChat(id, { older: 'error' });
    const { messages, more } = answer.data;
    setChat(id, {
      older: 'idle',
      held: { ...held, more, messages: mergeMessages(held.messages, messages, false) },
    });
  }

  function stopsTyping(id: string, personId: string) {
    const key = `${id} ${personId}`;
    const timer = typers.get(key);
    if (timer) clearTimeout(timer);
    if (!typers.delete(key)) return;
    const typing = (state.chats[id]?.typing ?? []).filter((p) => p !== personId);
    setChat(id, { typing });
  }

  function hear(signal: ChatSignal) {
    switch (signal.what) {
      case 'joined':
        // Something can have been lost while the line was down.
        shown.forEach((_, id) => void catchUp(id));
        listSoonAgain();
        void flush();
        return;
      case 'lost':
        return;
      case 'messages':
        if (shown.has(signal.chatId)) void catchUp(signal.chatId);
        else listSoonAgain();
        return;
      case 'chat': {
        const { chatId } = signal;
        stale.add(chatId);
        if (shown.has(chatId)) {
          void catchUp(chatId);
        } else if (state.chats[chatId]) {
          const { [chatId]: _old, ...chats } = state.chats;
          set({ chats });
        }
        listSoonAgain();
        return;
      }
      case 'typing': {
        const { chatId, personId } = signal;
        if (!state.chats[chatId]?.held) return;
        const key = `${chatId} ${personId}`;
        const before = typers.get(key);
        if (before) clearTimeout(before);
        typers.set(
          key,
          setTimeout(() => stopsTyping(chatId, personId), TYPING_SHOWS_MS),
        );
        if (!before) setChat(chatId, { typing: [...state.chats[chatId]!.typing, personId] });
        return;
      }
      case 'seen': {
        const { chatId, personId, delivered, read } = signal;
        const held = state.chats[chatId]?.held;
        if (!held) return;
        const people = held.chat.people.map((p) =>
          p.id === personId
            ? {
                ...p,
                delivered: Math.max(p.delivered, delivered),
                read: read === null ? null : Math.max(p.read ?? 0, read),
              }
            : p,
        );
        setChat(chatId, { held: { ...held, chat: { ...held.chat, people } } });
      }
    }
  }

  // What waits to be sent.

  function keepWaiting(waiting: Waiting[], save = true) {
    set({ waiting });
    if (!save || !who) return;
    // `sending` and the progress are of this run of the app only.
    const kept = waiting.map((w) => ({
      ...w,
      state: w.state === 'sending' ? 'waiting' : w.state,
      progress: null,
    }));
    void (kept.length > 0 ? writeSaved(SAVED, who, kept) : removeSaved(SAVED));
  }
  const change = (clientId: string, patch: Partial<Waiting>, save = true) =>
    keepWaiting(
      state.waiting.map((w) => (w.clientId === clientId ? { ...w, ...patch } : w)),
      save,
    );
  const find = (clientId: string) => state.waiting.find((w) => w.clientId === clientId);
  const forgetPhoto = (w: Waiting) => w.photo && dropWaitingPhoto(w.photo.uri);

  function discard(clientId: string) {
    const old = find(clientId);
    uploads.get(clientId)?.abort();
    if (!old) return;
    forgetPhoto(old);
    keepWaiting(state.waiting.filter((w) => w.clientId !== clientId));
  }

  /** True when the next one of this chat may go. */
  async function sendOne(clientId: string): Promise<boolean> {
    const born = life;
    change(clientId, { state: 'sending', reason: null, until: null }, false);
    /** Sent on, thrown away, or signed out while a request was under way. */
    const over = () => born !== life || !find(clientId);
    const refuse = ({ reason, until }: { reason: ChatRefusal; until?: string }): boolean => {
      const now = find(clientId)!;
      if (reason === 'photo' && now.photo && now.photoId && !tries.has(clientId)) {
        // It waited longer than the server keeps a photo: up once more.
        tries.set(clientId, 1);
        change(clientId, { state: 'waiting', photoId: null });
        return true;
      }
      if (reason === 'signed_out') {
        change(clientId, { state: 'waiting' });
        return false;
      }
      change(clientId, { state: 'failed', reason, until: until ?? null, progress: null });
      if (reason === 'closed' || reason === 'not_found') {
        stale.add(now.chatId);
        void catchUp(now.chatId);
      }
      return true;
    };
    try {
      const first = find(clientId)!;
      if (first.photo && !first.photoId) {
        const stop = new AbortController();
        uploads.set(clientId, stop);
        change(clientId, { progress: 0 }, false);
        const up = await source()
          .uploadPhoto(
            first.photo,
            (progress) => !over() && change(clientId, { progress }, false),
            stop.signal,
          )
          .finally(() => uploads.delete(clientId));
        if (over()) return true;
        if (!up.ok) return refuse(up);
        change(clientId, { photoId: up.data, progress: null });
      }
      const { chatId, text, photoId, reply } = find(clientId)!;
      const sent = await source().send(chatId, {
        clientId,
        text,
        photoId,
        replyTo: reply?.id ?? null,
      });
      if (over()) return true;
      if (!sent.ok) return refuse(sent);
      tries.delete(clientId);
      const held = state.chats[chatId]?.held;
      if (held) {
        hold(chatId, {
          ...held,
          messages: mergeMessages(held.messages, [{ ...sent.data, clientId }], held.more),
        });
      }
      discard(clientId);
      if (!shown.has(chatId)) listSoonAgain();
      return true;
    } catch {
      if (over()) return true;
      if (noInternet()) {
        change(clientId, { state: 'waiting', progress: null }, false);
        return false;
      }
      const tried = (tries.get(clientId) ?? 0) + 1;
      tries.set(clientId, tried);
      if (tried >= TRIES) {
        change(clientId, { state: 'failed', reason: null, progress: null });
        return true;
      }
      change(clientId, { state: 'waiting', progress: null }, false);
      const { chatId } = find(clientId)!;
      retries.set(
        chatId,
        setTimeout(() => {
          retries.delete(chatId);
          void flush();
        }, RETRY_MS * tried),
      );
      return false;
    }
  }

  /** One at a time in each chat, in the order they were written. */
  async function sendAll(chatId: string): Promise<void> {
    if (sending.has(chatId) || retries.has(chatId)) return;
    sending.add(chatId);
    const born = life;
    try {
      while (born === life && !noInternet()) {
        const next = state.waiting.find((w) => w.chatId === chatId && w.state === 'waiting');
        if (!next || !(await sendOne(next.clientId))) return;
      }
    } finally {
      if (born === life) sending.delete(chatId);
    }
  }
  const flush = async () => {
    await Promise.all([...new Set(state.waiting.map((w) => w.chatId))].map(sendAll));
  };

  function add(message: Pick<Waiting, 'clientId' | 'chatId' | 'text' | 'photo' | 'reply' | 'at'>) {
    keepWaiting([
      ...state.waiting,
      { ...message, photoId: null, state: 'waiting', reason: null, until: null, progress: null },
    ]);
    typed.delete(message.chatId);
    void sendAll(message.chatId);
  }

  function retry(clientId: string) {
    const now = find(clientId);
    // One that waits for the internet: it may be back.
    if (now?.state === 'waiting') void sendAll(now.chatId);
    if (!now || now.state !== 'failed') return;
    tries.delete(clientId);
    // What it answered was deleted: it goes without the answer.
    const reply = now.reason === 'deleted' ? null : now.reply;
    change(clientId, { state: 'waiting', reason: null, until: null, reply });
    void sendAll(now.chatId);
  }

  // The life of the line.

  const sayOpen = (id: string, open: boolean) =>
    void source()
      .setOpen(id, open)
      .catch(() => {});

  function start(person: string) {
    if (who !== person) {
      if (who) drop();
      who = person;
      const born = life;
      void cleared
        .then(() => readSaved<Waiting[]>(SAVED, person))
        .then((saved) => {
          if (born !== life || !saved?.data.length) return;
          const have = new Set(state.waiting.map((w) => w.clientId));
          const old = saved.data.filter((w) => !have.has(w.clientId));
          // The app's folder can have moved with an update: the file is looked up afresh.
          const back = old.map((w) => ({
            ...w,
            photo: w.photo && { ...w.photo, uri: waitingPhoto(w.clientId) ?? w.photo.uri },
          }));
          keepWaiting([...back, ...state.waiting]);
          void flush();
        });
    }
    if (front) return;
    front = true;
    leaveLine = source().listen(hear);
    stopWaiting = onBackOnline(() => {
      shown.forEach((_, id) => void catchUp(id));
      listSoonAgain();
      void flush();
    });
    beat = setInterval(() => shown.forEach((_, id) => sayOpen(id, true)), OPEN_EVERY_MS);
    shown.forEach((_, id) => {
      sayOpen(id, true);
      void catchUp(id);
    });
    void refreshList();
    void flush();
  }

  /** The app went to the background. What is under way goes on for as long as the phone lets it. */
  function pause() {
    if (!front) return;
    front = false;
    leaveLine?.();
    stopWaiting?.();
    if (beat) clearInterval(beat);
    leaveLine = stopWaiting = beat = null;
    [...nextReads.keys()].forEach(stopReading);
    shown.forEach((_, id) => sayOpen(id, false));
  }

  /** Everything in memory. */
  function drop() {
    pause();
    life += 1;
    who = null;
    uploads.forEach((upload) => upload.abort());
    for (const timer of [...retries.values(), ...typers.values()]) clearTimeout(timer);
    if (listSoon) clearTimeout(listSoon);
    listSoon = null;
    for (const kept of [stale, running, sending, uploads, tries, retries, typed, typers]) {
      kept.clear();
    }
    for (const kept of [marked, files, pictures, drafts]) kept.clear();
    set(EMPTY);
  }

  return {
    state: () => state,
    subscribe(call: () => void) {
      listeners.add(call);
      return () => {
        listeners.delete(call);
      };
    },
    start,
    pause,
    /** Signed out: nothing stays, on the phone either. */
    forget() {
      drop();
      clearChatFiles();
      cleared = removeSaved(SAVED);
    },
    /** For the boards of the preview: the same person, with nothing held and nothing waiting. */
    restart() {
      const person = who;
      const was = front;
      drop();
      cleared = removeSaved(SAVED);
      if (person && was) start(person);
    },

    refreshList,
    /** The list is on screen, until the function that comes back is called. */
    showList() {
      listShown += 1;
      listSoonAgain();
      return () => {
        listShown -= 1;
        if (listShown === 0) stopReading(LIST);
      };
    },
    /** A chat is on screen, until the function that comes back is called. */
    show(id: string) {
      shown.set(id, (shown.get(id) ?? 0) + 1);
      void catchUp(id);
      sayOpen(id, true);
      return () => {
        const left = (shown.get(id) ?? 1) - 1;
        if (left > 0) return void shown.set(id, left);
        shown.delete(id);
        stopReading(id);
        // The next time the page is read whole: what went with somebody who left is in no list of changes.
        stale.add(id);
        sayOpen(id, false);
        listSoonAgain();
      };
    },
    catchUp,
    loadOlder,

    add,
    retry,
    /** Everything refused for this reason goes again, once the reason is gone. */
    retryAll(chatId: string, reason: ChatRefusal) {
      state.waiting
        .filter((w) => w.chatId === chatId && w.reason === reason)
        .forEach((w) => retry(w.clientId));
    },
    discard,

    /** The newest message on screen. */
    seen(id: string, seq: number) {
      const before = marked.get(id) ?? 0;
      const held = state.chats[id]?.held;
      const news = held?.messages.some((m) => !m.mine && m.seq > before && m.seq <= seq);
      if (!news || seq <= before) return;
      marked.set(id, seq);
      if (state.list) {
        const left = held!.messages.filter((m) => !m.mine && m.seq > seq).length;
        const chats = state.list.chats.map((c) => (c.id === id ? { ...c, unread: left } : c));
        const unread = chats.reduce((sum, c) => sum + (c.muted ? 0 : c.unread), 0);
        set({ list: { ...state.list, chats, unread } });
      }
      source()
        .markRead(id, seq)
        .catch(() => {
          // Said again with the next look at the chat.
          if (marked.get(id) === seq) marked.set(id, before);
        });
    },
    typing(id: string) {
      const now = Date.now();
      if (now - (typed.get(id) ?? 0) < TYPING_EVERY_MS) return;
      typed.set(id, now);
      source()
        .typing(id)
        .catch(() => {});
    },
    draft: (id: string) => drafts.get(id) ?? '',
    keepDraft: (id: string, text: string) => void drafts.set(id, text),

    async react(chatId: string, messageId: string, reaction: ChatReaction | null) {
      const answer = await source().react(messageId, reaction);
      const held = state.chats[chatId]?.held;
      if (answer.ok && held) {
        const messages = mergeMessages(held.messages, [answer.data], held.more);
        hold(chatId, { ...held, messages });
      }
      return answer;
    },
    async remove(chatId: string, message: ChatMessage, everyone: boolean): Promise<ChatAnswer> {
      const answer = await source().remove(message.id, everyone);
      const held = state.chats[chatId]?.held;
      if (!answer.ok || !held) return answer;
      const messages = everyone
        ? held.messages.map((m) =>
            m.id === message.id
              ? {
                  ...m,
                  state: 'deleted' as const,
                  text: '',
                  photo: null,
                  reply: null,
                  reactions: [],
                }
              : m,
          )
        : held.messages.filter((m) => m.id !== message.id);
      hold(chatId, { ...held, messages });
      void catchUp(chatId);
      return answer;
    },
    async mute(id: string, muted: boolean): Promise<ChatAnswer> {
      const answer = await source().mute(id, muted);
      const held = state.chats[id]?.held;
      if (answer.ok && held) setChat(id, { held: { ...held, chat: { ...held.chat, muted } } });
      if (answer.ok) void refreshList();
      return answer;
    },
    async clear(id: string): Promise<ChatAnswer> {
      const answer = await source().clear(id);
      const held = state.chats[id]?.held;
      if (answer.ok && held) hold(id, { ...held, messages: [], more: false });
      if (answer.ok) void refreshList();
      return answer;
    },
    async setShowRead(on: boolean): Promise<ChatAnswer> {
      const answer = await source().setShowRead(on);
      if (answer.ok) {
        if (state.list) set({ list: { ...state.list, showRead: on } });
        // The marks of every chat are others now.
        set({ chats: {} });
        shown.forEach((_, id) => void catchUp(id));
      }
      return answer;
    },

    /** The photo as a file on the phone; asked for once, however many rows show it. */
    photo: (chatId: string, messageId: string, path: string) =>
      once(files, `${chatId} ${messageId}`, () => source().photoFile(chatId, messageId, path)),
    /** One link for each picture: where it has run out, the picture asks for the next by itself. */
    personPicture: (path: string) => once(pictures, path, () => source().personPicture(path)),
  };
}

export type ChatEngine = ReturnType<typeof createChatEngine>;
