// When an event may be held at a café (13.5, 13.8). The one place this rule lives: the organiser's
// time picker greys out what it refuses, and the data layer refuses the same. The project owner may
// change it later (events outside opening hours), so change it here and nowhere else.

const MINUTE_MS = 60_000;

/** Opening hours in minutes after midnight; `closes` past 24 hours runs into the next day. */
export type CafeHours = { opens: number; closes: number };

/** Midnight at the start of the day `ms` falls in, in the phone's time zone. */
function dayStart(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * Whether an event from `startsAt` to `endsAt` (milliseconds) sits inside the café's hours on the
 * day it starts: it starts at or after opening and ends by closing.
 */
export function insideHours(cafe: CafeHours, startsAt: number, endsAt: number): boolean {
  const day = dayStart(startsAt);
  const opens = day + cafe.opens * MINUTE_MS;
  const closes = day + cafe.closes * MINUTE_MS;
  return endsAt > startsAt && startsAt >= opens && endsAt <= closes;
}
