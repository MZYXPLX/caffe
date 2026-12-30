// Hangouts, boards 21.1 to 21.20 (the chat, 21.14 and 21.15, is with the chats). Ayesha is a verified
// woman. On most boards nobody asks or answers by themselves, so that a board stays as it opened; on
// "21.1 Hangouts tab, none of your own" they do, and a hangout can be played from start to end.
import { AYESHA, BILAL_PAGE, HIRA_PAGE, MAHAM_PAGE, OMAR_PAGE } from '../../invented';
import { lahore } from '../../../lib/lahore';
import { START_NOW_FIRST } from '../../types/hangouts';
import { playSignedOut } from '../actions';
import { setConnection } from '../connection';
import { worldNow } from '../counter';
import { newChat } from '../rules/chats';
import { startNow, withHangout } from '../rules/hangouts';
import { hangoutById, nowId, NOW_MS } from '../rules/hangoutTie';
import { SIM_MEETING_TERMS } from '../rules/pages';
import { CHESS, daysAfter, FILMS, newHangout, SKETCHING, WALK } from '../seed/hangouts';
import { NOT_STARTED } from '../seed/verification';
import { currentWorld, updateWorld } from '../store';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../time';
import type { HangoutsPart, SimHangout, SimVerification } from '../types';
import { board, fresh, GROVE, none, type BoardRoute, type BoardSection } from './kit';

/** Ayesha's own, on the boards that have one. */
export const MINE = 'hangout-mine';

const tab = (): BoardRoute => ({ pathname: '/hangouts', params: { afresh: fresh() }, tab: true });
const start = (params: Record<string, string> = {}): BoardRoute => ({
  pathname: '/hangouts/start',
  params: { at: fresh(), ...params },
});
const at = (id: string, path = '', params: Record<string, string> = {}): BoardRoute => ({
  pathname: `/hangouts/[id]${path}`,
  params: { id, at: fresh(), ...params },
});

const change = (how: (part: HangoutsPart, now: number) => Partial<HangoutsPart>) =>
  updateWorld((world) => ({
    hangouts: { ...world.hangouts, ...how(world.hangouts, worldNow(world)) },
  }));
/** Nobody asks or answers by themselves, and Ayesha has accepted the rules. */
export const still = async () => {
  change(() => ({ quiet: true }));
  updateWorld(({ pages }) => ({
    pages: { ...pages, terms: { ...pages.terms, [AYESHA.id]: SIM_MEETING_TERMS } },
  }));
};
const one = (id: string, how: (h: SimHangout, now: number) => Partial<SimHangout>) => async () => {
  await still();
  change((part, now) => ({
    hangouts: part.hangouts.map((h) => (h.id === id ? { ...h, ...how(h, now) } : h)),
  }));
};

/** How many days until a Sunday that is still to come. */
export const toSunday = (now: number) => 7 - lahore(now).day;

/** A hangout of Ayesha's on Sunday, with its chat. */
export const mine =
  (how: (now: number) => Partial<SimHangout> = () => ({})) =>
  async () => {
    await still();
    updateWorld((world) => {
      const now = worldNow(world);
      const h = newHangout(MINE, AYESHA.id, daysAfter(now, toSunday(now), 17), {
        title: 'Coffee on Sunday',
        people: 3,
        place: { kind: 'cafe', cafeId: GROVE },
        ...how(now),
      });
      const chat = newChat(h.chatId, [AYESHA.id, ...h.guests], new Date(now).toISOString(), {
        kind: 'group',
        title: h.title,
        hangoutId: h.id,
        closesAt: new Date(Date.parse(h.startsAt) + DAY_MS).toISOString(),
      });
      return {
        hangouts: { ...world.hangouts, hangouts: [...world.hangouts.hangouts, h] },
        chats: { ...world.chats, chats: [...world.chats.chats, chat] },
      };
    });
  };
/** The check-in and the hangout of `mineNow`, by the ids for a route. */
export const HERE = '00000000-0000-4000-8000-0000000000c1';
export const MINE_NOW = 'hangout-mine-now';

/** Ayesha checked in at a café twenty minutes ago; `share`: what she answered about friends. */
export const checkedIn =
  (cafeId = GROVE, share: boolean | null = true) =>
  async () => {
    await still();
    updateWorld((world) => {
      const at = worldNow(world) - 20 * MINUTE_MS;
      const mineHere = {
        id: HERE,
        userId: AYESHA.id,
        cafeId,
        at: new Date(at).toISOString(),
        until: new Date(at + NOW_MS).toISOString(),
        leftAt: null,
        share,
      };
      const others = world.checkIns.checkIns.filter((c) => c.userId !== AYESHA.id);
      return { checkIns: { checkIns: [...others, mineHere] } };
    });
  };

/** A hangout of Ayesha's that is on now at the café she is checked in at (LAUNCH-FLOWS.md, flow 9). */
export const mineNow =
  (how: Partial<SimHangout> = {}, cafeId = GROVE, share: boolean | null = true) =>
  async () => {
    await checkedIn(cafeId, share)();
    updateWorld((world) => {
      const { patch } = startNow(
        world,
        AYESHA.id,
        { id: 'mine-now', checkInId: HERE, ...START_NOW_FIRST, womenOnly: false },
        worldNow(world),
      );
      const h = patch?.hangouts?.hangouts.find((one) => one.id === MINE_NOW);
      if (!patch || !h) return null;
      const chats = patch.chats!.chats.map((c) =>
        c.id === h.chatId
          ? newChat(c.id, [AYESHA.id, ...(how.guests ?? [])], h.startsAt, {
              kind: 'group',
              title: how.title ?? h.title,
              hangoutId: h.id,
              closesAt: c.closesAt,
            })
          : c,
      );
      return {
        ...patch,
        chats: { ...world.chats, chats },
        hangouts: withHangout({ ...world, hangouts: patch.hangouts! }, { ...h, ...how }),
      };
    });
  };

/** One of the invented ones that are on now, changed: `name` is FRIEND_NOW, STRANGER_NOW or another. */
export const theirsNow =
  (name: string, how: (h: SimHangout) => Partial<SimHangout> = () => ({})) =>
  async () => {
    await still();
    updateWorld((world) => {
      const h = hangoutById(world, nowId(world, name, worldNow(world)));
      return h ? { hangouts: withHangout(world, { ...h, ...how(h) }) } : null;
    });
  };
/** The id it has at this moment, for a board's route. */
export const theirId = (name: string): string => {
  const world = currentWorld()!;
  return nowId(world, name, worldNow(world));
};

const twoWait = mine(() => ({ waiting: [OMAR_PAGE, MAHAM_PAGE] }));
export const full = mine(() => ({
  people: 2,
  guests: [BILAL_PAGE, HIRA_PAGE],
  waiting: [OMAR_PAGE],
}));

const checked = (how: Partial<SimVerification>) => async () => {
  await still();
  updateWorld(({ verification }) => ({
    verification: {
      ...verification,
      people: { ...verification.people, [AYESHA.id]: { ...NOT_STARTED, ...how } },
    },
  }));
};
const longAgo = (days: number) => (_: SimHangout, now: number) => ({
  startsAt: new Date(now - days * DAY_MS).toISOString(),
});

export const HANGOUTS_SECTIONS: BoardSection[] = [
  {
    title: 'Hangouts',
    note: '21.21 to 21.26 are these on a phone 360 wide and with the largest text: set them on the phone. 21.8 is gone: asking to join is one tap (D130).',
    boards: [
      board('21.1 Hangouts tab', twoWait, tab),
      board('21.1 Hangouts tab, none of your own', none, tab),
      board('21.1 Hangouts tab, not verified', checked({}), tab),
      board(
        '21.1 Hangouts tab, the team is checking you',
        checked({ state: 'waiting', saysWoman: true }),
        tab,
      ),
      board(
        '21.1 Hangouts tab, stopped by the team',
        async () => {
          await still();
          updateWorld(({ chats }) => ({
            chats: { ...chats, suspended: { [AYESHA.id]: 'Asked people for money.' } },
          }));
        },
        tab,
      ),
      board(
        '21.1 Hangouts tab, no internet',
        async () => {
          await still();
          await setConnection('offline');
        },
        tab,
      ),
      board('21.1 Hangouts tab, signed out', () => playSignedOut(), tab),
      board(
        '21.2 Hangouts tab, nothing open',
        async () => {
          await still();
          change(() => ({ hangouts: [], regulars: [] }));
        },
        tab,
      ),
      board(
        '21.2 Hangouts tab, nothing open and no internet',
        async () => {
          await still();
          change(() => ({ hangouts: [], regulars: [] }));
          await setConnection('offline');
        },
        tab,
      ),
      board('21.40 Hangouts tab, your own is on now', mineNow(), tab),
      board(
        '21.40 Hangouts tab, somebody asks to join yours',
        mineNow({ waiting: [HIRA_PAGE] }),
        tab,
      ),
      board('21.41 Hangouts tab, your own is on, one going', mineNow({ guests: [HIRA_PAGE] }), tab),
      board(
        '21.41 Hangouts tab, your own is on, two going',
        mineNow({ guests: [HIRA_PAGE, BILAL_PAGE] }),
        tab,
      ),
      board('21.3 Plan a hangout, as a woman', still, () => start()),
      board(
        '21.3 Plan a hangout, as a man',
        checked({ state: 'approved', verified: true, saysWoman: false }),
        () => start(),
      ),
      board('21.3 Plan a hangout, from a café', still, () => start({ cafe: 'fernhouse' })),
      board('21.3 Plan a hangout, filled in', still, () => start({ board: 'filled' })),
      board('21.3 Plan a hangout, a very long title', still, () => start({ board: 'long' })),
      board('21.3 Plan a hangout, a time that has passed', still, () => start({ board: 'past' })),
      board('21.3 Plan a hangout, you have one already', mine(), () => start()),
      board('21.3 Plan a hangout, not verified', checked({}), () => start()),
      board('21.4 Pick the place', still, () => start({ board: 'place' })),
      board('21.5 Hangout planned', mine(), () => start({ posted: MINE })),
      board(
        '21.5 Hangout planned, somewhere else',
        mine(() => ({
          place: { kind: 'elsewhere', name: 'My roof, the blue gate', area: 'Model Town' },
        })),
        () => start({ posted: MINE }),
      ),
      board('21.6 Hangout page', still, () => at(WALK)),
      board('21.6 Hangout page, women only', still, () => at(SKETCHING)),
      board('21.6 Hangout page, not verified', checked({}), () => at(WALK)),
      board(
        '21.6 Hangout page, the team is checking you',
        checked({ state: 'waiting', saysWoman: true }),
        () => at(WALK),
      ),
      board(
        '21.6 Hangout page, not available to you',
        checked({ state: 'approved', verified: true, saysWoman: false }),
        () => at(SKETCHING),
      ),
      board(
        '21.6 Hangout page, signed out',
        () => playSignedOut(),
        () => at(WALK),
      ),
      board(
        '21.7 Request sent',
        one(WALK, () => ({ waiting: [AYESHA.id] })),
        () => at(WALK),
      ),
      board(
        '21.7 Full',
        one(WALK, () => ({ people: 2, guests: [BILAL_PAGE, MAHAM_PAGE] })),
        () => at(WALK),
      ),
      board(
        '21.7 Hangout cancelled',
        one(CHESS, (_, now) => ({ cancelledAt: new Date(now - HOUR_MS).toISOString() })),
        () => at(CHESS),
      ),
      board(
        '21.7 Hangout over',
        one(WALK, (h, now) => ({ ...longAgo(3)(h, now), guests: [...h.guests, AYESHA.id] })),
        () => at(WALK),
      ),
      board(
        '21.7 No place for you',
        one(WALK, () => ({ declined: [AYESHA.id] })),
        () => at(WALK),
      ),
      board('21.9 You are going, at a café', still, () => at(CHESS)),
      board(
        '21.9 You are going, somewhere else',
        one(FILMS, ({ guests }) => ({ guests: [...guests, AYESHA.id] })),
        () => at(FILMS),
      ),
      board('21.10 Your hangout, two people wait', twoWait, () => at(MINE)),
      board(
        '21.10 Your hangout, nobody waits',
        mine(() => ({ guests: [BILAL_PAGE] })),
        () => at(MINE),
      ),
      board(
        '21.10 Your hangout is over',
        mine((now) => ({
          startsAt: new Date(now - 2 * DAY_MS).toISOString(),
          guests: [BILAL_PAGE],
        })),
        () => at(MINE),
      ),
      board(
        '21.11 Requests',
        mine(() => ({ guests: [BILAL_PAGE], waiting: [OMAR_PAGE, MAHAM_PAGE] })),
        () => at(MINE, '/requests'),
      ),
      board('21.12 Requests, your hangout is full', full, () => at(MINE, '/requests')),
      board(
        '21.13 Requests, nobody waits',
        mine(() => ({ guests: [BILAL_PAGE, MAHAM_PAGE] })),
        () => at(MINE, '/requests'),
      ),
      board(
        '21.13 Requests, it has started',
        mine((now) => ({
          startsAt: new Date(now - HOUR_MS).toISOString(),
          guests: [BILAL_PAGE],
          waiting: [OMAR_PAGE],
        })),
        () => at(MINE, '/requests'),
      ),
      board('21.16 Change a hangout, nobody going', mine(), () => at(MINE, '/change')),
      board(
        '21.16 Change a hangout, two people going',
        mine(() => ({ guests: [BILAL_PAGE, MAHAM_PAGE] })),
        () => at(MINE, '/change'),
      ),
      board(
        '21.17 Cancel a hangout',
        mine(() => ({ guests: [BILAL_PAGE], waiting: [OMAR_PAGE] })),
        () => at(MINE, '', { ask: 'cancel' }),
      ),
      board('21.18 Leave, are you sure', still, () => at(CHESS, '', { ask: 'leave' })),
      board('21.19 Report a hangout', still, () => at(CHESS, '/report')),
      board('21.20 Report sent', still, () => at(CHESS, '/report', { sent: '1' })),
    ],
  },
];
