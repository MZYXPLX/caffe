// When an event may be held at a café (13.5, 13.8). The one place this rule lives: the organiser's
// time picker greys out what it refuses, and the data layer refuses the same. Hours that nobody
// confirmed never stop an event. The project owner may change it later (events outside opening hours),
// so change it here and nowhere else.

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

/** Midnight at the start of the day `ms` falls in, in the phone's time zone. */
function dayStart(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** The hours on the day `ms` falls in: empty on a closed day, null where any time will do. */
export function hoursOn(cafe: CafeHours, ms: number): { opens: number; closes: number }[] | null {
  if (cafe.hoursConfirmed === false) return null;
  if (!cafe.week) return [cafe];
  if (cafe.week.every((day) => day.length === 0)) return null;
  return cafe.week[new Date(ms).getDay()]!;
}

/**
 * Whether an event from `startsAt` to `endsAt` (milliseconds) sits inside the café's hours on the
 * day it starts: it starts at or after opening and ends by closing. With the hours of each day, one
 * after midnight may also sit inside the hours of the day before.
 */
export function insideHours(cafe: CafeHours, startsAt: number, endsAt: number): boolean {
  if (endsAt <= startsAt) return false;
  const day = dayStart(startsAt);
  const days = cafe.week ? [day, dayStart(day - 1)] : [day];
  return days.some((from) => {
    const hours = hoursOn(cafe, from);
    return (
      !hours ||
      hours.some(
        ({ opens, closes }) =>
          startsAt >= from + opens * MINUTE_MS && endsAt <= from + closes * MINUTE_MS,
      )
    );
  });
}
