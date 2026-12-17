// The invented cafés and events of the simulated world (canvas 3a to 3f, C1a to C1c). The names are
// the canvas's own or made up; the coordinates are real places in Lahore with no real café meant.
// What a café means to the customer (their punches, a challenge, the walk) comes from the world at
// the moment of reading, through `cityAt`.
import { distanceMetres } from '../../lib/cafe';
import { monthName } from '../../lib/dates';
import { rankCafes } from '../../lib/ranking';
import type { CafeRank, Explore, MapCafe, MapEvent, Place } from '../types';
import { activityOf } from './activity';
import { ferrow, groveCoffee, juniper, lantern, oakline } from './cafes';
import { FARTHER } from './neighbourhoods';
import { at, made, METRES_A_MINUTE, placeOnMap, rated } from './places';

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
  placeOnMap(made('Fernhouse', 'Gulberg III'), -260, 520, {
    opens: at(9),
    closes: at(21),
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

/** How far a place is on foot at the invented pace: at least a minute. */
export function walkMinutesTo(position: Place, cafe: Place): number {
  return Math.max(1, Math.round(distanceMetres(position, cafe) / METRES_A_MINUTE));
}

/** What the world says about the customer and the moment, for the cafés to show it. */
export type Moment = {
  /** Where the customer stands; null with location off. */
  position: Place | null;
  /** Minutes after midnight, now. */
  clock: number;
  /** Punches on the customer's card at each café; absent where they hold none. */
  punches: ReadonlyMap<string, number>;
  /** The challenge a visit to each café counts toward, by its title: "Late shift". */
  challenges: ReadonlyMap<string, string>;
  /** Cafés shown as new (board 4d). */
  newCafes: readonly string[];
};

/** Every invented café in the city at a moment, ranked, and where the customer is. */
export type InventedCity = Omit<Explore, 'events'>;

export function cityAt(moment: Moment): InventedCity {
  const { position } = moment;
  const cafes = withRanks(
    CITY_CAFES.map((cafe) => {
      const title = moment.challenges.get(cafe.id);
      return {
        ...cafe,
        ...(moment.newCafes.includes(cafe.id) ? NEW_CAFE : null),
        punches: moment.punches.get(cafe.id) ?? null,
        challenge: title !== undefined,
        ...(title !== undefined ? { challengeTitle: title } : null),
        walkMinutes: position ? walkMinutesTo(position, cafe) : null,
        activity: activityOf(cafe, CITY_CAFES, moment),
      };
    }),
  );
  return { area: HOME_AREA, city: CITY, position, clock: moment.clock, cafes };
}

export function exploreAt(moment: Moment, events: MapEvent[]): Explore {
  const city = cityAt(moment);
  return { ...city, cafes: city.cafes.filter((cafe) => ON_MAP.has(cafe.id)), events };
}

/** An event as the boards draw it: days from the start of the world, and minutes after midnight. */
export type EventPlan = {
  id: string;
  cafeId: string;
  community: MapEvent['community'];
  /** The event's name; Margin Notes names its read after the month it is in. */
  title: string | ((start: Date) => string);
  day: number;
  starts: number;
  ends: number;
  going: number;
  capacity: number;
};

/** A community at an event: who runs it and what kind of group it is. */
const community = (name: string, kind: string) => ({
  id: name.toLowerCase().replace(/ /g, '-'),
  name,
  kind,
});

const marginNotes = community('Margin Notes', 'Book circle');
const monthlyRead = (start: Date) => `${monthName(start)} read, open discussion`;

const plan = (
  id: string,
  cafeId: string,
  who: MapEvent['community'],
  title: EventPlan['title'],
  day: number,
  starts: number,
  ends: number,
  going: number,
  capacity: number,
): EventPlan => ({ id, cafeId, community: who, title, day, starts, ends, going, capacity });

/** The event Home shows the returning customer going to: Margin Notes tonight at Juniper. */
export const MARGIN_NOTES_EVENT = 'margin-notes';

/** The week's events, as each Events board draws them (C1a to C1c). */
export const EVENT_PLANS = {
  /** C1a: Margin Notes tonight at Juniper, and a game night later in the week. */
  week: [
    plan(MARGIN_NOTES_EVENT, juniper.id, marginNotes, monthlyRead, 0, at(21), at(23), 14, 20),
    plan(
      'tuesday-boards',
      'nightjar',
      community('Tuesday Boards', 'Game night'),
      'Board games night',
      3,
      at(20),
      at(22),
      7,
      16,
    ),
  ],
  /** C1b: three events at Grove tonight, and Margin Notes on Saturday. */
  groveTonight: [
    plan(
      'open-verse',
      groveCoffee.id,
      community('Open Verse', 'Poetry'),
      'Open mic',
      0,
      at(19),
      at(21),
      11,
      30,
    ),
    plan(
      'second-draft',
      groveCoffee.id,
      community('Second Draft', 'Writing'),
      'Writing hour',
      0,
      at(20),
      at(22),
      9,
      12,
    ),
    plan(
      'night-sketch',
      groveCoffee.id,
      community('Night Sketch', 'Drawing'),
      'Sketch night',
      0,
      at(21),
      at(22, 30),
      6,
      15,
    ),
    plan('margin-notes-sat', juniper.id, marginNotes, monthlyRead, 4, at(21), at(23), 8, 20),
  ],
  /** C1c: nothing this week. */
  none: [],
} satisfies Record<string, EventPlan[]>;

export type EventSet = keyof typeof EVENT_PLANS;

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
