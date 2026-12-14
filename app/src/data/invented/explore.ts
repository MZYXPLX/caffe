// The Explore map's invented cafés (canvas 3a to 3e). The names are the canvas's own or made up;
// the coordinates are real places in Lahore with no real café meant. The clock is invented too,
// so the map shows the same cafés open whenever the owner looks.
import type { AreaName, Explore, ExploreScenario, MapCafe, Place } from '../types';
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

function place(
  cafe: { id: string; name: string; shortName: string; area: string; city: string },
  east: number,
  north: number,
  facts: Partial<Facts> & Pick<Facts, 'opens' | 'closes' | 'walkMinutes'>,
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
  }),
  place(juniper, 0, 160, { opens: at(9), closes: at(22), walkMinutes: 7, slots: 8 }),
  place(lantern, 200, 200, {
    opens: at(8),
    closes: at(23),
    walkMinutes: 9,
    slots: 8,
    punches: 8,
  }),
  place(made('Nightjar', 'Gulberg III'), 160, 0, {
    opens: at(16),
    closes: at(24),
    walkMinutes: 12,
    challenge: true,
  }),
  place(made('Saltbox', 'Gulberg III'), -40, 360, {
    opens: at(8),
    closes: at(14),
    walkMinutes: 6,
  }),
  place(oakline, 420, 330, {
    opens: at(8),
    closes: at(23),
    walkMinutes: 14,
    slots: 10,
    punches: 3,
  }),

  // Model Town, to the south-west.
  place(ferrow, -1900, -2980, {
    opens: at(8),
    closes: at(22),
    walkMinutes: 45,
    punches: 1,
  }),
  place(made('Kiln House', 'Model Town'), -1780, -3080, {
    opens: at(9),
    closes: at(21),
    walkMinutes: 46,
  }),
  place(made('Tinsmith', 'Model Town'), -2040, -3060, {
    opens: at(10),
    closes: at(20),
    walkMinutes: 48,
  }),
  place(made('Halfmoon', 'Model Town'), -1880, -3160, {
    opens: at(12),
    closes: at(23),
    walkMinutes: 49,
  }),

  // DHA Phase 5, to the south-east. One stays open late.
  place(made('Larkspur', 'DHA Phase 5'), 6000, -5320, {
    opens: at(9),
    closes: at(22),
    walkMinutes: 101,
    challenge: true,
  }),
  place(made('Osier', 'DHA Phase 5'), 6120, -5220, {
    opens: at(16),
    closes: at(28),
    walkMinutes: 102,
  }),
  place(made('Ninefold', 'DHA Phase 5'), 5900, -5460, {
    opens: at(10),
    closes: at(22),
    walkMinutes: 103,
  }),
];

const AREAS: AreaName[] = [
  { name: 'Garden Town', lat: 31.5, lon: 74.32 },
  { name: 'Johar Town', lat: 31.478, lon: 74.306 },
];

export function inventedExplore(scenario: ExploreScenario): Explore {
  const located = scenario !== 'locationOff';
  return {
    area: 'Gulberg III',
    city: 'Lahore',
    position: located ? POSITION : null,
    centre: POSITION,
    // 5 pm, or ten past three at night when nothing near is open (canvas 3d).
    clock: scenario === 'nothingOpen' ? at(3, 10) : at(17),
    cafes: located ? CAFES : CAFES.map((cafe) => ({ ...cafe, walkMinutes: null })),
    areas: AREAS,
  };
}
