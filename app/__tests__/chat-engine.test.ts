// The chat's engine on the simulated world: what waits is sent once and in order, survives a restart,
// goes at sign-out, and the marks and the typing line follow the live line, also when it loses
// something. Then the engine's merging and the live source's reading of the server's answers.
import { File, Paths } from 'expo-file-system';

import { chatEngine, dataSource, type ChatMessage, type ChatsSource } from '../src/data';
import {
  createChatEngine,
  mergeMessages,
  READ_AGAIN_MS,
  TRIES,
  TYPING_SHOWS_MS,
} from '../src/data/chats/engine';
import { chatOf, chatRefusalOf, messageOf, signalOf } from '../src/data/live/chats';
import { setConnection } from '../src/data/sim/connection';
import { OMAR_CHAT } from '../src/data/sim/seed/chats';
import { currentWorld, updateWorld } from '../src/data/sim/store';
import { OMAR_PAGE } from '../src/data/invented';
import { createRows, markOf } from '../src/lib/chats';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));

const ME = 'ayesha';
const settle = (ms = 100) => jest.advanceTimersByTimeAsync(ms);
const omar = () => currentWorld()!.chats.chats.find((c) => c.id === OMAR_CHAT)!;
const mine = () => omar().messages.filter((m) => m.from === ME && m.id.startsWith('message-'));

let next = 0;
const message = (text: string) => {
  next += 1;
  const at = new Date().toISOString();
  return { clientId: `client-${next}`, chatId: OMAR_CHAT, text, photo: null, reply: null, at };
};

async function begin(source: () => ChatsSource = () => dataSource().chats) {
  await openBoard('7.47 Chat with a friend, no messages yet');
  const engine = createChatEngine(source);
  engine.start(ME);
  await settle();
  const leave = engine.show(OMAR_CHAT);
  await settle();
  return {
    engine,
    leave,
    texts: () => engine.state().chats[OMAR_CHAT]!.held!.messages.map((m) => m.text),
  };
}

beforeEach(() => {
  jest.useFakeTimers();
  chatEngine.pause();
});
afterEach(() => jest.useRealTimers());

describe('sending', () => {
  it('sends in the order it was written, and shows each one once', async () => {
    const { engine, texts } = await begin();
    engine.add(message('one'));
    engine.add(message('two'));
    expect(engine.state().waiting).toHaveLength(2);
    await settle();
    expect(engine.state().waiting).toHaveLength(0);
    expect(texts()).toEqual(['two', 'one']);
    engine.forget();
  });

  it('waits without internet, survives a restart, and goes once when it is back', async () => {
    const { engine } = await begin();
    await setConnection('offline');
    engine.add(message('waits'));
    await settle();
    expect(engine.state().waiting[0]).toMatchObject({ text: 'waits', state: 'waiting' });
    engine.pause();

    const again = createChatEngine(() => dataSource().chats);
    again.start(ME);
    await settle();
    expect(again.state().waiting[0]).toMatchObject({ text: 'waits', state: 'waiting' });
    await setConnection('online');
    await settle(1000);
    expect(mine().map((m) => m.text)).toEqual(['waits']);
    expect(again.state().waiting).toHaveLength(0);
    again.forget();
    engine.forget();
  });

  it('sends one message for one client id, also when the answer is lost', async () => {
    let lost = 1;
    const { engine } = await begin(() => {
      const chats = dataSource().chats;
      return {
        ...chats,
        send: async (...args) => {
          const sent = await chats.send(...args);
          if (lost-- > 0) throw new Error('No answer');
          return sent;
        },
      };
    });
    engine.add(message('once'));
    await settle(5000);
    expect(mine()).toHaveLength(1);
    expect(engine.state().waiting).toHaveLength(0);
    engine.forget();
  });

  it('stops after a few tries, and goes on with a tap', async () => {
    let down = true;
    const { engine } = await begin(() => {
      const chats = dataSource().chats;
      const send: ChatsSource['send'] = (...args) =>
        down ? Promise.reject(new Error('Broken')) : chats.send(...args);
      return { ...chats, send };
    });
    const one = message('again');
    engine.add(one);
    await settle(TRIES * 10_000);
    expect(engine.state().waiting[0]).toMatchObject({ state: 'failed', reason: null });
    down = false;
    engine.retry(one.clientId);
    await settle();
    expect(mine().map((m) => m.text)).toEqual(['again']);
    engine.forget();
  });

  it('says why one was refused and still sends the next', async () => {
    const { engine } = await begin();
    engine.add(message('a badword'));
    engine.add(message('fine'));
    await settle();
    expect(engine.state().waiting).toMatchObject([{ state: 'failed', reason: 'words' }]);
    expect(mine().map((m) => m.text)).toEqual(['fine']);
    engine.forget();
  });

  it('keeps nothing after sign-out', async () => {
    const { engine } = await begin();
    await setConnection('offline');
    engine.add(message('private'));
    await settle();
    engine.forget();
    await settle();
    const again = createChatEngine(() => dataSource().chats);
    again.start(ME);
    await settle();
    expect(again.state().waiting).toHaveLength(0);
    again.forget();
  });
});

describe('the live line', () => {
  it('moves the marks, shows typing and then the answer', async () => {
    await openBoard('7.47 Chat with a friend');
    const engine = createChatEngine(() => dataSource().chats);
    engine.start(ME);
    engine.show(OMAR_CHAT);
    await settle();
    engine.add(message('Hello'));
    await settle();
    const chat = () => engine.state().chats[OMAR_CHAT]!;
    const mark = () => {
      const { messages, chat: one } = chat().held!;
      return markOf(messages.find((m) => m.text === 'Hello')!.seq, one.people, ME);
    };
    expect(mark()).toBe('sent');
    await settle(800);
    expect(mark()).toBe('delivered');
    await settle(1000);
    expect(mark()).toBe('read');
    await settle(700);
    expect(chat().typing).toEqual([OMAR_PAGE]);
    await settle(2500);
    expect(chat().typing).toEqual([]);
    expect(chat().held!.messages[0]!.from).toBe(OMAR_PAGE);
    await settle(TYPING_SHOWS_MS);
    engine.forget();
  });

  it('loads older ones without a gap or a double', async () => {
    await openBoard('7.47 Chat with a friend, a long one');
    const engine = createChatEngine(() => dataSource().chats);
    engine.start(ME);
    engine.show(OMAR_CHAT);
    await settle();
    const held = () => engine.state().chats[OMAR_CHAT]!.held!;
    expect(held().messages).toHaveLength(50);
    await engine.loadOlder(OMAR_CHAT);
    const seqs = held().messages.map((m) => m.seq);
    expect(seqs).toHaveLength(100);
    expect(seqs).toEqual(Array.from({ length: 100 }, (_, i) => 240 - i));
    engine.forget();
  });
});

describe('a signal that got lost', () => {
  /** A line that says it is joined and then nothing, with the reads counted. */
  async function deaf() {
    const reads: string[] = [];
    const one = await begin(() => {
      const chats = dataSource().chats;
      return {
        ...chats,
        list: () => (reads.push('list'), chats.list()),
        page: (...args) => (reads.push('page'), chats.page(...args)),
        changes: (...args) => (reads.push('changes'), chats.changes(...args)),
        listen: (hear) => chats.listen((signal) => signal.what === 'joined' && hear(signal)),
      };
    });
    // The list settles after the line is joined.
    await settle(1000);
    reads.length = 0;
    updateWorld(({ chats }) => ({ chats: { ...chats, quiet: false } }));
    return { ...one, reads };
  }
  /** Omar reads what came and answers it, a few seconds later. */
  const omarAnswers = () => omar().messages.some((m) => m.from === OMAR_PAGE);

  it('shows its message within half a minute, once, and reads only what is new', async () => {
    const { engine, texts, reads } = await deaf();
    engine.add(message('Hello'));
    await settle(8000);
    expect(omarAnswers()).toBe(true);
    expect(texts()).toEqual(['Hello']);
    await settle(READ_AGAIN_MS - 8000);
    expect(texts()).toHaveLength(2);
    expect(texts()[1]).toBe('Hello');
    expect(reads).toEqual(['changes']);
    // Nothing new: the screen gets the very same thing again.
    const before = engine.state();
    await settle(READ_AGAIN_MS * 3);
    expect(reads).toEqual(['changes', 'changes', 'changes', 'changes']);
    expect(engine.state()).toBe(before);
    engine.forget();
  });

  it('reads nothing when something else just did', async () => {
    const { engine, reads } = await deaf();
    await settle(READ_AGAIN_MS / 2);
    await engine.catchUp(OMAR_CHAT);
    await settle(READ_AGAIN_MS - 1000);
    expect(reads).toEqual(['changes']);
    await settle(1000);
    expect(reads).toEqual(['changes', 'changes']);
    engine.forget();
  });

  it('reads nothing with the chat closed or the app in the background, and at once when it is back', async () => {
    const { engine, leave, reads } = await deaf();
    engine.pause();
    await settle(READ_AGAIN_MS * 4);
    expect(reads).toEqual([]);
    engine.start(ME);
    await settle(1000);
    // As the app comes back, and once more as the line does.
    expect(reads.filter((read) => read !== 'list')).toEqual(['changes', 'changes']);
    leave();
    await settle(1000);
    reads.length = 0;
    await settle(READ_AGAIN_MS * 4);
    expect(reads).toEqual([]);
    engine.forget();
  });

  it('says nothing without internet, and keeps an error without a flash', async () => {
    const { engine } = await deaf();
    await setConnection('offline');
    const held = engine.state();
    await settle(READ_AGAIN_MS * 2);
    expect(engine.state()).toBe(held);
    await setConnection('online');
    engine.forget();

    let down = true;
    const seen: string[] = [];
    const { engine: other } = await begin(() => {
      const chats = dataSource().chats;
      const page: ChatsSource['page'] = (...args) =>
        down ? Promise.reject(new Error('Broken')) : chats.page(...args);
      return { ...chats, page };
    });
    expect(other.state().chats[OMAR_CHAT]!.status).toBe('error');
    const stop = other.subscribe(() => seen.push(other.state().chats[OMAR_CHAT]!.status));
    await settle(READ_AGAIN_MS + 1000);
    down = false;
    await settle(READ_AGAIN_MS + 1000);
    expect([...new Set(seen)]).toEqual(['error', 'ready']);
    stop();
    other.forget();
  });

  it('counts it in the list too, while the list is on screen', async () => {
    const { engine, leave, reads } = await deaf();
    engine.add(message('Hello'));
    await settle(500);
    leave();
    const away = engine.showList();
    await settle(1000);
    const unread = () => engine.state().list!.unread;
    expect(unread()).toBe(0);
    await settle(8000);
    expect(omarAnswers()).toBe(true);
    expect(unread()).toBe(0);
    await settle(READ_AGAIN_MS - 8000);
    expect(unread()).toBe(1);
    away();
    reads.length = 0;
    await settle(READ_AGAIN_MS * 3);
    expect(reads).toEqual([]);
    engine.forget();
  });
});

describe('the photos on the phone', () => {
  const on = (chatId: string, messageId: string) =>
    new File(Paths.cache, 'chat-photos', chatId, `${messageId}.jpg`);
  const keep = (chatId: string, messageId: string) => {
    const file = on(chatId, messageId);
    file.create();
    return file;
  };
  const photo = { id: 'p', state: 'ok' as const, path: 'a/p.jpg', width: 3, height: 4 };

  /** The chat with Omar, with these messages in it as well. */
  async function withMessages(...more: ChatMessage[]) {
    const real = () => dataSource().chats;
    return begin(() => ({
      ...real(),
      // On this board nothing was written yet, so the chat is not in the list.
      list: async () => {
        const list = (await real().list())!;
        const chat = { ...chatOf({ ...CHAT_ROW, id: OMAR_CHAT }), last: null };
        return { ...list, chats: [chat] };
      },
      page: async (id) => {
        const answer = await real().page(id);
        if (!answer.ok) return answer;
        const messages = [...more, ...answer.data.messages];
        return { ok: true, data: { ...answer.data, messages } };
      },
    }));
  }

  it('go when a photo was deleted or hidden, also while the app was closed', async () => {
    const [fine, deleted, hidden] = ['fine', 'deleted', 'hidden'].map((id) => keep(OMAR_CHAT, id));
    const { engine, leave } = await withMessages(
      { ...plain('fine', 93, 93), photo },
      { ...plain('deleted', 92, 92), state: 'deleted' },
      { ...plain('hidden', 91, 91), photo: { ...photo, state: 'hidden', path: null } },
    );
    expect([fine, deleted, hidden].map((file) => file!.exists)).toEqual([true, false, false]);
    leave();
    engine.forget();
    expect(fine!.exists).toBe(false);
  });

  it('go with a chat that is no longer there, or that closed and is off the screen', async () => {
    const other = keep('a-chat-that-was-blocked', 'm');
    const closed = keep('closed', 'm');
    const over = keep('over', 'm');
    const open = keep('open', 'm');
    const real = () => dataSource().chats;
    const { engine } = await begin(() => ({
      ...real(),
      list: async () => {
        const list = (await real().list())!;
        const like = { ...chatOf(CHAT_ROW), last: null };
        const group = { ...like, kind: 'group' as const };
        return {
          ...list,
          chats: [
            ...list.chats,
            { ...like, id: 'open' },
            { ...like, id: 'closed', state: 'closed' as const },
            { ...group, id: 'over', closesAt: '2020-01-01T10:00:00Z' },
          ],
        };
      },
    }));
    await settle(2000);
    expect([other, closed, over, open].map((f) => f.exists)).toEqual([false, false, false, true]);
    engine.forget();
  });
});

const CHAT_ROW = {
  id: 'c',
  kind: 'friends' as const,
  state: 'open' as const,
  title: null,
  hangout_id: null,
  closes_at: null,
  person: null,
  count: 2,
  muted: false,
  unread: 0,
  rev: 1,
  at: '2026-12-23T10:00:00Z',
};

const plain = (id: string, seq: number, rev: number, text = id): ChatMessage => ({
  id,
  seq,
  rev,
  text,
  clientId: null,
  at: '2026-12-23T10:00:00Z',
  from: 'a',
  mine: false,
  state: 'ok',
  photo: null,
  reply: null,
  reactions: [],
});

describe('putting answers together', () => {
  it('keeps the newer copy, and leaves out one from before what is loaded', () => {
    const held = [plain('c', 3, 9), plain('b', 2, 5)];
    const came = [plain('c', 3, 8, 'old'), plain('b', 2, 5, 'later'), plain('a', 1, 10)];
    expect(mergeMessages(held, came, true).map((m) => m.text)).toEqual(['c', 'later']);
    expect(mergeMessages(held, came, false).map((m) => m.text)).toEqual(['c', 'later', 'a']);
  });

  it('hands out the same row while nothing in it changed', async () => {
    await openBoard('7.47 Chat with a friend');
    const page = await dataSource().chats.page(OMAR_CHAT);
    if (!page.ok) throw new Error('No page');
    const { chat, messages } = page.data;
    const rows = createRows();
    const before = rows(chat, messages, [], ME);
    const after = rows(chat, [plain('new', 99, 99), ...messages], [], ME);
    expect(after.slice(2)).toEqual(before.slice(1));
    after.slice(2).forEach((row, i) => expect(row).toBe(before[i + 1]));
  });
});

describe('the server’s answers', () => {
  it('reads a chat and a message', () => {
    const chat = chatOf({
      id: 'c',
      kind: 'group',
      state: 'open',
      title: 'Chess',
      hangout_id: 'h',
      closes_at: '2026-12-24T10:00:00Z',
      person: null,
      count: 2,
      muted: false,
      unread: 1,
      rev: 4,
      at: '2026-12-23T10:00:00Z',
    });
    expect(chat).toMatchObject({ hangoutId: 'h', closesAt: '2026-12-24T10:00:00Z', people: [] });
    const read = messageOf({
      id: 'm',
      client_id: 'k',
      seq: 1,
      rev: 2,
      at: '2026-12-23T10:00:00Z',
      from: 'a',
      mine: true,
      state: 'ok',
      text: null,
      photo: null,
      reply: { state: 'unavailable' },
      reactions: [
        { reaction: 'heart', count: 1, mine: true, people: ['a'] },
        { reaction: 'a-later-one', count: 1, mine: false, people: ['b'] },
      ],
    });
    expect(read).toMatchObject({ clientId: 'k', text: '', reply: { id: null } });
    expect(read.reactions.map((r) => r.reaction)).toEqual(['heart']);
  });

  it('knows a refusal by its code', () => {
    expect(chatRefusalOf({ code: 'CF122', hint: '2026-12-23T11:00:00Z' })).toEqual({
      reason: 'too_much',
      until: '2026-12-23T11:00:00Z',
    });
    // A day's worth: trying again cannot work, so it is its own reason.
    expect(chatRefusalOf({ code: 'CF122', details: 'day', hint: '2026-12-23T11:00:00Z' })).toEqual({
      reason: 'day',
    });
    expect(chatRefusalOf({ code: 'CF070' })).toEqual({ reason: 'terms' });
    expect(chatRefusalOf({ code: '22023', details: 'photo' })).toEqual({ reason: 'photo' });
    expect(chatRefusalOf({ code: '08006' })).toBeNull();
  });

  it('reads the signals and leaves out what it does not know', () => {
    expect(signalOf({ what: 'messages', chat_id: 'c' })).toEqual({ what: 'messages', chatId: 'c' });
    expect(
      signalOf({ what: 'seen', chat_id: 'c', person_id: 'p', delivered: 4, read: null }),
    ).toEqual({ what: 'seen', chatId: 'c', personId: 'p', delivered: 4, read: null });
    expect(signalOf({ what: 'something', chat_id: 'c' })).toBeNull();
    expect(signalOf(undefined)).toBeNull();
  });
});
