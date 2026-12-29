// What the café sheet and the full café page say about a café (canvas 4a to 4f): whether it is
// open, closing soon or closed, its rating and rank or "New", and the one main action. No
// drawing here, so the rules can be tested on their own.
// From the types file, not src/data: the invented data uses these rules too.
import { CHECK_IN_RADIUS_METRES, type MapCafe, type MapEvent, type Place } from '../data/types';
import { routeLabel } from './directions';
import { isOpen, timeOfDay } from './map/cafes';
import { toGround } from './map/geo';

/** A café is ranked from this many reviews; before that it shows "New" (CLAUDE.md, Ranking). */
export const RANKED_FROM_REVIEWS = 5;

/**
 * "Closing soon" from this many minutes before closing (canvas 4b draws 25 min). A working
 * choice: the rules do not set it.
 */
export const CLOSING_SOON_MINUTES = 30;

const DAY = 24 * 60;

export const isRanked = (cafe: Pick<MapCafe, 'reviews'>) => cafe.reviews >= RANKED_FROM_REVIEWS;

/** Whether the café has a punch card. Only then are there slots, punches, a reward, staff and events. */
export const hasCard = <T extends Pick<MapCafe, 'slots'>>(cafe: T): cafe is T & { slots: number } =>
  cafe.slots !== null;

export type HoursStatus = 'open' | 'closingSoon' | 'closed';

/** Minutes until the café closes, while it is open; null when it is closed. */
export function minutesToClose(
  cafe: Pick<MapCafe, 'opens' | 'closes'>,
  now: number,
): number | null {
  if (!isOpen(cafe, now)) return null;
  // Past midnight, a café that closes after it is still on yesterday's hours.
  const today = cafe.closes > DAY && now < cafe.closes - DAY ? now + DAY : now;
  return cafe.closes - today;
}

type Hours = Pick<MapCafe, 'opens' | 'closes' | 'hoursConfirmed'>;

/** Hours that nobody confirmed are never "closing soon". */
export function hoursStatus(cafe: Hours, now: number): HoursStatus {
  const left = minutesToClose(cafe, now);
  if (left === null) return 'closed';
  return left <= CLOSING_SOON_MINUTES && cafe.hoursConfirmed !== false ? 'closingSoon' : 'open';
}

/**
 * "Open until 6 pm", "Closing at 6 pm, in 25 min", or "Closed now · opens 7:30 am", with
 * "tomorrow" once today's hours are over.
 */
export function hoursLine(cafe: Hours & { walkMinutes?: number | null }, now: number): string {
  const closes = timeOfDay(cafe.closes % DAY || DAY);
  switch (hoursStatus(cafe, now)) {
    case 'open':
      return `Open until ${closes}`;
    case 'closingSoon': {
      // Board 8.2: when the walk is longer than the time left, say so.
      const left = minutesToClose(cafe, now) ?? 0;
      const late = cafe.walkMinutes != null && cafe.walkMinutes > left;
      return `Closing at ${closes}, in ${left} min${late ? ', you may not make it' : ''}`;
    }
    case 'closed':
      return `Closed now · opens ${timeOfDay(cafe.opens)}${now >= cafe.opens ? ' tomorrow' : ''}`;
  }
}

/** "7:30 am to 6 pm". */
export const hoursText = (opens: number, closes: number) =>
  `${timeOfDay(opens)} to ${timeOfDay(closes % DAY || DAY)}`;

/** "4.6 (128) · #2 in Gulberg", or "New, not ranked yet" under 5 reviews. */
export function ratingText(cafe: Pick<MapCafe, 'rating' | 'reviews' | 'rank'>): string {
  if (!isRanked(cafe) || cafe.rating === null) return 'New, not ranked yet';
  const stars = `${cafe.rating.toFixed(1)} (${cafe.reviews})`;
  return cafe.rank ? `${stars} · #${cafe.rank.inArea} in ${cafe.rank.area}` : stars;
}

/** "4 min walk", or nothing with location off. */
export const walkText = (walkMinutes: number | null) =>
  walkMinutes === null ? null : `${walkMinutes} min walk`;

/** The chips beside a café's name: its hours, and "New" until it is ranked (canvas 4a to 4d). */
export function statusChips(
  cafe: Hours & Pick<MapCafe, 'reviews'>,
  now: number,
): ('open' | 'closingSoon' | 'closed' | 'new')[] {
  const hours = hoursStatus(cafe, now);
  return isRanked(cafe) ? [hours] : [hours, 'new'];
}

/** Metres between two spots, on the flat ground the map uses (fine within a city). */
export function distanceMetres(a: Place, b: Place): number {
  const { east, north } = toGround(b, a);
  return Math.hypot(east, north);
}

/** A working walking pace, in metres a minute in a straight line (D25 is still open). */
export const METRES_A_MINUTE = 78;

/** How far a place is on foot: at least a minute. */
export function walkMinutesTo(position: Place, cafe: Place): number {
  return Math.max(1, Math.round(distanceMetres(position, cafe) / METRES_A_MINUTE));
}

/**
 * The café a punch card's Check in is for (8.5): the nearest of the brand's within 150 m; with
 * location off, the first of them. Null when all are further away.
 */
export function cardCheckInAt<T extends { place: Place | null }>(
  cafes: readonly T[],
  position: Place | null,
): T | null {
  if (!position) return cafes[0] ?? null;
  const near = cafes.flatMap((cafe) =>
    cafe.place && isHere(position, cafe.place)
      ? [{ cafe, metres: distanceMetres(position, cafe.place) }]
      : [],
  );
  return near.sort((a, b) => a.metres - b.metres)[0]?.cafe ?? null;
}

/** Within 150 m of the café, where "Check in" becomes the main action. */
export function isHere(position: Place | null, cafe: Place): boolean {
  return position !== null && distanceMetres(position, cafe) <= CHECK_IN_RADIUS_METRES;
}

/**
 * A scan at an event counts from this many minutes before its start to its end (CLAUDE.md,
 * Events). The world's rule is `SCAN_FROM_MS` in data/sim/rules/communities; a test keeps the two
 * the same.
 */
export const EVENT_CHECK_IN_FROM_MINUTES = 30;

/**
 * Whether an event at this café is on for checking in now: today, from 30 minutes before its
 * start to its end. `now` is minutes after midnight, as the map's events count theirs.
 */
export function eventOnForCheckIn(
  events: readonly Pick<MapEvent, 'cafeId' | 'day' | 'starts' | 'ends'>[],
  cafeId: string,
  now: number,
): boolean {
  return events.some(
    (e) =>
      e.cafeId === cafeId &&
      e.day === 0 &&
      now >= e.starts - EVENT_CHECK_IN_FROM_MINUTES &&
      now < e.ends,
  );
}

/**
 * The one main action (CLAUDE.md, Check-in): "Check in" only within 150 m of the café, and
 * "Route" elsewhere, which opens Google Maps with the walk (lib/directions.ts). At a closed café,
 * check-in waits for opening time, unless an event there is on for checking in (D73): an event can
 * run past the café's hours, and the café keeps its closed look. With location off the action is
 * to turn it on.
 */
export type MainAction = 'checkIn' | 'checkInLater' | 'route' | 'turnOnLocation';

export function mainAction(
  position: Place | null,
  cafe: Pick<MapCafe, 'id' | 'lat' | 'lon' | 'opens' | 'closes'>,
  now: number,
  events: readonly Pick<MapEvent, 'cafeId' | 'day' | 'starts' | 'ends'>[] = [],
): MainAction {
  if (position === null) return 'turnOnLocation';
  if (!isHere(position, cafe)) return 'route';
  if (isOpen(cafe, now) || eventOnForCheckIn(events, cafe.id, now)) return 'checkIn';
  return 'checkInLater';
}

/** The words on the main action's button. */
export function mainActionLabel(
  action: MainAction,
  cafe: Pick<MapCafe, 'shortName' | 'opens' | 'walkMinutes'>,
): string {
  switch (action) {
    case 'checkIn':
      return `Check in at ${cafe.shortName}`;
    case 'checkInLater':
      return `Check in opens at ${timeOfDay(cafe.opens)}`;
    case 'route':
      return routeLabel(cafe.walkMinutes);
    case 'turnOnLocation':
      return 'Turn on location';
  }
}

/** A drag on the café sheet this far up opens the full page; this far down puts it away. */
export const SHEET_OPEN_DRAG = 40;
export const SHEET_CLOSE_DRAG = 80;
/** A flick this fast (px per ms) counts, however short. */
const FLICK = 0.5;

/** What a finished drag on the café sheet does: open the full page, put the sheet away, or nothing. */
export function afterSheetDrag(dy: number, vy: number): 'open' | 'close' | 'stay' {
  if (dy <= -SHEET_OPEN_DRAG || (dy < 0 && vy <= -FLICK)) return 'open';
  if (dy >= SHEET_CLOSE_DRAG || (dy > 0 && vy >= FLICK)) return 'close';
  return 'stay';
}
