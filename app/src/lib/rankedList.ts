// What the ranked list and search say about a café (canvas 5a to 5c): its place or "New", its
// stars, the walk and its hours, the pink card line, the spoken row, and which cafés the shared
// filters keep. No drawing here, so the rules can be tested on their own.
// From the types file, not src/data: the invented data uses these rules too.
import type { MapCafe, RankedCafes } from '../data/types';
import { isRanked } from './cafe';
import { keeps, knownPunches, rewardReady, statusText, type Filters } from './map/cafes';

/** A list ranks cafés in their neighbourhood, or across the whole city. */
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

/** "#1", or "New" before 5 reviews. */
export function rankLabel(cafe: Pick<MapCafe, 'rank' | 'reviews'>, scale: RankScale): string {
  const place = placeIn(cafe, scale);
  return place === null ? 'New' : `#${place}`;
}

/** "4.7 (203)", or for a café too new to rank, how many reviews it has so far. */
export function ratingLine(cafe: Pick<MapCafe, 'rating' | 'reviews'>): string {
  if (isRanked(cafe) && cafe.rating !== null) return `${cafe.rating.toFixed(1)} (${cafe.reviews})`;
  if (cafe.reviews === 0) return 'No reviews yet';
  return `${cafe.reviews} ${cafe.reviews === 1 ? 'review' : 'reviews'} so far`;
}

/** The right of a search row (canvas 5b): "#1 · 4.7" in its neighbourhood, or "New". */
export function searchRank(cafe: Pick<MapCafe, 'rank' | 'reviews' | 'rating'>): string {
  const place = placeIn(cafe, 'area');
  return place === null || cafe.rating === null ? 'New' : `#${place} · ${cafe.rating.toFixed(1)}`;
}

/** "4 min walk", or "1 hr 30 min walk" across the city; nothing with location off. */
export function walkLine(minutes: number | null): string | null {
  if (minutes === null) return null;
  if (minutes < 60) return `${minutes} min walk`;
  const hours = Math.floor(minutes / 60);
  const left = minutes % 60;
  return left === 0 ? `${hours} hr walk` : `${hours} hr ${left} min walk`;
}

/**
 * "14 min walk · Open until 11 pm", or with location off only the hours. A café shown away from
 * its own neighbourhood's list (the city, or a search by name) starts with where it is.
 */
export function listMeta(
  cafe: Pick<MapCafe, 'area' | 'walkMinutes' | 'opens' | 'closes'>,
  now: number,
  withArea: boolean,
): string {
  return [withArea ? cafe.area : null, walkLine(cafe.walkMinutes), statusText(cafe, now)]
    .filter(Boolean)
    .join(' · ');
}

/**
 * The pink card line: "Your card 3 of 10", "Reward ready" (filled), or for a café where the
 * customer holds no card, the card it gives: "8-punch card". Null at a café without a punch card.
 */
export function cardLine(cafe: Pick<MapCafe, 'punches' | 'slots' | 'rewardReady'>): {
  text: string;
  ready: boolean;
} | null {
  if (cafe.slots === null) return null;
  if (cafe.punches === null) return { text: `${cafe.slots}-punch card`, ready: false };
  if (rewardReady(cafe)) return { text: 'Reward ready', ready: true };
  if (knownPunches(cafe) === null) return { text: 'Your card', ready: false };
  return { text: `Your card ${cafe.punches} of ${cafe.slots}`, ready: false };
}

/** Whether a list has a café with a place in it yet. */
export const anyRanked = (list: Pick<RankedCafes, 'area' | 'cafes'>) =>
  list.cafes.some((cafe) => placeIn(cafe, scaleOf(list)) !== null);

/**
 * "Top cafés in Gulberg III", or "Top cafés in Lahore" for the whole city. With none ranked there
 * is no top: "Cafés in Gulberg III".
 */
export const listTitle = (list: Pick<RankedCafes, 'area' | 'city' | 'cafes'>) =>
  `${anyRanked(list) ? 'Top cafés' : 'Cafés'} in ${list.area ?? list.city}`;

/** "Number 1 in Gulberg III", or "New, not ranked yet". */
function spokenRank(cafe: MapCafe, scale: RankScale): string {
  const place = placeIn(cafe, scale);
  if (place === null) return 'new, not ranked yet';
  return `number ${place} in ${scale === 'area' ? cafe.area : cafe.city}`;
}

/**
 * What a screen reader says for a row: "Oakline, number 1 in Gulberg III, rated 4.7 from 203
 * reviews, 14 min walk, open until 11 pm, your card 3 of 10".
 */
export function spokenRow(
  cafe: MapCafe,
  now: number,
  { scale, withArea, card = true }: { scale: RankScale; withArea: boolean; card?: boolean },
): string {
  const stars =
    isRanked(cafe) && cafe.rating !== null
      ? `rated ${cafe.rating.toFixed(1)} from ${cafe.reviews} reviews`
      : null;
  const pink = card ? (cardLine(cafe)?.text ?? null) : null;
  return [
    cafe.name,
    spokenRank(cafe, scale),
    stars,
    withArea ? cafe.area : null,
    walkLine(cafe.walkMinutes),
    statusText(cafe, now).replace(' · ', ', ').toLowerCase(),
    pink ? pink.charAt(0).toLowerCase() + pink.slice(1) : null,
  ]
    .filter(Boolean)
    .join(', ');
}

/**
 * The cafés the shared filters keep, in rank order (Open now and My cards, as on the map). The
 * list has no Events filter: with Events on, the map's list button leads to events instead.
 */
export function shownInList(list: Pick<RankedCafes, 'cafes' | 'clock'>, filters: Filters) {
  const here = { clock: list.clock, events: [] };
  return list.cafes.filter((cafe) => keeps(here, { ...filters, events: false }, cafe));
}
