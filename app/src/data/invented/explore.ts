// The invented cafés of the simulated world (boards 5.1 to 5.11; their events are in
// communities.ts). The names are the canvas's own or made up; the coordinates are real places in
// Lahore with no real café meant.
// What a café means to the customer (their punches, a challenge, the walk) comes from the world at
// the moment of reading, through `cityAt`.
import { walkMinutesTo } from '../../lib/cafe';
import { rankCafes } from '../../lib/ranking';
import type { CafeRank, Explore, MapCafe, MapEvent, Place } from '../types';
import { activityOf } from './activity';
import { ferrow, groveCoffee, juniper, lantern, oakline } from './cafes';
import { FARTHER } from './neighbourhoods';
import { at, GENERAL_HOURS, made, placeOnMap, rated } from './places';

export { walkMinutesTo };
export { POSITION } from './places';

/** The ranking rule's sums: the invented reviews are all recent, so each weighs 1 (lib/ranking). */
const sumsOf = (cafe: MapCafe) => ({
  weight: cafe.reviews,
  weightedStars: (cafe.rating ?? 0) * cafe.reviews,
});

/**
 * How a rank names its neighbourhood: the canvas writes Gulberg III as "#2 in Gulberg". Every
 * other neighbourhood goes by its own name.
 */
const RANK_AREA: Record<string, string> = { 'Gulberg III': 'Gulberg' };

/** Every café ranked by the ranking rule, in its neighbourhood and in the city. */
function withRanks(cafes: MapCafe[]): MapCafe[] {
  const places = rankCafes(cafes.map((cafe) => ({ ...cafe, sums: sumsOf(cafe) })));
  return cafes.map((cafe) => {
    const got = places.get(cafe.id);
    const rank: CafeRank | null = got ? { area: RANK_AREA[cafe.area] ?? cafe.area, ...got } : null;
    return { ...cafe, rank };
  });
}

/**
 * Gulberg III, as the Explore board draws it: ten cafés from a 4 to a 21 min walk from where the
 * customer stands (POSITION). Each sits as far away as its walk takes at the invented pace.
 */
const ON_MAP_CAFES: MapCafe[] = [
  placeOnMap(groveCoffee, 80, 320, {
    opens: at(7, 30),
    closes: at(18),
    walkMinutes: 4,
    ...rated(4.6, 128),
  }),
  placeOnMap(juniper, 0, 160, {
    opens: at(9),
    closes: at(22),
    walkMinutes: 7,
    slots: 8,
    ...rated(4.3, 47),
  }),
  placeOnMap(lantern, 200, 200, {
    opens: at(8),
    closes: at(23),
    walkMinutes: 9,
    slots: 8,
    ...rated(4.4, 86),
  }),
  placeOnMap(made('Saltbox', 'Gulberg III'), -40, 360, {
    opens: at(8),
    closes: at(14),
    walkMinutes: 10,
    ...rated(4.1, 57),
  }),
  placeOnMap(made('Nightjar', 'Gulberg III'), 160, 0, {
    opens: at(16),
    closes: at(25),
    walkMinutes: 12,
    ...rated(4.2, 41),
  }),
  placeOnMap(oakline, 420, 330, {
    opens: at(8),
    closes: at(23),
    walkMinutes: 14,
    slots: 10,
    ...rated(4.7, 203),
  }),
  // The one café without a punch card: no brand, no staff, and hours that nobody confirmed.
  placeOnMap(made('Fernhouse', 'Gulberg III'), -260, 520, {
    ...GENERAL_HOURS,
    slots: null,
    walkMinutes: 16,
    ...rated(4, 33),
  }),
  placeOnMap(made('Tiller', 'Gulberg III'), 560, 140, {
    opens: at(10),
    closes: at(22),
    walkMinutes: 18,
    ...rated(3.9, 26),
  }),
  placeOnMap(made('Sable', 'Gulberg III'), -140, -420, {
    opens: at(12),
    closes: at(24),
    walkMinutes: 19,
    // 3.8, so the ranking rule puts Sable ninth, after Tiller, as the board does.
    ...rated(3.8, 19),
  }),
  placeOnMap(made('Marigold', 'Gulberg III'), 680, -320, {
    opens: at(8),
    closes: at(21),
    walkMinutes: 21,
    ...rated(3.8, 24),
  }),

  // Model Town, to the south-west: the customer holds a card here (Wallet).
  placeOnMap(ferrow, -1900, -2980, {
    opens: at(8),
    closes: at(22),
    walkMinutes: 45,
    ...rated(4.5, 95),
  }),
];

/** Every invented café in the city, as the café itself is: no customer, no moment. */
export const CITY_CAFES: readonly MapCafe[] = [...ON_MAP_CAFES, ...FARTHER];

/** The cafés on the Explore map: Gulberg III, and Ferrow for the Wallet. The rest are farther. */
export const ON_MAP = new Set(ON_MAP_CAFES.map((cafe) => cafe.id));

/** The customer's own neighbourhood, where Explore and its ranked list open. */
export const HOME_AREA = 'Gulberg III';
export const CITY = 'Lahore';

/** A board's new café shows these few reviews (canvas 4d: too few to be ranked). */
const NEW_CAFE = rated(4.8, 3);

/** What the world says about the customer and the moment, for the cafés to show it. */
export type Moment = {
  /** Where the customer stands; null with location off. */
  position: Place | null;
  /** Minutes after midnight, now. */
  clock: number;
  /** Punches on the customer's card at each café; absent where they hold none. */
  punches: ReadonlyMap<string, number>;
  /** The challenge a visit to each café counts toward, by its short title (11.3). */
  challenges: ReadonlyMap<string, string>;
  /** Cafés shown as new (board 4d). */
  newCafes: readonly string[];
  /** The only cafés there are, with their reviews so far; absent for every one. */
  only?: readonly { id: string; reviews: number; rating: number | null }[];
  /** Every café is on the map, not only those of its board. */
  wholeCity?: boolean;
};

/** The cafés there are at a moment. On launch day only a few, all of them on the map. */
const cafesAt = ({ only }: Pick<Moment, 'only'>): readonly MapCafe[] =>
  only
    ? only.flatMap(({ id, reviews, rating }) => {
        const cafe = CITY_CAFES.find((c) => c.id === id);
        return cafe ? [{ ...cafe, reviews, rating }] : [];
      })
    : CITY_CAFES;

/** Every invented café in the city at a moment, ranked, and where the customer is. */
export type InventedCity = Omit<Explore, 'events'>;

export function cityAt(moment: Moment): InventedCity {
  const { position, only } = moment;
  const all = cafesAt(moment);
  const cafes = withRanks(
    all.map((cafe) => {
      const title = moment.challenges.get(cafe.id);
      const punches = moment.punches.get(cafe.id) ?? null;
      const activity = activityOf(cafe, all, moment);
      const visits = activity.checkIns30Days ?? 0;
      return {
        ...cafe,
        ...(!only && moment.newCafes.includes(cafe.id) ? NEW_CAFE : null),
        punches,
        // A full card says it here (`facePunches`).
        rewardReady: punches !== null && cafe.slots !== null && punches >= cafe.slots,
        challenge: title !== undefined,
        ...(title !== undefined ? { challengeTitle: title } : null),
        walkMinutes: position ? walkMinutesTo(position, cafe) : null,
        activity,
        // Said from 10 on, as the server does.
        visits30Days: visits >= 10 ? visits : null,
      };
    }),
  );
  return { area: HOME_AREA, city: CITY, position, clock: moment.clock, cafes };
}

export function exploreAt(moment: Moment, events: MapEvent[]): Explore {
  const city = cityAt(moment);
  const every = moment.only !== undefined || moment.wholeCity === true;
  const cafes = every ? city.cafes : city.cafes.filter((cafe) => ON_MAP.has(cafe.id));
  return { ...city, cafes, events };
}

const METRES_PER_DEGREE_LAT = 111_320;

/** A place so many metres south of another. */
const south = (from: Place, metres: number): Place => ({
  lat: from.lat - metres / METRES_PER_DEGREE_LAT,
  lon: from.lon,
});

/** Standing in a café: this far from its door, well within the 150 m where Check in shows. */
export const AT_A_CAFE_METRES = 40;

/** Where someone standing in a café is; null for a café the city does not have. */
export function spotAt(cafeId: string): Place | null {
  const cafe = CITY_CAFES.find((c) => c.id === cafeId);
  return cafe ? south(cafe, AT_A_CAFE_METRES) : null;
}

/** Away from every café: 420 m south of Grove, its nearest, as Home's board has it. */
export function awaySpot(): Place {
  const grove = CITY_CAFES.find((c) => c.id === groveCoffee.id)!;
  return south(grove, 420);
}
