// The Explore map's invented cafés (canvas 3a to 3e). The names are the canvas's own or made up;
// the coordinates are real places in Lahore with no real café meant. The clock is invented too,
// so the map shows the same cafés open whenever the owner looks.
import type { AreaName, CafeRank, Explore, ExploreScenario, MapCafe, Place } from '../types';
import { ferrow, groveCoffee, juniper, lantern, oakline } from './cafes';

/** Where the invented customer stands, in Gulberg III. */
export const POSITION: Place = { lat: 31.5102, lon: 74.3456 };

const METRES_PER_DEGREE_LAT = 111_320;
const METRES_PER_DEGREE_LON = 94_900;

/** A spot so many metres east and north of where the customer stands. */
function spot(east: number, north: number): Place {
  return {
    lat: POSITION.lat + north / METRES_PER_DEGREE_LAT,
    lon: POSITION.lon + east / METRES_PER_DEGREE_LON,
  };
}

const at = (hour: number, minute = 0) => hour * 60 + minute;

type Facts = Omit<MapCafe, keyof Place | 'id' | 'name' | 'shortName' | 'area' | 'city'>;

/** Stars and reviews; a rank only from 5 reviews (the invented ranks follow the stars). */
const rated = (rating: number, reviews: number, rank: CafeRank | null) => ({
  rating,
  reviews,
  rank,
});
const ranked = (area: string, inArea: number, inCity: number): CafeRank => ({
  area,
  inArea,
  inCity,
});
/** Too few reviews to be ranked yet: the café shows "New". */
const fresh = (rating: number, reviews: number) => rated(rating, reviews, null);

function place(
  cafe: { id: string; name: string; shortName: string; area: string; city: string },
  east: number,
  north: number,
  facts: Partial<Facts> &
    Pick<Facts, 'opens' | 'closes' | 'walkMinutes' | 'rating' | 'reviews' | 'rank'>,
): MapCafe {
  return { ...cafe, ...spot(east, north), slots: 6, punches: null, challenge: false, ...facts };
}

const made = (name: string, area: string) => ({
  id: name.toLowerCase().replace(/ /g, '-'),
  name,
  shortName: name,
  area,
  city: 'Lahore',
});

const CAFES: MapCafe[] = [
  // Gulberg III: placed as the canvas draws the street, a few minutes' walk apart.
  place(groveCoffee, 80, 320, {
    opens: at(7, 30),
    closes: at(18),
    walkMinutes: 4,
    punches: 4,
    challenge: true,
    ...rated(4.6, 128, ranked('Gulberg', 2, 14)),
  }),
  place(juniper, 0, 160, {
    opens: at(9),
    closes: at(22),
    walkMinutes: 7,
    slots: 8,
    ...fresh(4.7, 3),
  }),
  place(lantern, 200, 200, {
    opens: at(8),
    closes: at(23),
    walkMinutes: 9,
    slots: 8,
    punches: 8,
    ...rated(4.4, 86, ranked('Gulberg', 3, 31)),
  }),
  place(made('Nightjar', 'Gulberg III'), 160, 0, {
    opens: at(16),
    closes: at(24),
    walkMinutes: 12,
    challenge: true,
    ...rated(4.2, 41, ranked('Gulberg', 5, 40)),
  }),
  place(made('Saltbox', 'Gulberg III'), -40, 360, {
    opens: at(8),
    closes: at(14),
    walkMinutes: 6,
    ...rated(4.3, 57, ranked('Gulberg', 4, 26)),
  }),
  place(oakline, 420, 330, {
    opens: at(8),
    closes: at(23),
    walkMinutes: 14,
    slots: 10,
    punches: 3,
    ...rated(4.7, 203, ranked('Gulberg', 1, 9)),
  }),

  // Model Town, to the south-west.
  place(ferrow, -1900, -2980, {
    opens: at(8),
    closes: at(22),
    walkMinutes: 45,
    punches: 1,
    ...rated(4.5, 95, ranked('Model Town', 1, 18)),
  }),
  place(made('Kiln House', 'Model Town'), -1780, -3080, {
    opens: at(9),
    closes: at(21),
    walkMinutes: 46,
    ...rated(4.1, 22, ranked('Model Town', 3, 48)),
  }),
  place(made('Tinsmith', 'Model Town'), -2040, -3060, {
    opens: at(10),
    closes: at(20),
    walkMinutes: 48,
    ...fresh(4.5, 2),
  }),
  place(made('Halfmoon', 'Model Town'), -1880, -3160, {
    opens: at(12),
    closes: at(23),
    walkMinutes: 49,
    ...rated(4.3, 30, ranked('Model Town', 2, 35)),
  }),

  // DHA Phase 5, to the south-east. One stays open late.
  place(made('Larkspur', 'DHA Phase 5'), 6000, -5320, {
    opens: at(9),
    closes: at(22),
    walkMinutes: 101,
    challenge: true,
    ...rated(4.6, 64, ranked('DHA', 1, 12)),
  }),
  place(made('Osier', 'DHA Phase 5'), 6120, -5220, {
    opens: at(16),
    closes: at(28),
    walkMinutes: 102,
    ...rated(4, 18, ranked('DHA', 3, 52)),
  }),
  place(made('Ninefold', 'DHA Phase 5'), 5900, -5460, {
    opens: at(10),
    closes: at(22),
    walkMinutes: 103,
    ...rated(4.4, 39, ranked('DHA', 2, 29)),
  }),
];

const AREAS: AreaName[] = [
  { name: 'Garden Town', lat: 31.5, lon: 74.32 },
  { name: 'Johar Town', lat: 31.478, lon: 74.306 },
];

/** Inside Grove Coffee, well within the 150 m where "Check in" is offered (canvas 4f). */
export const AT_GROVE: Place = spot(60, 300);

/** The invented clock: 5 pm, or the moment a preview asks for. */
function clockFor(scenario: ExploreScenario): number {
  switch (scenario) {
    case 'nothingOpen':
      // Ten past three at night: nothing near is open (canvas 3d).
      return at(3, 10);
    case 'closingSoon':
      // Grove closes at 6 pm, in 25 min (canvas 4b).
      return at(17, 35);
    case 'closed':
    case 'hereClosed':
      // Grove has closed for the day (canvas 4c).
      return at(19);
    default:
      return at(17);
  }
}

/** Grove as a preview moment has it: new to Caffe (4d), or with the customer inside (4f). */
function groveFor(scenario: ExploreScenario, cafe: MapCafe): MapCafe {
  if (scenario === 'newCafe') return { ...cafe, ...fresh(4.8, 3) };
  if (scenario === 'here' || scenario === 'hereClosed') return { ...cafe, walkMinutes: 1 };
  return cafe;
}

export function inventedExplore(scenario: ExploreScenario): Explore {
  const located = scenario !== 'locationOff';
  const here = scenario === 'here' || scenario === 'hereClosed';
  const cafes = CAFES.map((cafe) => (cafe.id === groveCoffee.id ? groveFor(scenario, cafe) : cafe));
  return {
    area: 'Gulberg III',
    city: 'Lahore',
    position: located ? (here ? AT_GROVE : POSITION) : null,
    centre: POSITION,
    clock: clockFor(scenario),
    cafes: located ? cafes : cafes.map((cafe) => ({ ...cafe, walkMinutes: null })),
    areas: AREAS,
  };
}
