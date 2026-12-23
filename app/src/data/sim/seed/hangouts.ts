// The hangouts part at the start of the world: the one Ayesha goes to, whose chat the chats part has,
// and three that anybody can ask to join. All of it is invented.
import { AYESHA, BILAL_PAGE, HIRA_PAGE, MAHAM_PAGE, OMAR_PAGE } from '../../invented';
import type { HangoutsPart, SimHangout } from '../types';
import { GROUP_CHAT } from './chats';

export const CHESS = 'hangout-chess';
export const WALK = 'hangout-walk';
export const SKETCHING = 'hangout-sketching';
export const FILMS = 'hangout-films';

/** A moment so many calendar days after `start`, at a time of day. */
export function daysAfter(start: number, days: number, hour: number, minute = 0): string {
  const d = new Date(start);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, hour, minute).toISOString();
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
    newHangout(SKETCHING, MAHAM_PAGE, daysAfter(start, 4, 11), {
      title: 'Sketching in good light',
      womenOnly: true,
      people: 3,
      place: { kind: 'cafe', cafeId: 'lantern' },
    }),
    newHangout(FILMS, HIRA_PAGE, daysAfter(start, 9, 19), {
      title: 'Bad films, good snacks',
      people: 6,
      place: { kind: 'elsewhere', name: 'My place, the blue gate', area: 'Model Town' },
      guests: [OMAR_PAGE, MAHAM_PAGE],
    }),
  ],
  reports: [],
  quiet: false,
  seq: 0,
});
