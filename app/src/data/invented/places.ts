// Where the invented customer stands, and how invented cafés are placed around them. The
// coordinates are real places in Lahore with no real café meant.
import { METRES_A_MINUTE } from '../../lib/cafe';
import type { CafeLook } from '../../lib/cafeIcon';
import type { MapCafe, Place } from '../types';
import { lookOf } from './looks';

/** Where the invented customer stands, in Gulberg III. */
export const POSITION: Place = { lat: 31.5102, lon: 74.3456 };

const METRES_PER_DEGREE_LAT = 111_320;
const METRES_PER_DEGREE_LON = 94_900;

/** A spot so many metres east and north of where the customer stands. */
export function spot(east: number, north: number): Place {
  return {
    lat: POSITION.lat + north / METRES_PER_DEGREE_LAT,
    lon: POSITION.lon + east / METRES_PER_DEGREE_LON,
  };
}

// Walk times come from the app's one pace.
export { METRES_A_MINUTE };

/** Minutes after midnight. */
export const at = (hour: number, minute = 0) => hour * 60 + minute;

type Facts = Omit<MapCafe, keyof Place | 'id' | 'name' | 'shortName' | 'area' | 'city' | 'rank'>;

/** The hours of a café that has not told us its own: the same for all of them, and "Not confirmed". */
export const GENERAL_HOURS = { opens: at(12), closes: at(24), hoursConfirmed: false };

/** Stars and reviews. The rank comes from them, by the ranking rule (see invented/explore). */
export const rated = (rating: number, reviews: number) => ({ rating, reviews });

export type CafeName = {
  id: string;
  name: string;
  shortName: string;
  area: string;
  city: string;
  look?: CafeLook;
};

/** A café so many metres from the customer, with its facts; ranked later, with the city. */
export function place(
  cafe: CafeName,
  east: number,
  north: number,
  facts: Partial<Facts> & Pick<Facts, 'opens' | 'closes' | 'walkMinutes' | 'rating' | 'reviews'>,
): MapCafe {
  return {
    ...cafe,
    ...spot(east, north),
    slots: 6,
    punches: null,
    challenge: false,
    rank: null,
    ...facts,
  };
}

/** A café that appears only here, named after itself. */
export const made = (name: string, area: string): CafeName => {
  const id = name.toLowerCase().replace(/ /g, '-');
  return { id, name, shortName: name, area, city: 'Lahore', look: lookOf(id) };
};

/**
 * A café on the Explore map: in the direction so many metres east and north of where the customer
 * stands (the board's layout), as far away as its walk on the board takes at the invented pace.
 * Walk times are worked out from the distance, so standing elsewhere changes them.
 */
export function placeOnMap(
  cafe: CafeName,
  east: number,
  north: number,
  facts: Parameters<typeof place>[3] & { walkMinutes: number },
): MapCafe {
  const length = Math.hypot(east, north);
  const metres = facts.walkMinutes * METRES_A_MINUTE;
  return place(cafe, (east / length) * metres, (north / length) * metres, facts);
}
