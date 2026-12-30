// A hangout that is on now, for everybody but who started it (21.35 to 21.39, 21.42, 21.43), and what is
// left of one that is over. Omar is Ayesha's friend, and Bilal is not.
import {
  AYESHA,
  BILAL_PAGE,
  HIRA_PAGE,
  MAHAM_PAGE,
  OMAR_PAGE,
  SANA_PAGE,
  ZAIN_PAGE,
} from '../../invented';
import { worldNow } from '../counter';
import { newChat, put } from '../rules/chats';
import { hangoutById } from '../rules/hangoutTie';
import { FRIEND_NOW, STRANGER_NOW, WOMEN_NOW } from '../seed/hangouts';
import { NOT_STARTED } from '../seed/verification';
import { currentWorld, updateWorld } from '../store';
import { DAY_MS, MINUTE_MS } from '../time';
import type { SimHangout, SimVerification } from '../types';
import { MINE_NOW, mineNow, still, theirId, theirsNow } from './hangouts';
import { board, fresh, type BoardRoute, type BoardSection } from './kit';
import { wholeCity } from './map';

const page = (name: string, path = '', params: Record<string, string> = {}): BoardRoute => ({
  pathname: `/hangouts/[id]${path}`,
  params: { id: theirId(name), at: fresh(), ...params },
});
const chatOf = (id: string): BoardRoute => {
  const world = currentWorld()!;
  return {
    pathname: '/chats/[id]',
    params: { id: hangoutById(world, id)!.chatId, at: fresh() },
  };
};

const check = (how: Partial<SimVerification>) =>
  updateWorld(({ verification }) => ({
    verification: {
      ...verification,
      people: { ...verification.people, [AYESHA.id]: { ...NOT_STARTED, ...how } },
    },
  }));

/** What was written before a board opened, the first `minutes` ago. */
function writeIn(id: string, minutes: number, lines: [string, string][]) {
  updateWorld((world) => {
    const chatId = hangoutById(world, id)!.chatId;
    const at = (i: number) => new Date(worldNow(world) - (minutes - i) * MINUTE_MS).toISOString();
    return {
      chats: {
        ...world.chats,
        chats: world.chats.chats.map((c) => {
          if (c.id !== chatId) return c;
          const all = lines.reduce(
            (chat, [from, text], i) =>
              put(chat, from, { id: `${chatId}-line-${i}-${fresh()}`, text }, at(i)),
            c,
          );
          return {
            ...all,
            members: all.members.map((m) => ({ ...m, delivered: all.seq, read: all.seq })),
          };
        }),
      },
    };
  });
}

/** One of theirs that lets Ayesha in, with its chat and two lines in it. */
const letIn =
  (
    name: string,
    by: string,
    how: (h: SimHangout, now: number) => Partial<SimHangout> = () => ({}),
  ) =>
  async () => {
    await theirsNow(name, () => ({ guests: [AYESHA.id], waiting: [] }))();
    updateWorld((world) => {
      const h = hangoutById(world, theirId(name))!;
      const chat = newChat(h.chatId, [by, AYESHA.id], h.startsAt, {
        kind: 'group',
        title: h.title,
        hangoutId: h.id,
        closesAt: new Date(Date.parse(h.startsAt) + DAY_MS).toISOString(),
      });
      const others = world.chats.chats.filter((c) => c.id !== h.chatId);
      return { chats: { ...world.chats, quiet: true, chats: [...others, chat] } };
    });
    writeIn(theirId(name), 4, [
      [AYESHA.id, 'On my way. Which table are you at?'],
      [by, 'Under the big tree, by the gate.'],
    ]);
    await theirsNow(name, (h) => how(h, worldNow(currentWorld()!)))();
  };
const ended = (h: SimHangout, now: number): Partial<SimHangout> => ({
  now: { ...h.now!, until: new Date(now - MINUTE_MS).toISOString() },
});

const mine = (how: Partial<SimHangout>) => async () => {
  await mineNow(how)();
  updateWorld(({ chats }) => ({ chats: { ...chats, quiet: true } }));
};

export const HANGOUTS_NOW_SECTIONS: BoardSection[] = [
  {
    title: 'A hangout that is on now',
    note: 'From the other side. More in the chat opens its menu (21.43).',
    boards: [
      board('21.35 On now', still, () => page(STRANGER_NOW)),
      board('21.35 On now, for women', still, () => page(WOMEN_NOW)),
      board(
        '21.35 On now, not verified',
        async () => {
          await still();
          check({});
        },
        () => page(STRANGER_NOW),
      ),
      board(
        '21.35 On now, every place taken',
        theirsNow(STRANGER_NOW, () => ({ guests: [ZAIN_PAGE, SANA_PAGE] })),
        () => page(STRANGER_NOW),
      ),
      board(
        '21.35 On now, the last place goes as you ask',
        theirsNow(STRANGER_NOW, () => ({ lastPlaceGoes: true })),
        () => page(STRANGER_NOW),
      ),
      board(
        '21.35 On now, no place for you',
        theirsNow(STRANGER_NOW, () => ({ declined: [AYESHA.id] })),
        () => page(STRANGER_NOW),
      ),
      board("21.36 A friend's is on now", still, () => page(FRIEND_NOW)),
      board(
        '21.37 On now, you asked',
        theirsNow(STRANGER_NOW, () => ({ waiting: [AYESHA.id] })),
        () => page(STRANGER_NOW),
      ),
      board(
        "21.37 A friend's is on now, you asked",
        theirsNow(FRIEND_NOW, () => ({ waiting: [AYESHA.id] })),
        () => page(FRIEND_NOW),
      ),
      board(
        '21.37 On now, you asked and it filled up',
        theirsNow(STRANGER_NOW, () => ({
          guests: [ZAIN_PAGE, SANA_PAGE],
          waiting: [AYESHA.id],
        })),
        () => page(STRANGER_NOW),
      ),
      board(
        '21.38 On now, you are in',
        async () => {
          await letIn(STRANGER_NOW, BILAL_PAGE)();
          // His café is not one of the ten of the map's board: without it the building is not its own.
          await wholeCity();
        },
        () => page(STRANGER_NOW),
      ),
      board(
        "21.42 A friend's is on now, not verified",
        async () => {
          await still();
          check({});
        },
        () => page(FRIEND_NOW),
      ),
      board(
        "21.42 A friend's is on now, the team is checking you",
        async () => {
          await still();
          check({ state: 'waiting', saysWoman: true });
        },
        () => page(FRIEND_NOW),
      ),
      board('21.7 It was on, and you were in it', letIn(STRANGER_NOW, BILAL_PAGE, ended), () =>
        page(STRANGER_NOW),
      ),
      board(
        '21.7 It was on, and you had asked',
        async () => {
          await theirsNow(STRANGER_NOW, () => ({ waiting: [AYESHA.id] }))();
          await theirsNow(STRANGER_NOW, (h) => ended(h, worldNow(currentWorld()!)))();
        },
        () => page(STRANGER_NOW),
      ),
      board(
        '21.11 Requests, on now',
        mine({ guests: [HIRA_PAGE], waiting: [OMAR_PAGE, MAHAM_PAGE] }),
        () => ({ pathname: '/hangouts/[id]/requests', params: { id: MINE_NOW, at: fresh() } }),
      ),
      board(
        '21.14 Chat of your own that is on now',
        async () => {
          await mine({ guests: [HIRA_PAGE] })();
          writeIn(MINE_NOW, 4, [
            [HIRA_PAGE, 'On my way. Which table are you at?'],
            [AYESHA.id, 'Under the big tree, by the gate.'],
          ]);
        },
        () => chatOf(MINE_NOW),
      ),
      board('21.39 Chat, from the other side', letIn(STRANGER_NOW, BILAL_PAGE), () =>
        chatOf(theirId(STRANGER_NOW)),
      ),
      board('21.39 Chat, the hangout is over', letIn(STRANGER_NOW, BILAL_PAGE, ended), () =>
        chatOf(theirId(STRANGER_NOW)),
      ),
    ],
  },
];
