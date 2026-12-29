// The café list and search over a whole city: nearest first or top rated, groups of neighbourhoods, and
// every café of a large neighbourhood.
import type { MapCafe } from '../src/data';
import { areaGroup } from '../src/lib/areas';
import { cafeList } from '../src/lib/cafeList';
import { matchOf, searchCity } from '../src/lib/search';

const HERE = { lat: 31.5, lon: 74.3 };
const cafe = (id: string, over: Partial<MapCafe> = {}): MapCafe => ({
  id,
  name: id,
  shortName: id,
  area: 'Gulberg III',
  city: 'Lahore',
  ...HERE,
  opens: 0,
  closes: 1440,
  slots: 6,
  punches: null,
  challenge: false,
  walkMinutes: null,
  rating: null,
  reviews: 0,
  rank: null,
  ...over,
});
const ranked = (inCity: number, reviews = 9): Partial<MapCafe> => ({
  reviews,
  rating: 4,
  rank: { area: 'Gulberg III', inArea: 1, inCity },
});
const ids = (cafes: MapCafe[]) => cafes.map((c) => c.id);

describe('the café list', () => {
  const cafes = [
    cafe('far', { lat: 31.6, ...ranked(1) }),
    cafe('near', { lat: 31.501 }),
    // No punch card, and in its place all the same.
    cafe('middle', { lat: 31.52, slots: null, ...ranked(2) }),
    cafe('few', { lat: 31.55, reviews: 3 }),
    cafe('elsewhere', { lat: 31.53, area: 'Model Town' }),
  ];

  it('is nearest first, and top rated on asking', () => {
    const explore = { position: HERE, cafes };
    expect(cafeList(explore).order).toBe('nearest');
    expect(ids(cafeList(explore).cafes)).toEqual(['near', 'middle', 'elsewhere', 'few', 'far']);
    // Ranked first by place in the city, then the most reviewed, then by name.
    const top = cafeList(explore, 'topRated');
    expect(top.order).toBe('topRated');
    expect(ids(top.cafes)).toEqual(['far', 'middle', 'few', 'elsewhere', 'near']);
  });

  it('is top rated with location off, whatever was asked', () => {
    const explore = { position: null, cafes };
    expect(cafeList(explore, 'nearest')).toEqual(cafeList(explore, 'topRated'));
    expect(cafeList(explore).order).toBe('topRated');
  });

  it('is the same however the cafés came in, and leaves the map’s own list alone', () => {
    const same = [cafe('b', { name: 'Juniper' }), cafe('a', { name: 'juniper' }), cafe('c')];
    for (const asked of ['nearest', 'topRated'] as const) {
      expect(ids(cafeList({ position: HERE, cafes: same }, asked).cafes)).toEqual(['c', 'a', 'b']);
      expect(ids(cafeList({ position: HERE, cafes: [...same].reverse() }, asked).cafes)).toEqual([
        'c',
        'a',
        'b',
      ]);
    }
    expect(ids(same)).toEqual(['b', 'a', 'c']);
  });
});

describe('a large neighbourhood', () => {
  // 300 cafés in three neighbourhoods of one group, and 300 elsewhere.
  const areas = ['DHA Phase 5', 'DHA Phase 6', 'DHA Phase 7', 'Cantt', 'Johar Town', 'Model Town'];
  const cafes = Array.from({ length: 600 }, (_, i) =>
    cafe(`c${i}`, {
      name: `Corner ${i % 40}`,
      area: areas[i % 6]!,
      lat: 31.4 + ((i * 7) % 600) / 1000,
    }),
  );
  const found = searchCity({ city: 'Lahore', clock: 0, cafes }, 'dha');

  it('says how many cafés it has, and gives the first 100', () => {
    expect(found.inArea).toMatchObject({ area: 'DHA', areas: areas.slice(0, 3), total: 300 });
    expect(found.inArea!.cafes).toHaveLength(100);
  });

  it.each(['nearest', 'topRated'] as const)('shows every one of them, once: %s', (order) => {
    const shown = ids(cafeList({ position: HERE, cafes }, order, found.inArea!.areas).cafes);
    expect(shown).toHaveLength(found.inArea!.total);
    expect(new Set(shown)).toEqual(new Set(ids(cafes.filter((c) => c.area.startsWith('DHA')))));
    // Asking again, for the next part of the list, is the same list.
    expect(ids(cafeList({ position: HERE, cafes }, order, found.inArea!.areas).cafes)).toEqual(
      shown,
    );
  });

  it('gives at most 50 by name, and how many there are', () => {
    const { named, namedTotal, inArea } = searchCity({ city: 'Lahore', clock: 0, cafes }, 'corner');
    expect([named.length, namedTotal, inArea]).toEqual([50, 600, null]);
  });
});

describe('matching a name', () => {
  // As test 207 has it for the server.
  it.each([
    ['Fernhouse', 'fernhouse', 0],
    ['Fern House', 'FERNHOUSE ', 0],
    ['Fernhouse', 'fern house', 0],
    ['Café Lune', 'cafe lune', 0],
    ['Gulberg III', 'gulberg 3', 0],
    ['Fernhouse Roof', 'fern', 1],
    ['Fern House Roof', 'fernho', 1],
    ['Gulberg III', 'gulberg', 1],
    ['Gulberg III', 'gulberg i', 1],
    ['Old Fern Room', 'fern', 2],
    ['Grove Coffee', 'cof gro', 2],
    ['Canal View III', 'canal 3', 2],
    ['Grove Coffee', 'rove', null],
    ['Gulberg II', 'gulberg 3', null],
    ['Grove Coffee', '%', null],
  ])('%s for "%s" is %p', (name, typed, fits) => expect(matchOf(name, typed)).toBe(fits));

  it('puts the best first: the name, names that start with it, the rest', () => {
    const names = ['The Fern Room', 'Fernhouse Garden', 'Fernhouse', 'Fern', 'Grove'];
    const list = names.map((name, i) =>
      cafe(name, name === 'Fernhouse Garden' ? ranked(1) : { reviews: i }),
    );
    expect(ids(searchCity({ city: 'Lahore', clock: 0, cafes: list }, 'fern').named)).toEqual([
      'Fern',
      'Fernhouse Garden',
      'Fernhouse',
      'The Fern Room',
    ]);
  });
});

// As test 205 has it for the server.
it.each([
  ['Gulberg III', 'Gulberg'],
  ['Gulberg-III', 'Gulberg'],
  ['Gulberg', 'Gulberg'],
  ['DHA Phase 5', 'DHA'],
  ['DHA Phase 5, Block C', 'DHA'],
  ['Phase 6, DHA', 'DHA'],
  ['DHA Ph 5', 'DHA'],
  ['Johar Town Block G1', 'Johar Town'],
  ['Johar Town G1 Block', 'Johar Town'],
  ['Bahria Town Sector C', 'Bahria Town'],
  ['Model Town', 'Model Town'],
  ['Main Block Road', 'Main Block Road'],
  ['Phase 5', 'Phase 5'],
  ['III', 'III'],
])('%s is in %s', (area, group) => expect(areaGroup(area)).toBe(group));
