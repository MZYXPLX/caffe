// When an event may be held at a café (13.5, 13.8). The one place this rule lives: the organiser's
// time picker greys out what it refuses, and the data layer refuses the same. Hours that nobody
// confirmed never stop an event. The project owner may change it later (events outside opening hours),
// so change it here and nowhere else.

import { lahore, lahoreMidnight } from './lahore';

const MINUTE_MS = 60_000;

/** Opening hours in minutes after midnight; `closes` past 24 hours runs into the next day. */
export type CafeHours = {
  opens: number;
  closes: number;
  /**
   * The hours of each day, Sunday first, where the café has different ones (the server's). It wins
   * over the pair above. No hours on any day: nobody filled them in, and any time will do.
   */
  week?: { opens: number; closes: number }[][];
  /** False: general hours that the café never gave us ("Not confirmed"). Any time will do. */
  hoursConfirmed?: boolean;
};

/** The hours on the day `ms` falls in: empty on a closed day, null where any time will do. */
export function hoursOn(cafe: CafeHours, ms: number): { opens: number; closes: number }[] | null {
  if (cafe.hoursConfirmed === false) return null;
  if (!cafe.week) return [cafe];
  if (cafe.week.every((day) => day.length === 0)) return null;
  return cafe.week[lahore(ms).day]!;
}

/**
 * Whether an event from `startsAt` to `endsAt` (milliseconds) sits inside the café's hours: it starts at or
 * after opening and ends by closing. Looked at from the day before, for a café still open after midnight,
 * to the day it ends. Hours that touch are one stretch, so where a café is open day and night an event may
 * run past midnight. The server says the same (`private.inside_cafe_hours`).
 */
export function insideHours(cafe: CafeHours, startsAt: number, endsAt: number): boolean {
  if (endsAt <= startsAt) return false;
  const open: { from: number; to: number }[] = [];
  for (let day = lahoreMidnight(startsAt, -1); day < endsAt; day = lahoreMidnight(day, 1)) {
    const hours = hoursOn(cafe, day);
    if (!hours) return true;
    for (const { opens, closes } of hours) {
      open.push({ from: day + opens * MINUTE_MS, to: day + closes * MINUTE_MS });
    }
  }
  open.sort((a, b) => a.from - b.from);
  /** Until when it is open without a break, from the start of the event on. */
  let until = startsAt;
  for (const { from, to } of open) if (from <= until && to > until) until = to;
  return until >= endsAt;
}
