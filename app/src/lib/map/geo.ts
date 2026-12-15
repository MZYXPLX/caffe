// Ground distances in Lahore: metres east and north between two places, on flat ground (fine
// within a city). The scroll-up map places cafés by order, not by coordinates (D57); this is for
// the 150 m check-in rule and walk times.
import type { Place } from '../../data';

export type Ground = { east: number; north: number };

const METRES_PER_DEGREE_LAT = 111_320;
/** At Lahore's latitude, 31.5 degrees north. */
const METRES_PER_DEGREE_LON = 94_900;

/** How far `place` is east and north of `origin`, in metres. */
export function toGround(place: Place, origin: Place): Ground {
  return {
    east: (place.lon - origin.lon) * METRES_PER_DEGREE_LON,
    north: (place.lat - origin.lat) * METRES_PER_DEGREE_LAT,
  };
}
