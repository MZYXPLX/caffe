// Which cafés a challenge still needs (D107), for the map's cyan, the lists and the challenge page
// (4.2, 5.12, 11.4). One rule for the simulated world and the server's data.
// From the types file, not src/data: the simulated world uses this too.
import type { Explore, MapCafe } from '../data/types';
import { distanceMetres } from './cafe';
import { mapOrder } from './map/cafes';

/** Every café of the city, and where the person is; null with location off. */
export type City = Pick<Explore, 'cafes' | 'position'>;

/** A challenge not finished yet, as far as its cafés go. */
export type OpenChallenge = {
  /** Steps still to make. */
  left: number;
  /** It counts neighbourhoods, so a second café in the same one is no use to it. */
  byArea: boolean;
  /** The ids of every café where a visit would make a new step. */
  counts: ReadonlySet<string>;
};

/** Nearest first; with location off the best ranked first, as the map stands them (5.9). */
function nearestFirst({ cafes, position }: City): MapCafe[] {
  if (position) {
    return [...cafes].sort((a, b) => distanceMetres(position, a) - distanceMetres(position, b));
  }
  // By name first, the server's own order, so that two cafés with no rank fall the same everywhere.
  const named = [...cafes].sort((a, b) => a.name.localeCompare(b.name));
  return mapOrder({ cafes: named, position: null });
}

/**
 * The cafés to visit next for one challenge, never more than the steps left: the nearest that
 * count, open or closed. For a neighbourhoods challenge, the nearest one in each neighbourhood.
 */
export function neededFor({ left, byArea, counts }: OpenChallenge, city: City): MapCafe[] {
  const areas = new Set<string>();
  return nearestFirst(city)
    .filter((cafe) => {
      if (!counts.has(cafe.id) || (byArea && areas.has(cafe.area))) return false;
      areas.add(cafe.area);
      return true;
    })
    .slice(0, Math.max(0, left));
}

/**
 * The map's cyan (4.2, 5.12): the cafés all the open challenges need, each with the short title of
 * the first challenge that needs it. The challenges come in 11.3's order.
 */
export function neededCafes(
  challenges: readonly (OpenChallenge & { shortTitle: string })[],
  city: City,
): ReadonlyMap<string, string> {
  const needed = new Map<string, string>();
  for (const challenge of challenges) {
    for (const { id } of neededFor(challenge, city)) {
      if (!needed.has(id)) needed.set(id, challenge.shortTitle);
    }
  }
  return needed;
}
