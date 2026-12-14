// The Explore map's invented cafés and events (canvas 3a to 3f, C1a to C1c). The names are the
// canvas's own or made up; the coordinates are real places in Lahore with no real café meant. The
// clock is invented too, so the map shows the same cafés open whenever the owner looks.
import type { CafeRank, Explore, ExploreScenario, MapCafe, MapEvent, Place } from '../types';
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
  // Gulberg III, as the Explore board draws it: ten cafés from a 4 to a 21 min walk.
  place(groveCoffee, 80, 320, {
    opens: at(7, 30),
    closes: at(18),
    walkMinutes: 4,
    punches: 4,
    challenge: true,
    challengeTitle: 'Late shift',
    ...rated(4.6, 128, ranked('Gulberg', 2, 14)),
  }),
  place(juniper, 0, 160, {
    opens: at(9),
    closes: at(22),
    walkMinutes: 7,
    slots: 8,
    ...rated(4.3, 47, ranked('Gulberg', 4, 28)),
  }),
  place(lantern, 200, 200, {
    opens: at(8),
    closes: at(23),
    walkMinutes: 9,
    slots: 8,
    punches: 8,
    ...rated(4.4, 86, ranked('Gulberg', 3, 21)),
  }),
  place(made('Saltbox', 'Gulberg III'), -40, 360, {
    opens: at(8),
    closes: at(14),
    walkMinutes: 10,
    ...rated(4.1, 57, ranked('Gulberg', 6, 44)),
  }),
  place(made('Nightjar', 'Gulberg III'), 160, 0, {
    opens: at(16),
    closes: at(25),
    walkMinutes: 12,
    challenge: true,
    challengeTitle: 'Late shift',
    ...rated(4.2, 41, ranked('Gulberg', 5, 40)),
  }),
  place(oakline, 420, 330, {
    opens: at(8),
    closes: at(23),
    walkMinutes: 14,
    slots: 10,
    punches: 3,
    ...rated(4.7, 203, ranked('Gulberg', 1, 9)),
  }),
  place(made('Fernhouse', 'Gulberg III'), -260, 520, {
    opens: at(9),
    closes: at(21),
    walkMinutes: 16,
    ...rated(4, 33, ranked('Gulberg', 7, 52)),
  }),
  place(made('Tiller', 'Gulberg III'), 560, 140, {
    opens: at(10),
    closes: at(22),
    walkMinutes: 18,
    ...rated(3.9, 26, ranked('Gulberg', 8, 60)),
  }),
  place(made('Sable', 'Gulberg III'), -140, -420, {
    opens: at(12),
    closes: at(24),
    walkMinutes: 19,
    challenge: true,
    challengeTitle: 'Late shift',
    ...rated(3.9, 19, ranked('Gulberg', 9, 66)),
  }),
  place(made('Marigold', 'Gulberg III'), 680, -320, {
    opens: at(8),
    closes: at(21),
    walkMinutes: 21,
    ...rated(3.8, 24, ranked('Gulberg', 10, 71)),
  }),

  // Model Town, to the south-west: the customer holds a card here (Wallet).
  place(ferrow, -1900, -2980, {
    opens: at(8),
    closes: at(22),
    walkMinutes: 45,
    punches: 1,
    ...rated(4.5, 95, ranked('Model Town', 1, 18)),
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

export function inventedExplore(scenario: ExploreScenario): Explore {
  const located = scenario !== 'locationOff';
  const here = scenario === 'here' || scenario === 'hereClosed';
  const cafes = CAFES.map((cafe) => (cafe.id === groveCoffee.id ? groveFor(scenario, cafe) : cafe));
  return {
    area: 'Gulberg III',
    city: 'Lahore',
    position: located ? (here ? AT_GROVE : POSITION) : null,
    clock: clockFor(scenario),
    cafes: located ? cafes : cafes.map((cafe) => ({ ...cafe, walkMinutes: null })),
    events: eventsFor(scenario),
  };
}
