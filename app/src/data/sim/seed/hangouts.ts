// The hangouts part at the start of the world: the one Ayesha goes to, whose chat the chats part has,
// others to ask for in several parts of the city, and four that are on whenever somebody looks. Between
// them they are every row of "Who sees what in a hangout" (LAUNCH-FLOWS.md, flow 13). All of it is
// invented.
import { lahore, lahoreMoment } from '../../../lib/lahore';
import {
  AYESHA,
  BILAL_PAGE,
  HIRA_PAGE,
  MAHAM_PAGE,
  NOOR_PAGE,
  OMAR_PAGE,
  SANA_PAGE,
  ZAIN_PAGE,
  ZARA_PAGE,
} from '../../invented';
import { MINUTE_MS } from '../time';
import type { HangoutsPart, SimHangout } from '../types';
import { GROUP_CHAT } from './chats';

export const CHESS = 'hangout-chess';
export const WALK = 'hangout-walk';
export const SKETCHING = 'hangout-sketching';
export const FILMS = 'hangout-films';
export const READING = 'hangout-reading';
export const DRAFTS = 'hangout-drafts';
/** Of Zara, who blocked Ayesha. */
export const WINDOW = 'hangout-window';

/** On now: a friend's, a stranger's, one for women, and one of Zara's. */
export const FRIEND_NOW = 'hangout-friend-now';
export const STRANGER_NOW = 'hangout-stranger-now';
export const WOMEN_NOW = 'hangout-women-now';
export const ZARA_NOW = 'hangout-zara-now';

/** A moment so many calendar days after `start`, at a time of day. */
export function daysAfter(start: number, days: number, hour: number, minute = 0): string {
  const { year, month, date } = lahore(start);
  return new Date(lahoreMoment(year, month, date + days, hour, minute)).toISOString();
}

export const newHangout = (
  id: string,
  by: string,
  startsAt: string,
  rest: Partial<SimHangout> & Pick<SimHangout, 'title' | 'place'>,
): SimHangout => ({
  id,
  by,
  startsAt,
  now: null,
  people: 4,
  womenOnly: false,
  chatId: `chat-${id}`,
  cancelledAt: null,
  guests: [],
  waiting: [],
  declined: [],
  ...rest,
});

export const seedHangouts = (start: number): HangoutsPart => ({
  hangouts: [
    newHangout(CHESS, BILAL_PAGE, daysAfter(start, 1, 16), {
      title: 'Coffee and chess',
      place: { kind: 'cafe', cafeId: 'grove-coffee' },
      chatId: GROUP_CHAT,
      guests: [AYESHA.id, MAHAM_PAGE],
    }),
    newHangout(WALK, OMAR_PAGE, daysAfter(start, 2, 18, 30), {
      title: 'A walk after work',
      place: { kind: 'elsewhere', name: 'The gate by the old banyan tree', area: 'Gulberg III' },
      guests: [BILAL_PAGE],
    }),
    newHangout(WINDOW, ZARA_PAGE, daysAfter(start, 2, 19), {
      title: 'The table by the window',
      place: { kind: 'cafe', cafeId: 'juniper' },
    }),
    newHangout(READING, ZAIN_PAGE, daysAfter(start, 3, 17), {
      title: 'Read a chapter, then talk',
      place: { kind: 'cafe', cafeId: 'tidewater' },
      guests: [SANA_PAGE],
    }),
    newHangout(SKETCHING, MAHAM_PAGE, daysAfter(start, 4, 11), {
      title: 'Sketching in good light',
      womenOnly: true,
      people: 3,
      place: { kind: 'cafe', cafeId: 'lantern' },
    }),
    // Garden Town has two cafés, so only the city is said.
    newHangout(DRAFTS, SANA_PAGE, daysAfter(start, 5, 18), {
      title: 'Bring a first draft',
      place: { kind: 'cafe', cafeId: 'quince' },
    }),
    newHangout(FILMS, HIRA_PAGE, daysAfter(start, 9, 19), {
      title: 'Bad films, good snacks',
      people: 6,
      place: { kind: 'elsewhere', name: 'My place, the blue gate', area: 'Model Town' },
      guests: [OMAR_PAGE, MAHAM_PAGE],
    }),
  ],
  regulars: [
    {
      id: FRIEND_NOW,
      by: OMAR_PAGE,
      title: 'Coffee and bad films',
      people: 3,
      womenOnly: false,
      guests: [],
      cafeId: 'fernhouse',
      // With his check-in (../rules/checkIns).
      from: 20 * MINUTE_MS,
    },
    {
      id: STRANGER_NOW,
      by: BILAL_PAGE,
      title: 'Best of three',
      people: 2,
      womenOnly: false,
      guests: [ZAIN_PAGE],
      cafeId: 'larkspur',
      from: 50 * MINUTE_MS,
    },
    {
      id: WOMEN_NOW,
      by: NOOR_PAGE,
      title: 'Tea and a slow hour',
      people: 4,
      womenOnly: true,
      guests: [SANA_PAGE],
      cafeId: 'brambling',
      from: 95 * MINUTE_MS,
    },
    {
      id: ZARA_NOW,
      by: ZARA_PAGE,
      title: 'Cake for three',
      people: 3,
      womenOnly: false,
      guests: [],
      cafeId: 'grove-coffee',
      from: 5 * MINUTE_MS,
    },
  ],
  reports: [],
  quiet: false,
  seq: 0,
});
