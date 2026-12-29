// What the café sheet and the full café page say about a café (canvas 4a to 4f): whether it is
// open, closing soon or closed, its rating and rank or "New", and its two buttons. No
// drawing here, so the rules can be tested on their own.
// From the types file, not src/data: the invented data uses these rules too.
import { CHECK_IN_RADIUS_METRES, type MapCafe, type Place } from '../data/types';
import { isOpen, knownPunches, rewardReady, timeOfDay } from './map/cafes';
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

/** Beside hours nobody confirmed: the general ones, until the café tells its own (8.14, 8.16). */
export const NOT_CONFIRMED = 'Not confirmed';
const confirmed = (cafe: Pick<Hours, 'hoursConfirmed'>, text: string) =>
  cafe.hoursConfirmed === false ? `${text} · ${NOT_CONFIRMED}` : text;

/** An end of the day as the boards write it: "12 am". */
const closing = (minutes: number) => timeOfDay(minutes % DAY);

/**
 * "Open until 6 pm", "Closes at 6 pm, in 25 min", or "Closed now · opens 7:30 am", with "tomorrow"
 * once today's hours are over. General hours say that they are not confirmed.
 */
export function hoursLine(cafe: Hours & { walkMinutes?: number | null }, now: number): string {
  const closes = closing(cafe.closes);
  switch (hoursStatus(cafe, now)) {
    case 'open':
      return confirmed(
        cafe,
        allDay(cafe.opens, cafe.closes) ? 'Open 24 hours' : `Open until ${closes}`,
      );
    case 'closingSoon': {
      // Board 8.2: when the walk is longer than the time left, say so.
      const left = minutesToClose(cafe, now) ?? 0;
      const late = cafe.walkMinutes != null && cafe.walkMinutes > left;
      return `Closes at ${closes}, in ${left} min${late ? ', you may not make it' : ''}`;
    }
    case 'closed':
      return confirmed(
        cafe,
        `Closed now · opens ${timeOfDay(cafe.opens)}${now >= cafe.opens ? ' tomorrow' : ''}`,
      );
  }
}

const allDay = (opens: number, closes: number) => closes - opens >= DAY;

/** "7:30 am to 6 pm", or "Open 24 hours". */
export const hoursText = (opens: number, closes: number) =>
  allDay(opens, closes) ? 'Open 24 hours' : `${timeOfDay(opens)} to ${closing(closes)}`;

/** Today's hours on the full page: "Today 12 pm to 12 am · Not confirmed". */
export const todayText = (cafe: Hours) =>
  confirmed(
    cafe,
    allDay(cafe.opens, cafe.closes)
      ? 'Open 24 hours today'
      : `Today ${hoursText(cafe.opens, cafe.closes)}`,
  );

/** "128 reviews". */
export const reviewsText = (reviews: number) =>
  `${reviews} ${reviews === 1 ? 'review' : 'reviews'}`;

/** "#2 in Gulberg"; null without a rank. */
export const rankText = ({ rank }: Pick<MapCafe, 'rank'>) =>
  rank ? `#${rank.inArea} in ${rank.area}` : null;

/**
 * "42 visits in the last 30 days", to everybody. The server gives a number from 10 on, else null, and
 * a café nobody told us about says nothing.
 */
export const visitsText = ({ visits30Days }: Pick<MapCafe, 'visits30Days'>) =>
  visits30Days ? `${visits30Days} visits in the last 30 days` : null;

/** "4 min walk", or nothing with location off. */
export const walkText = (walkMinutes: number | null) =>
  walkMinutes === null ? null : `${walkMinutes} min walk`;

/**
 * The chip beside a café's name: open, closing soon or closed. None on hours nobody confirmed, which
 * the line under the name says (8.14, 8.16).
 */
export const statusChip = (cafe: Hours, now: number): HoursStatus | null =>
  cafe.hoursConfirmed === false ? null : hoursStatus(cafe, now);

/** 8.14 and 8.16: said plainly, for a café without a card is not a lesser one. */
export const NO_CARD_HERE = 'No punch card here yet';
/** What stays once a person asked for a card there (8.15). */
export const thanksForAsking = (cafeName: string) =>
  `Thanks for asking. We'll tell you if ${cafeName} gets one.`;

/**
 * The words of a café's punch card on its sheet and page. `held`: the person has one, so it is pink.
 * `have` is null-safe: while a kept copy cannot say, the cups are all still to come and there is no
 * count. `gives` is the café's own words for a full card, where they are known.
 */
export function cardWords(
  cafe: Pick<MapCafe, 'shortName' | 'punches' | 'rewardReady'> & { slots: number },
  gives = `${cafe.slots} punches = 1 free drink`,
): {
  held: boolean;
  have: number;
  line: string;
  /** "4 of 6". */
  count: string | null;
  /** Both in one, for the largest text (8.27): "2 more, 4 of 6". */
  short: string | null;
  gives: string;
  givesSpoken: string;
  spoken: string;
} {
  const { shortName, slots, punches } = cafe;
  const givesSpoken = gives.replace(' = ', ' is ');
  const words = { gives, givesSpoken };
  if (punches === null) {
    const spoken = `${shortName} punch card, ${givesSpoken}. You have none here yet`;
    return { ...words, held: false, have: 0, line: gives, count: null, short: null, spoken };
  }
  if (knownPunches(cafe) === null) {
    const spoken = `Your ${shortName} punch card.`;
    return { ...words, held: true, have: 0, line: 'Your card', count: null, short: null, spoken };
  }
  const count = `${punches} of ${slots}`;
  const ready = rewardReady(cafe);
  const left = slots - punches;
  const line = ready ? 'Reward ready' : `${left} more for your reward`;
  return {
    ...words,
    held: true,
    have: punches,
    line,
    count,
    short: ready ? line : `${left} more, ${count}`,
    spoken: `Your ${shortName} punch card, ${count} punches, ${ready ? 'reward ready' : line}.`,
  };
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
 * The café a punch card's code is for (8.5): the nearest of the brand's within 150 m; with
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

/** Within 150 m of the café. */
export function isHere(position: Place | null, cafe: Place): boolean {
  return position !== null && distanceMetres(position, cafe) <= CHECK_IN_RADIUS_METRES;
}

/** A button of a café's sheet and page. */
export type CafeButton = 'showCard' | 'route' | 'plan';

/**
 * The two buttons of a café, the same on the sheet and on the page, the main one first
 * (docs/LAUNCH-FLOWS.md, the table in flow 5). Within 150 m, closed or not: hours can be wrong.
 *
 * | Where the person is | With a punch card | Without one |
 * |---|---|---|
 * | Further away, or not known | Route, Plan a hangout | the same |
 * | Within 150 m | Show my card, Plan a hangout | as further away |
 *
 * Check in, Start a hangout and Open your hangout add their rows of that table with pieces 3a and 4.
 */
export function cafeButtons(
  position: Place | null,
  cafe: Pick<MapCafe, 'lat' | 'lon' | 'slots'>,
): [CafeButton, CafeButton] {
  return isHere(position, cafe) && hasCard(cafe) ? ['showCard', 'plan'] : ['route', 'plan'];
}

/** What the sheet hands to the map. The rest it does itself. 'checkIn' waits for piece 3a. */
export type MainAction = 'checkIn' | 'turnOnLocation';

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
