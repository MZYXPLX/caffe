// Which events the Communities tab shows where (12.1, 12.2): one on top, and the rest of the week under
// it. The one place this is decided, for the server's answers and for the simulated world.
//
// Somebody who is not verified knows only the day of an event, so nothing here may say more of the time:
// their events start at midnight and end with the day (./eventDay.ts), which puts those of one day in
// the order of their communities' names and keeps each until the day is over.
import { lahoreDay } from './eventDay';
import type { EventCard } from './types';

/** "Later this week": today and the six days after it. */
export const WEEK_DAYS = 7;

const startOf = (e: EventCard) => Date.parse(e.startsAt);

/**
 * The soonest first. Within a day the ones with a time come before those without, and these go by their
 * community and their name, as on the server.
 */
export const soonestFirst = (a: EventCard, b: EventCard): number =>
  lahoreDay(startOf(a)) - lahoreDay(startOf(b)) ||
  Number(a.dayOnly ?? false) - Number(b.dayOnly ?? false) ||
  startOf(a) - startOf(b) ||
  a.community.name.localeCompare(b.community.name) ||
  a.title.localeCompare(b.title);

/** The person has a place at it, or one that is held while they pay. */
const goes = ({ mine }: EventCard) => mine.status === 'going' || mine.status === 'held';

/**
 * `top`: the event of today, or of the first day that has one. The person's own come first (they go, or
 * it is of a community they are in, follow or run: `theirs`), then the next to start. It stays there
 * until it is over. `week`: every other event of the next seven days, of all communities.
 */
export function eventsTabOf(
  events: readonly EventCard[],
  theirs: (communityId: string) => boolean,
  now: number,
): { top: EventCard | null; week: EventCard[] } {
  const today = lahoreDay(now);
  // One that began before midnight and is still on is on today.
  const dayOf = (e: EventCard) => Math.max(today, lahoreDay(startOf(e)));
  const coming = events
    .filter((e) => e.phase !== 'cancelled' && Date.parse(e.endsAt) > now)
    .sort(soonestFirst);
  const first = coming[0];
  if (!first) return { top: null, week: [] };
  const top =
    coming.find((e) => dayOf(e) === dayOf(first) && (goes(e) || theirs(e.community.id))) ?? first;
  return {
    top,
    week: coming.filter((e) => e.id !== top.id && dayOf(e) < today + WEEK_DAYS),
  };
}
