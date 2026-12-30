// The chats (D129): Messages (7.46), the chat with a friend (7.47) and of a hangout (21.14), and where
// nobody can write any more (21.15).
// Ayesha has a chat with Omar, one with Hira, and the group of an invented hangout. Omar and the people
// of the group answer by themselves after a few seconds.
import { AYESHA, BILAL_PAGE, HIRA, MAHAM_PAGE, OMAR_PAGE } from '../../invented';
import { chatEngine } from '../../chats/held';
import { setConnection } from '../connection';
import { worldNow } from '../counter';
import { newChat, put } from '../rules/chats';
import { blockPerson, SIM_MEETING_TERMS } from '../rules/pages';
import { GROUP_CHAT, HIRA_CHAT, OMAR_CHAT, written, type Line } from '../seed/chats';
import { updateWorld } from '../store';
import { DAY_MS, MINUTE_MS } from '../time';
import type { ChatsPart, SimChat } from '../types';
import { board, fresh, type BoardRoute, type BoardSection } from './kit';

const list = (): BoardRoute => ({ pathname: '/chats', params: { at: fresh() } });
const chat = (id: string): BoardRoute => ({
  pathname: '/chats/[id]',
  params: { id, at: fresh() },
});

const change = (how: (part: ChatsPart, now: number) => Partial<ChatsPart>) =>
  updateWorld((world) => ({ chats: { ...world.chats, ...how(world.chats, worldNow(world)) } }));
const one = (id: string, how: (chat: SimChat, now: number) => SimChat) =>
  change((part, now) => ({ chats: part.chats.map((c) => (c.id === id ? how(c, now) : c)) }));

/** The rules are accepted, and nothing waits from a board before. */
const ready = async () => {
  chatEngine.restart();
  updateWorld(({ pages }) => ({
    pages: { ...pages, terms: { ...pages.terms, [AYESHA.id]: SIM_MEETING_TERMS } },
  }));
};
const quiet = async () => {
  await ready();
  change(() => ({ quiet: true }));
};
const then = (setup: () => unknown) => async () => {
  await quiet();
  await setup();
};

let number = 0;
/** A photo, a message with a heart, and an answer to it that was read: what board 7.47 draws. */
const seat = () =>
  one(OMAR_CHAT, (c, now) => {
    const [photo, free, keep] = ['photo', 'free', 'keep'].map((id) => `${c.id}-${id}`);
    const ago = (minutes: number) => new Date(now - minutes * MINUTE_MS).toISOString();
    const his = put(
      put(c, OMAR_PAGE, { id: photo!, text: '', photoId: 'photo-omar-card' }, ago(6)),
      OMAR_PAGE,
      { id: free!, text: 'The window seat is free' },
      ago(5),
    );
    const words = 'Keep it for me. Ten minutes.';
    const all = put(his, AYESHA.id, { id: keep!, text: words, replyTo: free }, ago(3));
    return {
      ...all,
      messages: all.messages.map((m) =>
        m.id === free ? { ...m, reactions: { [AYESHA.id]: 'heart' as const } } : m,
      ),
      members: all.members.map((m) => ({ ...m, delivered: all.seq, read: all.seq })),
    };
  });

/** One of Ayesha's own that the phone still has. */
const writes = (chatId: string, text: string) => {
  number += 1;
  updateWorld((world) => {
    const at = new Date(worldNow(world)).toISOString();
    chatEngine.add({
      clientId: `board-${fresh()}-${number}`,
      chatId,
      text,
      photo: null,
      reply: null,
      at,
    });
    return null;
  });
};

const LONG = 240;
const LINES = [
  'Are you there?',
  'Nearly, two minutes.',
  'The table at the back is free, and it is quieter there than by the door.',
  'Good.',
  'Shall I order for you?',
  'Yes please, the same as last time.',
];

export const CHATS_SECTIONS: BoardSection[] = [
  {
    title: 'Chats',
    note: 'Omar and the people of the group answer by themselves.',
    boards: [
      board('7.46 Messages', ready, list),
      board(
        '7.46 Messages, none yet',
        then(() => change(() => ({ chats: [] }))),
        list,
      ),
      board(
        '7.46 Messages, many not read and one muted',
        then(() => {
          one(OMAR_CHAT, (c, now) => {
            const more = Array.from(
              { length: 120 },
              (_, i) => [OMAR_PAGE, 20 - i / 10, LINES[i % LINES.length]!] as const,
            );
            return written(c, now, more);
          });
          one(HIRA_CHAT, (c) => ({
            ...c,
            members: c.members.map((m) => (m.id === AYESHA.id ? { ...m, muted: true } : m)),
          }));
        }),
        list,
      ),
      board(
        '7.46 Messages, no internet',
        then(() => setConnection('offline')),
        list,
      ),
      board('7.47 Chat with a friend', ready, () => chat(OMAR_CHAT)),
      board('7.47 Chat with a friend, a photo and a heart', then(seat), () => chat(OMAR_CHAT)),
      board(
        '7.47 Chat with a friend, no messages yet',
        then(() => one(OMAR_CHAT, (c) => newChat(c.id, [AYESHA.id, OMAR_PAGE], c.at))),
        () => chat(OMAR_CHAT),
      ),
      board(
        '7.47 Chat with a friend, a long one',
        then(() =>
          one(OMAR_CHAT, (c, now) =>
            written(
              newChat(c.id, [AYESHA.id, OMAR_PAGE], c.at),
              now,
              Array.from({ length: LONG }, (_, i): Line => [
                i % 3 === 0 ? AYESHA.id : OMAR_PAGE,
                (LONG - i) * 37,
                LINES[i % LINES.length]!,
              ]),
            ),
          ),
        ),
        () => chat(OMAR_CHAT),
      ),
      board(
        '7.47 Chat, the rules before a first message',
        async () => chatEngine.restart(),
        () => chat(OMAR_CHAT),
      ),
      board('21.14 Chat of a hangout', ready, () => chat(GROUP_CHAT)),
      board(
        '21.14 Chat, answers, reactions and a deleted message',
        then(() =>
          one(GROUP_CHAT, (c) => ({
            ...c,
            rev: c.rev + 1,
            messages: c.messages.map((m, i) => ({
              ...m,
              ...(i === 1
                ? { reactions: { [AYESHA.id]: 'heart' as const, [BILAL_PAGE]: 'heart' as const } }
                : {}),
              ...(i === 2 ? { replyTo: c.messages[1]!.id } : {}),
              ...(i === 3
                ? { replyTo: c.messages[0]!.id, reactions: { [MAHAM_PAGE]: 'thanks' as const } }
                : {}),
              ...(i === 0 ? { state: 'deleted' as const } : {}),
            })),
          })),
        ),
        () => chat(GROUP_CHAT),
      ),
      board(
        '7.47 Chat, a reported photo',
        then(() =>
          change((part) => ({ photos: part.photos.map((p) => ({ ...p, hidden: true })) })),
        ),
        () => chat(OMAR_CHAT),
      ),
      board(
        '7.47 Chat, no internet and a message waiting',
        then(async () => {
          // The chat was open before the internet went.
          await chatEngine.catchUp(OMAR_CHAT);
          await setConnection('offline');
          writes(OMAR_CHAT, 'See you there at five.');
        }),
        () => chat(OMAR_CHAT),
      ),
      board(
        '7.47 Chat, a message that was not sent',
        then(() => writes(OMAR_CHAT, 'This one has a badword in it.')),
        () => chat(OMAR_CHAT),
      ),
      board(
        '21.15 Chat closed, no longer friends',
        then(() => updateWorld(({ friends }) => ({ friends: { ...friends, friendships: [] } }))),
        () => chat(OMAR_CHAT),
      ),
      board(
        '21.15 Chat closed, the hangout is over',
        then(() =>
          one(GROUP_CHAT, (c, now) => ({
            ...c,
            closesAt: new Date(now - DAY_MS).toISOString(),
          })),
        ),
        () => chat(GROUP_CHAT),
      ),
      board(
        '21.15 Chat of a hangout, closing in a minute',
        then(() =>
          one(GROUP_CHAT, (c, now) => ({
            ...c,
            closesAt: new Date(now + MINUTE_MS).toISOString(),
          })),
        ),
        () => chat(GROUP_CHAT),
      ),
      board(
        '21.15 Chat closed, the account was deleted',
        then(() =>
          updateWorld(({ pages }) => ({ pages: { ...pages, left: [...pages.left, OMAR_PAGE] } })),
        ),
        () => chat(OMAR_CHAT),
      ),
      board(
        '21.15 Chat, stopped by the team',
        then(() => {
          const why =
            'Two people told us about messages that broke the rules. You can write again on 1 Jan.';
          change(() => ({ suspended: { [AYESHA.id]: why } }));
          writes(OMAR_CHAT, 'Are you coming on Sunday?');
        }),
        () => chat(OMAR_CHAT),
      ),
      board(
        '21.15 Chat out of sight after a block',
        then(() =>
          updateWorld((world) => ({ pages: blockPerson(world, AYESHA.id, HIRA.id).part })),
        ),
        () => chat(HIRA_CHAT),
      ),
      board(
        '7.20 Report a message',
        then(() => chatEngine.catchUp(OMAR_CHAT)),
        () => ({
          pathname: '/chats/report/[message]',
          params: { message: `${OMAR_CHAT}-6`, chat: OMAR_CHAT, at: fresh() },
        }),
      ),
      board(
        '7.21 Report a message, sent',
        then(() => chatEngine.catchUp(OMAR_CHAT)),
        () => ({
          pathname: '/chats/report/[message]',
          params: { message: `${OMAR_CHAT}-6`, chat: OMAR_CHAT, sent: 'yes', at: fresh() },
        }),
      ),
    ],
  },
];
