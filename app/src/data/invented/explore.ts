// The Explore map's invented cafés and events (canvas 3a to 3f, C1a to C1c). The names are the
// canvas's own or made up; the coordinates are real places in Lahore with no real café meant. The
// clock is invented too, so the map shows the same cafés open whenever the owner looks.
import { rankCafes } from '../../lib/ranking';
import type { CafeRank, Explore, ExploreScenario, MapCafe, MapEvent, Place } from '../types';
import { ferrow, groveCoffee, juniper, lantern, oakline } from './cafes';
import { FARTHER } from './neighbourhoods';
import { at, made, place, POSITION, rated, spot } from './places';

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

/** Too few reviews to be ranked yet: the café shows "New". */
const fresh = rated;

const CAFES: MapCafe[] = [
  // Gulberg III, as the Explore board draws it: ten cafés from a 4 to a 21 min walk.
  place(groveCoffee, 80, 320, {
    opens: at(7, 30),
    closes: at(18),
    walkMinutes: 4,
    punches: 4,
    challenge: true,
    challengeTitle: 'Late shift',
    ...rated(4.6, 128),
  }),
  place(juniper, 0, 160, {
    opens: at(9),
    closes: at(22),
    walkMinutes: 7,
    slots: 8,
    ...rated(4.3, 47),
  }),
  place(lantern, 200, 200, {
    opens: at(8),
    closes: at(23),
    walkMinutes: 9,
    slots: 8,
    punches: 8,
    ...rated(4.4, 86),
  }),
  place(made('Saltbox', 'Gulberg III'), -40, 360, {
    opens: at(8),
    closes: at(14),
    walkMinutes: 10,
    ...rated(4.1, 57),
  }),
  place(made('Nightjar', 'Gulberg III'), 160, 0, {
    opens: at(16),
    closes: at(25),
    walkMinutes: 12,
    challenge: true,
    challengeTitle: 'Late shift',
    ...rated(4.2, 41),
  }),
  place(oakline, 420, 330, {
    opens: at(8),
    closes: at(23),
    walkMinutes: 14,
    slots: 10,
    punches: 3,
    ...rated(4.7, 203),
  }),
  place(made('Fernhouse', 'Gulberg III'), -260, 520, {
    opens: at(9),
    closes: at(21),
    walkMinutes: 16,
    ...rated(4, 33),
  }),
  place(made('Tiller', 'Gulberg III'), 560, 140, {
    opens: at(10),
    closes: at(22),
    walkMinutes: 18,
    ...rated(3.9, 26),
  }),
  place(made('Sable', 'Gulberg III'), -140, -420, {
    opens: at(12),
    closes: at(24),
    walkMinutes: 19,
    challenge: true,
    challengeTitle: 'Late shift',
    // 3.8, so the ranking rule puts Sable ninth, after Tiller, as the board does.
    ...rated(3.8, 19),
  }),
  place(made('Marigold', 'Gulberg III'), 680, -320, {
    opens: at(8),
    closes: at(21),
    walkMinutes: 21,
    ...rated(3.8, 24),
  }),

  // Model Town, to the south-west: the customer holds a card here (Wallet).
  place(ferrow, -1900, -2980, {
    opens: at(8),
    closes: at(22),
    walkMinutes: 45,
    punches: 1,
    ...rated(4.5, 95),
  }),
];

/** A community at an event: who runs it and what kind of group it is. */
const community = (name: string, kind: string) => ({
  id: name.toLowerCase().replace(/ /g, '-'),
  name,
  kind,
});

const event = (
  id: string,
  cafeId: string,
  who: MapEvent['community'],
  day: number,
  starts: number,
  ends: number,
  going: number,
  capacity: number,
): MapEvent => ({ id, cafeId, community: who, day, starts, ends, going, capacity });

const marginNotes = community('Margin Notes', 'Book circle');

/** Events this week, as each Events board draws them (C1a to C1c). */
function eventsFor(scenario: ExploreScenario): MapEvent[] {
  if (scenario === 'eventsNone') return [];
  if (scenario === 'eventsTwo') {
    return [
      event(
        'open-verse',
        groveCoffee.id,
        community('Open Verse', 'Poetry'),
        0,
        at(19),
        at(21),
        11,
        30,
      ),
      event(
        'second-draft',
        groveCoffee.id,
        community('Second Draft', 'Writing'),
        0,
        at(20),
        at(22),
        9,
        12,
      ),
      event(
        'night-sketch',
        groveCoffee.id,
        community('Night Sketch', 'Drawing'),
        0,
        at(21),
        at(22, 30),
        6,
        15,
      ),
      event('margin-notes-sat', juniper.id, marginNotes, 4, at(21), at(23), 8, 20),
    ];
  }
  // Margin Notes is the event Home shows: tonight at Juniper.
  return [
    event('margin-notes', juniper.id, marginNotes, 0, at(21), at(23), 14, 20),
    event(
      'tuesday-boards',
      'nightjar',
      community('Tuesday Boards', 'Game night'),
      3,
      at(20),
      at(22),
      7,
      16,
    ),
  ];
}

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

/** The customer's own neighbourhood, where Explore and its ranked list open. */
export const HOME_AREA = 'Gulberg III';
export const CITY = 'Lahore';

/** The cafés on the Explore map: Gulberg III, and Ferrow for the Wallet. The rest are farther. */
const ON_MAP = new Set(CAFES.map((cafe) => cafe.id));

/** Every invented café in the city at a preview moment, ranked, and where the customer is. */
export type InventedCity = Omit<Explore, 'events'>;

export function inventedCity(scenario: ExploreScenario): InventedCity {
  const located = scenario !== 'locationOff';
  const here = scenario === 'here' || scenario === 'hereClosed';
  const cafes = withRanks(
    [...CAFES, ...FARTHER].map((cafe) =>
      cafe.id === groveCoffee.id ? groveFor(scenario, cafe) : cafe,
    ),
  );
  return {
    area: HOME_AREA,
    city: CITY,
    position: located ? (here ? AT_GROVE : POSITION) : null,
    clock: clockFor(scenario),
    cafes: located ? cafes : cafes.map((cafe) => ({ ...cafe, walkMinutes: null })),
  };
}

export function inventedExplore(scenario: ExploreScenario): Explore {
  const city = inventedCity(scenario);
  return {
    ...city,
    cafes: city.cafes.filter((cafe) => ON_MAP.has(cafe.id)),
    events: eventsFor(scenario),
  };
}
