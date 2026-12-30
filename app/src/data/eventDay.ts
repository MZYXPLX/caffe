// An event as a person may know it who may not know where it is: the day and the city or the
// neighbourhood, never a time or a café (docs/contracts/events-access.md). The server's answers, the
// simulated world and the phone's copies all make it the same way here.
import type { Cafe } from './types';

const DAY_MS = 24 * 3_600_000;
/** Lahore is UTC+5 all year. */
const LAHORE_MS = 5 * 3_600_000;

const midnight = (at: number) => lahoreDay(at) * DAY_MS - LAHORE_MS;

/** The start of the day in Lahore: a day without its time. */
export const dayOf = (at: string): string => new Date(midnight(Date.parse(at))).toISOString();

export const endOfDay = (at: string): string =>
  new Date(midnight(Date.parse(at)) + DAY_MS - 1000).toISOString();

/** The number of a day in Lahore, to count days and to compare them. */
export const lahoreDay = (at: number): number => Math.floor((at + LAHORE_MS) / DAY_MS);

/** What an event is called where its own title would give its café away; `names` are the café's. */
export const eventBy = (community: string, names: readonly (string | null | undefined)[]): string =>
  `An event by ${namesPlace(community, names) ? 'a community' : community}`;

/** What stands where the café would: only the neighbourhood, or the city. */
export const dayOnlyCafe = (area: string): Cafe => ({
  id: '',
  name: area,
  shortName: area,
  area,
  city: '',
});

/** Letters and digits only, so "Grove Coffee's" is still Grove Coffee. */
const plain = (text: string) =>
  ` ${text
    .toLowerCase()
    .replace(/['\u2019]s\b/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;

/** Whether a text has one of these names in it, as whole words. */
export const namesPlace = (text: string, names: readonly (string | null | undefined)[]): boolean =>
  names.some((name) => name && plain(name).trim() && plain(text).includes(plain(name)));
