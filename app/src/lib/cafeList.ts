// The café list: every café of the city, nearest first or top rated first. The phone puts them in order,
// from what the map already read: the server is never told where somebody is.
import type { Explore, MapCafe } from '../data/types';
import { distanceMetres } from './cafe';
import { placeIn } from './rankedList';
import { normalise } from './search';

export type ListOrder = 'nearest' | 'topRated';

/**
 * The list in the order asked for, and the order it is in: with location off that is always top rated.
 * Top rated is the order of the server's `ranked_cafes`: by place in the city, then the cafés too new to
 * rank, the most reviewed first. Equals go by name, so the list is the same every time. A café with a
 * punch card and one without are treated alike.
 *
 * With `areas`, only the cafés of those neighbourhoods. That is how a search shows all of a large one:
 * `cafeList(explore, order, search.inArea.areas)`.
 */
export function cafeList(
  explore: Pick<Explore, 'position' | 'cafes'>,
  asked: ListOrder = 'nearest',
  areas?: readonly string[],
): { order: ListOrder; cafes: MapCafe[] } {
  const { position } = explore;
  const order = position ? asked : 'topRated';
  const rows = explore.cafes
    .filter((cafe) => !areas || areas.includes(cafe.area))
    .map((cafe) => ({
      cafe,
      // Worked out once for each: a city has thousands of cafés.
      name: normalise(cafe.name),
      by:
        order === 'nearest' && position
          ? [distanceMetres(position, cafe), 0]
          : [placeIn(cafe, 'city') ?? Infinity, -cafe.reviews],
    }));
  rows.sort(
    (a, b) =>
      compare(a.by[0]!, b.by[0]!) ||
      compare(a.by[1]!, b.by[1]!) ||
      compare(a.name, b.name) ||
      compare(a.cafe.id, b.cafe.id),
  );
  return { order, cafes: rows.map(({ cafe }) => cafe) };
}

const compare = <T extends number | string>(a: T, b: T) => (a < b ? -1 : a > b ? 1 : 0);
