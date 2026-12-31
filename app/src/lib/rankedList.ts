// What the café list and search say about a café (boards 8.7, 8.8 and 8.21): its score and place or
// "New", the walk, its area and hours, the spoken row, and the line over the list. No drawing here, so
// the rules can be tested on their own.
// From the types file, not src/data: the invented data uses these rules too.
import type { Explore, MapCafe, RankedCafes } from '../data/types';
import { isRanked } from './cafe';
import type { ListOrder } from './cafeList';
import {
  cafesWord,
  NOT_CONFIRMED,
  rewardReady,
  statusText,
  subLine,
  walkText,
  walkTime,
  withEvents,
  type Filters,
} from './map/cafes';

/** "1 café", "1,204 cafés": a city has more than a thousand. */
export const countWords = (n: number) => `${n.toLocaleString('en-GB')} ${cafesWord(n)}`;

/** Cafés are ranked in their neighbourhood and across the whole city. */
export type RankScale = 'area' | 'city';

export const scaleOf = (list: Pick<RankedCafes, 'area'>): RankScale =>
  list.area === null ? 'city' : 'area';

/** A café's place on that scale; null until it has 5 reviews and is ranked: it shows "New". */
export function placeIn(cafe: Pick<MapCafe, 'rank' | 'reviews'>, scale: RankScale): number | null {
  if (!cafe.rank || !isRanked(cafe)) return null;
  return scale === 'area' ? cafe.rank.inArea : cafe.rank.inCity;
}

/** Ranked cafés best first, then the cafés too new to rank, the most reviewed first. */
export function rankOrder<T extends Pick<MapCafe, 'rank' | 'reviews' | 'name'>>(
  cafes: readonly T[],
  scale: RankScale,
): T[] {
  return [...cafes].sort((a, b) => {
    const pa = placeIn(a, scale);
    const pb = placeIn(b, scale);
    if (pa !== null && pb !== null) return pa - pb;
    if (pa !== null || pb !== null) return pa !== null ? -1 : 1;
    return b.reviews - a.reviews || a.name.localeCompare(b.name);
  });
}

/**
 * The place each café of a top rated list has in it: in the city, in its one neighbourhood, or among
 * the cafés of several ("Gulberg"), which are counted here. Null for one too new to rank. Give it the
 * whole list, not what a filter leaves: a filter never moves a café up.
 */
export function placesIn(
  cafes: readonly MapCafe[],
  areas?: readonly string[],
): (cafe: MapCafe) => number | null {
  if (!areas) return (cafe) => placeIn(cafe, 'city');
  if (areas.length === 1) return (cafe) => placeIn(cafe, 'area');
  const nth = new Map<number, number>();
  cafes
    .map((cafe) => placeIn(cafe, 'city'))
    .filter((place) => place !== null)
    .sort((a, b) => a - b)
    .forEach((place, i) => nth.has(place) || nth.set(place, i + 1));
  return (cafe) => nth.get(placeIn(cafe, 'city') ?? 0) ?? null;
}

/** What a top rated list puts in front of its cafés: each one's place, how long the longest is, and what of. */
export type TopRated = { placeOf: (cafe: MapCafe) => number | null; digits: number; of: string };

export function topOf(
  cafes: readonly MapCafe[],
  areas: readonly string[] | undefined,
  of: string,
): TopRated {
  const placeOf = placesIn(cafes, areas);
  const last = cafes.reduce((most, cafe) => Math.max(most, placeOf(cafe) ?? 0), 0);
  return { placeOf, digits: String(last).length, of };
}

/** "4.6", or null for a café under 5 reviews: it shows "New" in place of its score. */
export const scoreText = (cafe: Pick<MapCafe, 'rating' | 'reviews'>): string | null =>
  isRanked(cafe) && cafe.rating !== null ? cafe.rating.toFixed(1) : null;

type Hours = Pick<MapCafe, 'opens' | 'closes' | 'hoursConfirmed'>;

/** The hours as the boards write them: "Open until 12 am", and "Not confirmed" for the general ones. */
const hoursParts = (cafe: Hours, now: number): (string | null)[] => [
  statusText(cafe, now),
  cafe.hoursConfirmed === false ? NOT_CONFIRMED : null,
];

/**
 * "4 min · Open until 6 pm", or with location off only the hours. A café outside the area the list is
 * about says where it is: "12 min · Cantt · Open until 1 am". No line starts with a dot, and an hour
 * never breaks before its am or pm.
 */
export const rowMeta = (
  cafe: Pick<MapCafe, 'area' | 'walkMinutes'> & Hours,
  now: number,
  withArea: boolean,
): string =>
  [walkTime(cafe.walkMinutes), withArea ? cafe.area : null, ...hoursParts(cafe, now)]
    .filter(Boolean)
    .join(' · ')
    .replace(/ (?=·|[ap]m\b)/g, '\u00a0');

/**
 * What a screen reader says for a row: "Grove Coffee, your card, 4 min walk, open until 6 pm, rated 4.6,
 * number 2 in Gulberg". `place` is the number in front of a top rated row, and of what.
 */
export function spokenRow(
  cafe: MapCafe,
  now: number,
  { withArea, place }: { withArea: boolean; place?: { number: number | null; of: string } },
): string {
  const score = scoreText(cafe);
  const number = place ? place.number : placeIn(cafe, 'area');
  return [
    cafe.name,
    rewardReady(cafe) ? 'reward ready' : cafe.punches !== null ? 'your card' : null,
    walkText(cafe.walkMinutes),
    withArea ? cafe.area : null,
    ...hoursParts(cafe, now).map((part) => part?.replace(' · ', ', ').toLowerCase()),
    score === null ? 'new, not ranked yet' : `rated ${score}`,
    score !== null && number !== null
      ? `number ${number} in ${place?.of ?? cafe.rank?.area ?? cafe.area}`
      : null,
  ]
    .filter(Boolean)
    .join(', ');
}

/**
 * The line under "Explore cafés". Nearest first it is the map's own, so the two agree. An area that was
 * searched for, and the city that top rated ranks, are named in its place: "Gulberg · 15 cafés".
 */
export function listLine(
  explore: Explore,
  filters: Filters,
  {
    order,
    place,
    shown,
    tight = false,
  }: { order: ListOrder; place: string | null; shown: readonly MapCafe[]; tight?: boolean },
): string {
  if (place === null && order === 'nearest') return subLine(explore, filters, shown, tight);
  const where = place ?? explore.city;
  if (filters.events && shown.length === 0) return `${where} · no events this week`;
  return [
    where,
    [
      countWords(shown.length),
      filters.openNow ? 'open now' : null,
      filters.events ? withEvents(tight) : filters.myCards ? 'with your card' : null,
    ]
      .filter(Boolean)
      .join(' '),
    explore.position ? null : 'location is off',
  ]
    .filter(Boolean)
    .join(' · ');
}
