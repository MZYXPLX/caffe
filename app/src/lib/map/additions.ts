// Which additions a café shows on the map (boards 4.3 to 4.5; CLAUDE.md, Café icons; D71): the
// first two that are true, in this order: reward ready, event tonight, closing soon, busy, top
// rated, popular, new. Top rated and popular show only in neighbourhoods with 10 or more cafés, with a
// punch card or without. Nothing here is paid for.
import type { MapCafe, MapEvent } from '../../data';
import { ADDITIONS, MOST_ADDITIONS, type Addition } from '../cafeIcon/additions';
import { isOpen, rewardReady } from './cafes';

/** Closing soon: closes in this many minutes or fewer. */
export const CLOSING_SOON_MINUTES = 30;
/** Busy: this many check-ins or more in the last hour. */
export const BUSY_CHECK_INS = 10;
/** Top rated and popular: the top this many in the neighbourhood. */
export const TOP_PLACES = 3;
/** Top rated needs this many reviews. */
export const TOP_RATED_REVIEWS = 5;
/** Top rated and popular show only where a neighbourhood has this many cafés. */
export const BIG_AREA = 10;
/** New: the first this many days after a café gets its punch card. */
export const NEW_DAYS = 30;

const DAY = 24 * 60;

/** Minutes until the café closes, if it is open now. */
function minutesToClose(cafe: Pick<MapCafe, 'opens' | 'closes'>, now: number): number | null {
  if (!isOpen(cafe, now)) return null;
  // A café that closes past midnight has `closes` above a day.
  const at = cafe.closes > DAY && now < cafe.closes - DAY ? now + DAY : now;
  return cafe.closes - at;
}

export type AdditionContext = {
  /** Minutes after midnight, now. */
  now: number;
  /** Events at this café; only tonight's count. */
  events: readonly Pick<MapEvent, 'day' | 'ends'>[];
  /** Every café on the map, to rank this one among its neighbours by check-ins. */
  cafes: readonly MapCafe[];
};

/** Everything that is true of a café now, in the order that decides which show. */
export function trueAdditions(cafe: MapCafe, { now, events, cafes }: AdditionContext): Addition[] {
  const activity = cafe.activity;
  const big = (activity?.cafesInArea ?? 0) >= BIG_AREA;
  const left = minutesToClose(cafe, now);
  const open = left !== null;
  // Only where the server has not said it: this looks at every café on the map.
  const amongMostVisited = () =>
    cafes
      .filter((other) => other.area === cafe.area)
      .sort(
        (a, b) =>
          (b.activity?.checkInsThisMonth ?? 0) - (a.activity?.checkInsThisMonth ?? 0) ||
          a.id.localeCompare(b.id),
      )
      .slice(0, TOP_PLACES)
      .some((other) => other.id === cafe.id);
  const facts: Record<Addition, boolean> = {
    reward: rewardReady(cafe),
    event: events.some((event) => event.day === 0 && event.ends > now),
    // Never by hours that nobody confirmed.
    closing: left !== null && left <= CLOSING_SOON_MINUTES && cafe.hoursConfirmed !== false,
    busy: open && (activity?.checkInsLastHour ?? 0) >= BUSY_CHECK_INS,
    top:
      big &&
      cafe.reviews >= TOP_RATED_REVIEWS &&
      cafe.rank !== null &&
      cafe.rank.inArea <= TOP_PLACES,
    // The string of lights is lit only while the café is open (4.2, 8.3).
    popular:
      open &&
      (activity?.popular ?? (big && (activity?.checkInsThisMonth ?? 0) > 0 && amongMostVisited())),
    new: activity?.daysSinceJoined != null && activity.daysSinceJoined < NEW_DAYS,
  };
  return ADDITIONS.filter((kind) => facts[kind]);
}

/** The additions drawn on a café: the first two that are true. */
export function cafeAdditions(cafe: MapCafe, context: AdditionContext): Addition[] {
  return trueAdditions(cafe, context).slice(0, MOST_ADDITIONS);
}
