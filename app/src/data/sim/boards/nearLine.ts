// Boards of the line above the map and the list behind it (5.18 to 5.21, 21.29, 21.33, 21.34). Ayesha stands in
// Gulberg III. Omar is her friend, and Bilal, Hira and Maham are not.
import { BILAL_PAGE, HIRA_PAGE, MAHAM_PAGE, OMAR_PAGE, ZAIN_PAGE } from '../../invented';
import { setLocation } from '../actions';
import { setConnection } from '../connection';
import { worldNow } from '../counter';
import { daysAfter, newHangout } from '../seed/hangouts';
import { updateWorld } from '../store';
import type { HangoutsPart, SimHangout } from '../types';
import { setMyVerification } from '../verificationSource';
import { mine, still } from './hangouts';
import { board, explore, SPOT, type BoardSection } from './kit';

const change = (how: (part: HangoutsPart, now: number) => Partial<HangoutsPart>) =>
  updateWorld((world) => ({
    hangouts: { ...world.hangouts, ...how(world.hangouts, worldNow(world)) },
  }));

/** Three this week in Gulberg, one of them for women. */
const planned = (now: number): SimHangout[] => [
  newHangout('near-crosswords', HIRA_PAGE, daysAfter(now, 1, 18), {
    title: 'Crosswords and flat whites',
    people: 3,
    place: { kind: 'cafe', cafeId: 'fernhouse' },
  }),
  newHangout('near-sketching', MAHAM_PAGE, daysAfter(now, 2, 16), {
    title: 'Sketching at a café',
    womenOnly: true,
    place: { kind: 'cafe', cafeId: 'lantern' },
  }),
  newHangout('near-chess', BILAL_PAGE, daysAfter(now, 4, 19), {
    title: 'Chess, slowly',
    people: 2,
    guests: [ZAIN_PAGE],
    place: { kind: 'cafe', cafeId: 'grove-coffee' },
  }),
];

/** Ayesha in Gulberg III with these on, and `on`: the ones that are on now, by who started them. */
const around =
  (which: (now: number) => SimHangout[], on: string[] = []) =>
  async () => {
    await setLocation(SPOT);
    await still();
    change((part, now) => ({
      hangouts: which(now),
      regulars: part.regulars.filter((one) => on.includes(one.by)),
    }));
  };
const notVerified =
  (which: (now: number) => SimHangout[], how: Parameters<typeof setMyVerification>[0] = {}) =>
  async () => {
    await around(which)();
    await setMyVerification(how);
  };
const none = () => [];

const LONG = 'A very long walk, then a very long coffee, for slow talkers';

export const NEAR_SECTIONS: BoardSection[] = [
  {
    title: 'The line above the map',
    note: 'What is on around you, and the list behind it. The list is up on most of these: swipe it down, or tap the map, to put it away.',
    boards: [
      board('5.18 The line above the map', around(planned), () => explore()),
      board('5.18 The list behind the line', around(planned), () => explore('near')),
      board(
        '5.18 The line, one hangout',
        around((now) => planned(now).slice(0, 1)),
        () => explore(),
      ),
      board(
        '5.18 The list, a very long title',
        around((now) => [
          { ...planned(now)[1]!, title: LONG },
          ...Array.from({ length: 7 }, (_, i) => ({
            ...planned(now)[0]!,
            id: `near-more-${i}`,
            startsAt: daysAfter(now, 3, 12 + i),
          })),
        ]),
        () => explore('near'),
      ),
      board(
        '5.18 The list, with your own planned',
        async () => {
          await around(planned)();
          await mine()();
        },
        () => explore('near'),
      ),
      board('5.18 The line, 360 wide', around(planned), () => explore('narrow')),
      board(
        '5.18 The line, location off',
        async () => {
          await around(planned)();
          await setLocation({ kind: 'off' });
        },
        () => explore(),
      ),
      board(
        '5.18 No line without internet',
        async () => {
          await around(planned)();
          await setConnection('offline');
        },
        () => explore(),
      ),
      board('5.19 The list, not verified', notVerified(planned), () => explore('near')),
      board('5.19 The line, only events', notVerified(none), () => explore()),
      board(
        '5.19 The list, your video is being checked',
        notVerified(planned, { state: 'waiting' }),
        () => explore('near'),
      ),
      board('5.20 The list, not verified, pulled up', notVerified(planned), () =>
        explore('nearAll'),
      ),
      board('5.21 The list, the last hangout was cancelled', around(none), () => explore('near')),
      board('5.21 No line with nothing on', around(none), () => explore()),
      board('21.33 What other people see on the map', around(none, [BILAL_PAGE]), () => explore()),
      board('21.34 The list, one on now', around(planned, [BILAL_PAGE]), () => explore('near')),
      board("21.34 The list, a friend's on now", around(planned, [OMAR_PAGE]), () =>
        explore('near'),
      ),
      board(
        "21.34 The list, not verified, a friend's on now",
        async () => {
          await around(planned, [OMAR_PAGE])();
          await setMyVerification({});
        },
        () => explore('near'),
      ),
    ],
  },
];
