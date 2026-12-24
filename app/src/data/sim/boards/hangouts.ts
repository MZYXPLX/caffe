// Hangouts, boards 21.1 to 21.20 (the chat, 21.14 and 21.15, is with the chats). Ayesha is a verified
// woman. On most boards nobody asks or answers by themselves, so that a board stays as it opened; on
// "21.1 Hangouts tab, none of your own" they do, and a hangout can be played from start to end.
import { AYESHA, BILAL_PAGE, HIRA_PAGE, MAHAM_PAGE, OMAR_PAGE } from '../../invented';
import { playSignedOut } from '../actions';
import { setConnection } from '../connection';
import { worldNow } from '../counter';
import { newChat } from '../rules/chats';
import { SIM_MEETING_TERMS } from '../rules/pages';
import { CHESS, daysAfter, FILMS, newHangout, SKETCHING, WALK } from '../seed/hangouts';
import { NOT_STARTED } from '../seed/verification';
import { updateWorld } from '../store';
import { DAY_MS, HOUR_MS } from '../time';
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

/** A hangout of Ayesha's in three days, with its chat. */
export const mine =
  (how: (now: number) => Partial<SimHangout> = () => ({})) =>
  async () => {
    await still();
    updateWorld((world) => {
      const now = worldNow(world);
      const h = newHangout(MINE, AYESHA.id, daysAfter(now, 3, 17), {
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
          change(() => ({ hangouts: [] }));
        },
        tab,
      ),
      board('21.3 Start a hangout, as a woman', still, () => start()),
      board(
        '21.3 Start a hangout, as a man',
        checked({ state: 'approved', verified: true, saysWoman: false }),
        () => start(),
      ),
      board('21.3 Start a hangout, filled in', still, () => start({ board: 'filled' })),
      board('21.3 Start a hangout, a time that has passed', still, () => start({ board: 'past' })),
      board('21.4 Pick the place', still, () => start({ board: 'place' })),
      board('21.5 Hangout posted', mine(), () => start({ posted: MINE })),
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
      board('21.7 Hangout over', one(WALK, longAgo(3)), () => at(WALK)),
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
