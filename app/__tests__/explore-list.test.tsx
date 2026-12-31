// Explore's café list and search (boards 8.7 to 8.9 and 8.18 to 8.21). The ranking rule and the "New" rule,
// rank order per neighbourhood and per city, search by letter case, part words and areas, slips of the
// finger, and each board on screen.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { BackHandler, Keyboard, StyleSheet } from 'react-native';

import CafeListScreen, { TYPING_MS } from '../src/app/(tabs)/explore/list';
import PreviewScreen from '../src/app/preview';
import { foundItems } from '../src/components/explore/SearchPanel';
import type { CafeSearch, MapCafe } from '../src/data';
import { setConnection } from '../src/data/sim/connection';
import type { MissingCafeResult } from '../src/data/types/cafes';
import { getAppEnv } from '../src/lib/appEnv';
import { routeLabel } from '../src/lib/directions';
import { NO_FILTERS, subLine, walkText, walkTime } from '../src/lib/map/cafes';
import { cafeList, type ListOrder } from '../src/lib/cafeList';
import { closeSearch, slips } from '../src/lib/closeNames';
import {
  listLine,
  placeIn,
  placesIn,
  rankOrder,
  rowMeta,
  scoreText,
  spokenRow,
  topOf,
} from '../src/lib/rankedList';
import {
  cafeScore,
  cityAverage,
  PRIOR_REVIEWS,
  rankCafes,
  reviewWeight,
  sumReviews,
  type Rankable,
} from '../src/lib/ranking';
import { foundNothing, matchParts, nameMatches, normalise, searchCity } from '../src/lib/search';
import { colors } from '../src/theme';
import {
  boardCity,
  boardExplore,
  boardRanked,
  boardSearch,
  openBoard,
  type ExploreState,
} from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
const mockRouter = {
  navigate: jest.fn(),
  push: jest.fn(),
  dismissTo: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  canGoBack: () => true,
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useRouter: () => mockRouter,
    usePathname: () => '/explore/list',
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    Redirect: () => null,
  };
});
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
let mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
  jest.mocked(getAppEnv).mockReturnValue('dev');
});

afterEach(async () => {
  jest.restoreAllMocks();
  await act(() => setConnection('online'));
});

const city = () => boardCity();
const cafe = (id: string, state: ExploreState = 'default') =>
  boardCity(state).cafes.find((c) => c.id === id)!;
const names = (cafes: MapCafe[]) => cafes.map((c) => c.name);

describe('the ranking rule (CLAUDE.md, Ranking)', () => {
  const rankable = (
    id: string,
    area: string,
    stars: number,
    reviews: number,
    ageDays = 0,
  ): Rankable => ({
    id,
    name: id,
    area,
    reviews,
    sums: sumReviews(Array.from({ length: reviews }, () => ({ stars, ageDays }))),
  });

  it('halves a review’s weight every 12 months', () => {
    expect(reviewWeight(0)).toBe(1);
    expect(reviewWeight(365)).toBeCloseTo(0.5);
    expect(reviewWeight(730)).toBeCloseTo(0.25);
  });

  it('scores (C × m + Σ w·r) / (C + Σ w), with C = 10 and m the city average', () => {
    expect(PRIOR_REVIEWS).toBe(10);
    expect(cafeScore({ weight: 10, weightedStars: 50 }, 4)).toBeCloseTo(4.5);
    // A café with no reviews scores the city average.
    expect(cafeScore({ weight: 0, weightedStars: 0 }, 4.2)).toBeCloseTo(4.2);
    expect(
      cityAverage([
        { weight: 1, weightedStars: 5 },
        { weight: 3, weightedStars: 9 },
      ]),
    ).toBeCloseTo(3.5);
  });

  it('shows "New" until a café has 5 reviews', () => {
    const places = rankCafes([rankable('four', 'A', 5, 4), rankable('five', 'A', 4, 5)]);
    expect(places.get('four')).toBeNull();
    expect(places.get('five')).toEqual({ inArea: 1, inCity: 1 });
  });

  it('ranks per neighbourhood and per city, best score first', () => {
    const places = rankCafes([
      rankable('a1', 'A', 4.8, 100),
      rankable('b1', 'B', 4.6, 100),
      rankable('a2', 'A', 4.4, 100),
      rankable('b2', 'B', 4.2, 100),
    ]);
    expect(places.get('a1')).toEqual({ inArea: 1, inCity: 1 });
    expect(places.get('b1')).toEqual({ inArea: 1, inCity: 2 });
    expect(places.get('a2')).toEqual({ inArea: 2, inCity: 3 });
    expect(places.get('b2')).toEqual({ inArea: 2, inCity: 4 });
  });

  it('pulls a café with few reviews toward the city average, and old reviews count less', () => {
    const few = rankCafes([
      rankable('few', 'A', 5, 5),
      rankable('many', 'A', 4.7, 200),
      rankable('rest', 'A', 3.5, 200),
    ]);
    expect(few.get('many')?.inArea).toBe(1);
    const old = rankCafes([
      rankable('old', 'A', 5, 40, 3 * 365),
      rankable('recent', 'A', 4.6, 40),
      rankable('rest', 'A', 3.5, 200),
    ]);
    expect(old.get('recent')?.inArea).toBe(1);
  });

  it('gives an equal score to the café with more reviews', () => {
    const places = rankCafes([rankable('few', 'A', 4, 10), rankable('more', 'A', 4, 30)]);
    expect(places.get('more')?.inArea).toBe(1);
  });
});

describe('the invented cafés, ranked by the rule', () => {
  it('puts Gulberg III in the boards’ order (canvas 3a and 5a)', () => {
    const list = boardRanked({ kind: 'nearby' })!;
    expect(list.area).toBe('Gulberg III');
    expect(names(list.cafes)).toEqual([
      'Oakline',
      'Grove Coffee',
      'Lantern',
      'Juniper',
      'Nightjar',
      'Saltbox',
      'Fernhouse',
      'Tiller',
      'Sable',
      'Marigold',
    ]);
    expect(list.cafes.map((c) => c.rank?.inArea)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('gives the map, the café page and the lists the same ranks', () => {
    const grove = boardExplore().cafes.find((c) => c.id === 'grove-coffee')!;
    expect(grove.rank).toEqual({ area: 'Gulberg', inArea: 2, inCity: 2 });
    expect(cafe('ferrow').rank).toMatchObject({ area: 'Model Town', inArea: 1 });
  });

  it('ranks the whole city with every ranked café once, then the new ones', () => {
    const list = boardRanked({ kind: 'city' })!;
    expect(list.area).toBeNull();
    const ranked = list.cafes.filter((c) => c.rank);
    expect(ranked.map((c) => c.rank!.inCity)).toEqual(ranked.map((_, k) => k + 1));
    expect(names(list.cafes.slice(-2))).toEqual(['Quince', 'Bramblegate']);
    expect(list.cafes).toHaveLength(city().cafes.length);
  });

  it('moves the others up when Grove is too new to rank (4d)', () => {
    const list = boardRanked({ kind: 'nearby' }, 'newCafe')!;
    expect(cafe('grove-coffee', 'newCafe').rank).toBeNull();
    expect(names(list.cafes).slice(0, 2)).toEqual(['Oakline', 'Lantern']);
    expect(cafe('lantern', 'newCafe').rank?.inArea).toBe(2);
    expect(list.cafes.at(-1)?.name).toBe('Grove Coffee');
  });

  it('has no list for a neighbourhood without partner cafés', () => {
    expect(boardRanked({ kind: 'area', area: 'Iqbal Town' })).toBeNull();
  });
});

describe('what a row says (8.7 and 8.21)', () => {
  const oakline = () => cafe('oakline');

  it('has the score, or none under 5 reviews: it shows "New"', () => {
    expect(scoreText(oakline())).toBe('4.7');
    expect(scoreText(cafe('thistle'))).toBeNull();
    expect(placeIn(oakline(), 'area')).toBe(1);
    expect(placeIn(cafe('ferrow'), 'city')).toBe(cafe('ferrow').rank!.inCity);
    expect(placeIn({ ...oakline(), reviews: 4 }, 'area')).toBeNull();
  });

  it('orders ranked cafés first, then the new ones, most reviewed first', () => {
    const order = rankOrder([cafe('thistle'), cafe('dovecote'), cafe('larkspur')], 'area');
    expect(names(order)).toEqual(['Larkspur', 'Thistle', 'Dovecote']);
  });

  it('counts the places of a list: of the city, one area, or several together', () => {
    const all = city().cafes;
    expect(placesIn(all)(cafe('larkspur'))).toBe(cafe('larkspur').rank!.inCity);
    expect(placesIn(all, ['Gulberg II'])(cafe('larkspur'))).toBe(1);
    const gulberg = all.filter((c) => c.area.startsWith('Gulberg'));
    const placeOf = placesIn(gulberg, ['Gulberg II', 'Gulberg III']);
    const ranked = rankOrder(gulberg, 'city').filter((c) => c.rank);
    expect(ranked.map(placeOf)).toEqual(ranked.map((_, i) => i + 1));
    expect(placeOf(cafe('thistle'))).toBeNull();
  });

  it('says the walk, the area where it is another one, and the hours', () => {
    const now = city().clock;
    // The hour keeps its am or pm on its line, and a dot stays with what it follows.
    expect(rowMeta(oakline(), now, false)).toBe('14 min\u00a0· Open until 11\u00a0pm');
    expect(rowMeta(cafe('saltbox'), now, false)).toBe(
      '10 min\u00a0· Closed\u00a0· opens 8\u00a0am',
    );
    expect(rowMeta(oakline(), now, true)).toBe(
      '14 min\u00a0· Gulberg III\u00a0· Open until 11\u00a0pm',
    );
    expect(rowMeta(cafe('fernhouse'), now, false)).toMatch(
      /^\d+ min\u00a0· Open until 12\u00a0am\u00a0· Not confirmed$/,
    );
    const off = boardCity('locationOff').cafes.find((c) => c.id === 'oakline')!;
    expect(rowMeta(off, now, false)).toBe('Open until 11\u00a0pm');
    expect(walkTime(45)).toBe('45 min');
    // From an hour's walk on, how far it is.
    expect([59, 60, 61].map(walkTime)).toEqual(['59 min', '5 km', '5 km']);
    expect([59, 60, 61].map(walkText)).toEqual(['59 min walk', '5 km', '5 km']);
    expect([59, 60, 61].map(routeLabel)).toEqual(['Route · 59\u00a0min', 'Route', 'Route']);
    expect(walkText(103)).toBe('8 km');
    expect(walkTime(null)).toBeNull();
  });

  it('gives every row a spoken label', () => {
    const now = city().clock;
    expect(spokenRow(oakline(), now, { withArea: false })).toBe(
      'Oakline, your card, 14 min walk, open until 11\u00a0pm, rated 4.7, number 1 in Gulberg',
    );
    expect(spokenRow(cafe('lantern'), now, { withArea: false })).toMatch(
      /^Lantern, reward ready, /,
    );
    expect(spokenRow(cafe('fernhouse'), now, { withArea: false })).toMatch(
      /open until 12\sam, not confirmed, rated \d\.\d, number \d+ in Gulberg$/,
    );
    expect(spokenRow(cafe('thistle'), now, { withArea: true })).toBe(
      'Thistle, 32 min walk, Gulberg II, open until 8\u00a0pm, new, not ranked yet',
    );
    expect(
      spokenRow(oakline(), now, { withArea: true, place: { number: 3, of: 'Lahore' } }),
    ).toMatch(/number 3 in Lahore$/);
  });

  it('has the map’s line over it, and names the area or the city it is of', () => {
    const explore = boardExplore();
    const some = (n: number) => explore.cafes.slice(0, n);
    const line = (more: Partial<Parameters<typeof listLine>[2]>, filters = NO_FILTERS) =>
      listLine(explore, filters, { order: 'nearest', place: null, shown: some(10), ...more });
    expect(line({})).toBe(subLine(explore, NO_FILTERS, some(10)));
    expect(line({ order: 'topRated' })).toBe('Lahore · 10 cafés');
    expect(line({ place: 'Gulberg', shown: some(1) })).toBe('Gulberg · 1 café');
    const all = { openNow: true, myCards: true, events: false };
    expect(line({ place: 'Gulberg' }, all)).toBe('Gulberg · 10 cafés open now with your card');
    const events = { ...NO_FILTERS, events: true };
    expect(line({ place: 'Cantt', shown: some(2) }, events)).toBe(
      'Cantt · 2 cafés with events this week',
    );
    expect(line({ place: 'Cantt', shown: some(2), tight: true }, events)).toBe(
      'Cantt · 2 cafés with events',
    );
    expect(line({ place: 'Cantt', shown: [] }, events)).toBe('Cantt · no events this week');
    expect(
      listLine(boardExplore('locationOff'), NO_FILTERS, {
        order: 'topRated',
        place: null,
        shown: some(9),
      }),
    ).toBe('Lahore · 9 cafés · location is off');
  });
});

describe('search (canvas 5b and 5c)', () => {
  it('ignores letter case and accents', () => {
    expect(normalise('  Café  GROVE ')).toBe('cafe grove');
    expect(nameMatches('Gulberg III', 'GULB')).toBe(true);
    expect(nameMatches('Gulberg III', 'gUlB')).toBe(true);
    expect(nameMatches('Café Lune', 'cafe')).toBe(true);
  });

  it('matches part words from the start of any word', () => {
    expect(nameMatches('Gulberg III', 'Gulb')).toBe(true);
    expect(nameMatches('Grove Coffee', 'cof')).toBe(true);
    expect(nameMatches('Lantern Model Town', 'model to')).toBe(true);
    expect(nameMatches('Gulberg III', 'berg')).toBe(false);
    expect(nameMatches('Grove Coffee', '')).toBe(false);
    expect(nameMatches('Grove Coffee', '   ')).toBe(false);
  });

  it('finds Gulberg III as "Gulberg 3"', () => {
    expect(nameMatches('Gulberg III', 'gulberg 3')).toBe(true);
    expect(nameMatches('Gulberg II', 'gulberg 3')).toBe(false);
    expect(nameMatches('DHA Phase 5', 'phase 5')).toBe(true);
  });

  it('finds neighbourhoods with their café counts, then the cafés in the first (5b)', () => {
    const found = boardSearch('Gulb');
    expect(found.neighbourhoods).toEqual([
      { name: 'Gulberg III', cafes: 10 },
      { name: 'Gulberg II', cafes: 5 },
    ]);
    expect(found.groups).toEqual([
      { name: 'Gulberg', cafes: 15, areas: ['Gulberg III', 'Gulberg II'] },
    ]);
    expect(found.inArea).toMatchObject({
      area: 'Gulberg',
      areas: ['Gulberg III', 'Gulberg II'],
      total: 15,
    });
    expect(found.inArea!.cafes).toHaveLength(15);
    expect(boardSearch('Gulberg 3').inArea).toMatchObject({ area: 'Gulberg III', total: 10 });
    expect(boardSearch('Gulberg 3').groups).toEqual([]);
    expect(names(boardSearch('Gulberg III').inArea!.cafes).slice(0, 4)).toEqual([
      'Oakline',
      'Grove Coffee',
      'Lantern',
      'Juniper',
    ]);
    expect(found.named).toEqual([]);
    expect(found.city).toBeNull();
  });

  it('finds cafés by name across the city', () => {
    const found = boardSearch('lantern');
    expect(found.neighbourhoods).toEqual([]);
    expect(found.inArea).toBeNull();
    expect(names(found.named)).toEqual(['Lantern', 'Lantern Model Town']);
  });

  it('lists every café in a neighbourhood found by name, best ranked first', () => {
    const found = boardSearch('model town');
    expect(found.neighbourhoods).toEqual([{ name: 'Model Town', cafes: 4 }]);
    expect(names(found.inArea!.cafes)).toEqual([
      'Ferrow',
      'Lantern Model Town',
      'Brambling',
      'Dovecote',
    ]);
  });

  it('lists the city and every neighbourhood when nothing is typed', () => {
    const found = boardSearch('');
    expect(found.city).toEqual({ name: 'Lahore', cafes: city().cafes.length });
    expect(found.neighbourhoods.map((hood) => hood.name)).toEqual([
      'Gulberg III',
      'Gulberg II',
      'Model Town',
      'DHA Phase 5',
      'Cantt',
      'Garden Town',
      'Johar Town',
    ]);
    expect(foundNothing(found)).toBe(false);
    expect(boardSearch('lah').city?.name).toBe('Lahore');
  });

  it('finds nothing for a café that is not on Commotion (5c)', () => {
    expect(foundNothing(boardSearch('bluebird'))).toBe(true);
    expect(foundNothing(searchCity({ city: 'Lahore', clock: 0, cafes: [] }, 'grove'))).toBe(true);
  });

  it('marks the part of a name the search matched', () => {
    expect(matchParts('Gulberg III', 'Gulb')).toEqual([
      { text: 'Gulb', match: true },
      { text: 'erg III', match: false },
    ]);
    expect(matchParts('Gulberg III', 'gulberg 3')).toEqual([
      { text: 'Gulberg', match: true },
      { text: ' ', match: false },
      { text: 'III', match: true },
    ]);
    expect(matchParts('Model Town', 'x')).toEqual([{ text: 'Model Town', match: false }]);
  });
});

describe('a slip of the finger (8.8)', () => {
  it('counts slips against the start of a word', () => {
    expect(slips('grve', 'grove', 1)).toBe(1);
    expect(slips('lantren', 'lantern', 1)).toBe(1);
    expect(slips('gulbreg', 'gulberg', 1)).toBe(1);
    // As far as it was typed.
    expect(slips('lamte', 'lantern', 1)).toBe(1);
    expect(slips('bluebird', 'grove', 2)).toBe(Infinity);
  });

  it('finds what was meant, and nothing for a name nobody has', () => {
    const mended = (query: string) => closeSearch(city(), query);
    expect(names(mended('grve cofee')!.named)).toEqual(['Grove Coffee']);
    expect(mended('Gulbreg')!.inArea!.area).toBe('Gulberg');
    expect(mended('bluebird')).toBeNull();
    // Too short to tell, and nothing wrong with it.
    expect(mended('jnp')).toBeNull();
    expect(mended('grove')).toBeNull();
  });
});

const LABEL = 'Search cafés or areas';

async function renderList(
  params: Record<string, string> = {},
  board = '8.7 Café list, nearest first',
) {
  await openBoard(board);
  mockParams = params;
  await render(<CafeListScreen />);
  await act(async () => {});
}

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const row = (id: string) => within(screen.getByTestId(`list-row-${id}`));
const rows = () =>
  screen.queryAllByTestId(/^list-row-/).map((el) => String(el.props.testID).slice(9));
const all = (order: ListOrder, state?: ExploreState) =>
  cafeList(boardExplore(state), order).cafes.map((c) => c.id);
/** The simulated map has the cafés around; search knows the whole city. */
const inCity = (order: ListOrder, areas: string[]) =>
  cafeList({ position: boardExplore().position, cafes: city().cafes }, order, areas).cafes.map(
    (c) => c.id,
  );

/** Scrolls a list to its end, so that every row was drawn once. */
async function scrollThrough(id = 'list-scroll') {
  const seen = new Set(rows());
  await fireEvent(screen.getByTestId(id), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 500 } },
  });
  await fireEvent(screen.getByTestId(id), 'contentSizeChange', 390, 60 * 80);
  for (let y = 0; y < 60 * 80; y += 400) {
    await fireEvent.scroll(screen.getByTestId(id), {
      nativeEvent: {
        contentOffset: { x: 0, y },
        contentSize: { width: 390, height: 60 * 80 },
        layoutMeasurement: { width: 390, height: 500 },
      },
    });
    // A list adds rows in small batches, a moment after the scroll.
    await act(async () => new Promise((resolve) => setTimeout(resolve, 60)));
    rows().forEach((r) => seen.add(r));
  }
  return [...seen];
}

describe('8.7 the café list, nearest first', () => {
  it('has every café of the city, with a card and without, nearest first', async () => {
    await renderList();
    const nearest = all('nearest');
    expect(nearest).toHaveLength(boardExplore().cafes.length);
    expect(nearest).toContain('fernhouse');
    expect(rows()).toEqual(nearest);
    expect(screen.getByTestId('list-line')).toHaveTextContent(
      `Gulberg III · ${nearest.length} cafés`,
    );
    expect(
      screen.getByRole('button', { name: 'Order: Nearest first. Tap for Top rated' }),
    ).toBeOnTheScreen();
    expect(screen.getByText("Ranked from visitors' reviews")).toBeOnTheScreen();
  });

  it('draws the rows as they come into view, not 3,000 at once', async () => {
    const some = boardExplore();
    const many = Array.from({ length: 3000 }, (_, i) => ({
      ...some.cafes[i % some.cafes.length]!,
      id: `cafe-${i}`,
      walkMinutes: i,
      lat: some.position!.lat + i / 1e3,
      lon: some.position!.lon,
    }));
    const source = jest.requireActual<typeof import('../src/data/active')>('../src/data/active');
    await openBoard('8.7 Café list, nearest first');
    jest.spyOn(source.dataSource(), 'explore').mockResolvedValue({ ...some, cafes: many });
    await render(<CafeListScreen />);
    await act(async () => {});
    expect(screen.getByTestId('list-line')).toHaveTextContent(/^Gulberg III · 3,?000 cafés$/);
    expect(rows()).toEqual(many.slice(0, 12).map((c) => c.id));
    expect((await scrollThrough()).length).toBeGreaterThan(12);
    expect(rows().length).toBeLessThan(200);
  });

  it('has the score in white with the place beside it, and no card line', async () => {
    await renderList();
    expect(row('grove-coffee').getByText('Grove Coffee')).toHaveStyle({ fontSize: 20 });
    expect(row('grove-coffee').getByText('4.6 · #2')).toHaveStyle({ color: colors.white });
    expect(row('grove-coffee').getByText(' · #2')).toHaveStyle({ color: colors.textMuted });
    expect(row('grove-coffee').getByText('4 min · Open until 6 pm')).toHaveStyle({
      color: colors.textMuted,
    });
    expect(row('fernhouse').getByText(/Open until 12 am · Not confirmed$/)).toBeOnTheScreen();
    expect(screen.queryByText(/punch card|Your card|Reward ready/)).toBeNull();
  });

  it('gives every row a spoken label and opens the café page', async () => {
    await renderList();
    await press(/^Grove Coffee, your card, 4 min walk, open until 6\spm, rated 4.6, number 2 in/);
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/explore/cafe/[id]',
      params: { id: 'grove-coffee' },
    });
  });

  it('has the filters of the map, Events for verified people', async () => {
    await renderList();
    await press('My cards');
    expect(rows()).toEqual(all('nearest').filter((id) => cafe(id).punches !== null));
    expect(screen.getByTestId('list-line')).toHaveTextContent(/ cafés with your card$/);
    await press('My cards');
    await press('Open now');
    expect(rows()).not.toContain('saltbox');
    await press('Open now');
    await press('Events');
    const hosts = new Set(boardExplore().events.map((event) => event.cafeId));
    expect(rows()).toEqual(all('nearest').filter((id) => hosts.has(id)));
  });

  it('has no Events filter for somebody who is not verified', async () => {
    await renderList({}, 'A5 Communities tab, not verified');
    expect(screen.queryByRole('button', { name: 'Events' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Open now' })).toBeOnTheScreen();
  });

  it('says when the filters leave nothing, and shows every café again', async () => {
    await renderList({ search: 'DHA' });
    await press('DHA Phase 5, 3 cafés');
    await press('My cards');
    expect(rows()).toEqual([]);
    expect(
      screen.getByText('No café here matches these filters. Turn one off to see more.'),
    ).toBeOnTheScreen();
    await press('Show every café');
    expect(rows()).toEqual(inCity('nearest', ['DHA Phase 5']));
  });

  it('goes back to the map beside the search box', async () => {
    await renderList();
    await press('Back to the map');
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('fits 360 wide at the largest text, the top scrolling with the list', async () => {
    mockWindow = { width: 360, height: 640, scale: 3, fontScale: 2 };
    await renderList();
    const scroll = within(screen.getByTestId('list-scroll'));
    expect(scroll.getByRole('search', { name: LABEL })).toBeOnTheScreen();
    expect(scroll.getByTestId('list-order')).toHaveStyle({ minHeight: 48 });
    expect(rows()).toHaveLength(all('nearest').length);
  });

  it('never says "club", "points" or "partner"', async () => {
    await renderList();
    for (const word of [/club/i, /points/i, /partner/i])
      expect(screen.queryByText(word)).toBeNull();
  });
});

describe('8.21 the café list, top rated', () => {
  it('ranks the city on a tap, the place in front, the new ones last', async () => {
    await renderList();
    await press('Order: Nearest first. Tap for Top rated');
    const top = all('topRated');
    expect(rows()).toEqual(top);
    expect(screen.getByTestId('list-line')).toHaveTextContent(`Lahore · ${top.length} cafés`);
    expect(row('oakline').getByText('#1')).toHaveStyle({ color: colors.white, fontSize: 24 });
    // The number stands in front only, and a café outside your area says where it is.
    expect(row('oakline').getByText('4.7')).toBeOnTheScreen();
    expect(row('oakline').getByText('14 min · Open until 11 pm')).toBeOnTheScreen();
    expect(row('ferrow').getByText('45 min · Model Town · Open until 10 pm')).toBeOnTheScreen();
    await press('Order: Top rated. Tap for Nearest first');
    expect(rows()).toEqual(all('nearest'));
  });

  it('keeps the numbers in one column, as wide as the longest of the list', async () => {
    await renderList({ order: 'topRated', at: '1' }, '8.21 Café list, top rated');
    // #1 to #20 in the invented city: every row leaves room for two figures.
    for (const id of rows()) {
      expect(row(id).getByText('#00', { includeHiddenElements: true })).toHaveStyle({ opacity: 0 });
    }
    const cafes = boardExplore().cafes;
    const nth = (n: number) => ({
      ...cafes[0]!,
      reviews: 9,
      rank: { ...cafes[0]!.rank!, inCity: n },
    });
    expect(topOf([nth(9)], undefined, 'Lahore').digits).toBe(1);
    expect(topOf([nth(9), nth(104)], undefined, 'Lahore').digits).toBe(3);
    expect(topOf([], undefined, 'Lahore').digits).toBe(1);
  });

  it('ranks one area by its own places, New in place of a score', async () => {
    await renderList({ search: 'Gulberg II' });
    await press('Gulberg II, 5 cafés');
    await press('Order: Nearest first. Tap for Top rated');
    expect(rows()).toEqual(inCity('topRated', ['Gulberg II']));
    expect(row(rows()[0]!).getByText('#1')).toBeOnTheScreen();
    expect(rows().at(-1)).toBe('thistle');
    expect(row('thistle').getByText('New')).toHaveStyle({ color: colors.white });
    expect(row('thistle').queryByText(/#\d*[1-9]/)).toBeNull();
    expect(row('thistle').getByText('32 min · Open until 8 pm')).toBeOnTheScreen();
  });

  it('never renumbers for a filter', async () => {
    await renderList();
    await press('Order: Nearest first. Tap for Top rated');
    await press('My cards');
    const lantern = cafe('lantern').rank!.inCity;
    expect(row('lantern').getByText(`#${lantern}`)).toBeOnTheScreen();
  });

  it('is on with location off: no walk times, and a tap turns location on', async () => {
    await renderList({}, '8.7 Café list, location off');
    expect(rows()).toEqual(all('topRated', 'locationOff'));
    expect(screen.queryByText(/\d min/)).toBeNull();
    expect(screen.getByTestId('list-line')).toHaveTextContent(/ · location is off$/);
    await press(/^Order: Top rated\. Location is off\./);
    await waitFor(() => expect(screen.getByText('Nearest first')).toBeOnTheScreen());
    const source = jest.requireActual<typeof import('../src/data/active')>('../src/data/active');
    const here = (await source.dataSource().explore())!;
    expect(rows()).toEqual(cafeList(here, 'nearest').cafes.map((c) => c.id));
    expect(row('grove-coffee').getByText(/^\d+ min · /)).toBeOnTheScreen();
  });
});

describe('search', () => {
  const field = () => screen.getByLabelText(LABEL);
  const type = async (text: string) => {
    await fireEvent.changeText(field(), text);
    // The server is asked once the fingers rest.
    await act(async () => new Promise((resolve) => setTimeout(resolve, TYPING_MS + 50)));
  };

  it('is ready to type from the map: the keyboard, and the list until two letters (8.18)', async () => {
    const { focus } = jest.requireActual<{ default: { focus: jest.Mock } }>(
      '@react-native/jest-preset/jest/MockNativeMethods',
    ).default;
    await renderList({ search: 'Gulb' });
    expect(focus).not.toHaveBeenCalled();
    await screen.unmount();
    await renderList({ type: '1' });
    expect(focus).toHaveBeenCalled();
    expect(screen.getByTestId('cafe-search')).toBeOnTheScreen();
    expect(field().props.value).toBe('');
    expect(rows()).toEqual(all('nearest'));
    await type('G');
    expect(rows()).toEqual(all('nearest'));
    expect(screen.queryByTestId('search-results')).toBeNull();
    await type('Gu');
    expect(screen.getByTestId('search-results')).toBeOnTheScreen();
  });

  it('opens from the search box, and Cancel goes back to the list', async () => {
    await renderList();
    await fireEvent.press(screen.getByRole('search', { name: LABEL }));
    expect(screen.getByTestId('cafe-search')).toBeOnTheScreen();
    await press('Cancel');
    expect(screen.queryByTestId('cafe-search')).toBeNull();
    expect(screen.getByTestId('cafe-list')).toBeOnTheScreen();
  });

  it('finds areas and groups of them first, then every café in the best (8.8)', async () => {
    await renderList({ search: 'Gulb' });
    expect(field().props.value).toBe('Gulb');
    expect(screen.getByRole('header', { name: 'Areas' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Gulberg, 15 cafés' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Gulberg III, 10 cafés' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Gulberg II, 5 cafés' })).toBeOnTheScreen();
    expect(screen.getAllByText('Gulb')[0]).toHaveStyle({
      fontFamily: 'AtkinsonHyperlegibleNext_600SemiBold',
    });
    expect(screen.getByRole('header', { name: 'Cafés in Gulberg' })).toBeOnTheScreen();
    // Two areas in one: only a café outside yours says where it is.
    expect(row('grove-coffee').getByText('4 min · Open until 6 pm')).toBeOnTheScreen();
    const both = inCity('nearest', ['Gulberg II', 'Gulberg III']);
    expect((await scrollThrough('search-results')).sort()).toEqual([...both].sort());
  });

  it('makes an area found the list, and Back what was found', async () => {
    const back = jest.spyOn(BackHandler, 'addEventListener');
    await renderList({ search: 'Gulb' });
    await press('Gulberg II, 5 cafés');
    expect(screen.queryByTestId('cafe-search')).toBeNull();
    expect(screen.getByTestId('list-line')).toHaveTextContent('Gulberg II · 5 cafés');
    expect(rows()).toEqual(inCity('nearest', ['Gulberg II']));
    await act(async () => (back.mock.calls.at(-1)![1] as () => void)());
    expect(field().props.value).toBe('Gulb');
    await press('Gulberg, 15 cafés');
    expect(screen.getByTestId('list-line')).toHaveTextContent('Gulberg · 15 cafés');
    await press('Show every café, not only Gulberg');
    expect(rows()).toEqual(all('nearest'));
  });

  it('follows what is typed, whatever the letter case, and says where each café is', async () => {
    await renderList({ search: 'Gulb' });
    await type('LANTERN');
    expect(screen.getByRole('header', { name: 'Cafés' })).toBeOnTheScreen();
    expect(rows()).toEqual(['lantern', 'lantern-model-town']);
    expect(row('lantern-model-town').getByText(/ · Model Town · /)).toBeOnTheScreen();
    expect(screen.queryByTestId('search-more')).toBeNull();
  });

  it('forgives a slip, and still takes a name like it that is missing', async () => {
    await renderList({ search: 'grve cofee' });
    expect(rows()).toEqual(['grove-coffee']);
    await press("Can't find your café? Tell us");
    expect(screen.getByText('No café called grve cofee yet')).toBeOnTheScreen();
    expect(screen.getByLabelText('Café').props.value).toBe('grve cofee');
  });

  it('says how many more there are than it shows', () => {
    const found = boardSearch('lantern');
    const items = foundItems({ ...found, namedTotal: 1312 }, [], false);
    expect(items.at(-1)).toMatchObject({
      text: 'These are the first 2 of 1,312 cafés. Type more of the name to find yours.',
    });
    expect(foundItems(found, [], false).at(-1)).toMatchObject({ kind: 'cafe' });
  });

  it('never shows an older answer over a newer one', async () => {
    await renderList({ search: 'Gulb' });
    const source = jest.requireActual<typeof import('../src/data/active')>('../src/data/active');
    const answers: Record<string, (found: CafeSearch) => void> = {};
    jest
      .spyOn(source.dataSource(), 'searchCafes')
      .mockImplementation((query) => new Promise((resolve) => (answers[query] = resolve)));
    await type('oakl');
    await type('lantern');
    await act(async () => answers.lantern!(boardSearch('lantern')));
    await act(async () => answers.oakl!(boardSearch('oakl')));
    expect(rows()).toEqual(['lantern', 'lantern-model-town']);
  });
});

describe('8.9 nothing found, and 8.19 sent', () => {
  const send = async () => {
    await fireEvent.press(screen.getByTestId('missing-send'));
    await act(async () => {});
  };
  const tell = (answer: MissingCafeResult | Error) => {
    const source = jest.requireActual<typeof import('../src/data/active')>('../src/data/active');
    return jest.spyOn(source.dataSource(), 'tellMissingCafe').mockImplementation(async () => {
      if (answer instanceof Error) throw answer;
      return answer;
    });
  };

  it('asks for the café, its name filled in and the area optional, and thanks for it', async () => {
    await renderList({ search: 'bluebird' });
    expect(screen.getByRole('header', { name: 'No café called bluebird yet' })).toBeOnTheScreen();
    expect(screen.getByText("Can't find your café? Tell us")).toBeOnTheScreen();
    expect(screen.getByRole('image', { name: 'An empty lot on a quiet street' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Café').props.value).toBe('bluebird');
    const told = tell({ ok: true });
    await fireEvent.changeText(screen.getByLabelText('Café'), ' Bluebird ');
    await fireEvent.changeText(screen.getByLabelText('Area (optional)'), 'Model Town');
    await send();
    expect(told).toHaveBeenCalledWith('Bluebird', 'Model Town');
    expect(screen.getByText('Thanks. Our team will look for Bluebird.')).toBeOnTheScreen();
    await press('Back to the map');
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('ends above the keyboard, which is open from the search before the form comes', async () => {
    const heard: Partial<Record<string, (event: unknown) => void>> = {};
    const listen = jest.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      heard[name] = listener as (event: unknown) => void;
      return { remove: () => {} } as ReturnType<typeof Keyboard.addListener>;
    });
    await renderList({ type: '1' });
    await fireEvent(screen.getByTestId('cafe-search'), 'layout', {
      persist: () => {},
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 750 } },
    });
    await act(async () =>
      heard.keyboardWillShow?.({
        endCoordinates: { screenX: 0, screenY: 508, width: 390, height: 336 },
      }),
    );
    await fireEvent.changeText(screen.getByLabelText(LABEL), 'bluebird');
    expect(await screen.findByTestId('missing-send')).toBeOnTheScreen();
    const page = screen.getByTestId('cafe-search');
    expect(StyleSheet.flatten(page.props.style).paddingBottom).toBe(750 - 508);
    expect(within(page).getByTestId('missing-send')).toBeOnTheScreen();
    listen.mockRestore();
  });

  it('leaves the area out when it is empty', async () => {
    await renderList({ search: 'bluebird' });
    const told = tell({ ok: true });
    await send();
    expect(told).toHaveBeenCalledWith('bluebird', undefined);
  });

  it.each([
    ['name', "Write the café's name in English letters, up to 80 characters."],
    ['area', 'Write the area in up to 60 characters, or leave it empty.'],
    ['words', 'A word here is not allowed on Commotion. Change it and try again.'],
    ['day', 'You told us about 20 cafés today. Send this one tomorrow.'],
    ['not_saved', 'That did not send. Try again.'],
  ])('says in one sentence why it was refused: %s', async (reason, text) => {
    await renderList({ search: 'bluebird' });
    tell({ ok: false, reason });
    await send();
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(screen.queryByTestId('missing-sent')).toBeNull();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('says so when it never got there, and when the name is empty', async () => {
    await renderList({ search: 'bluebird' });
    const told = tell(new Error('down'));
    await send();
    expect(screen.getByText('That did not send. Try again.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Café'), '  ');
    await send();
    expect(screen.getByText(/^Write the café's name/)).toBeOnTheScreen();
    expect(told).toHaveBeenCalledTimes(1);
  });

  it('asks a signed-out person to sign in, and comes back with what was typed', async () => {
    await renderList({ search: 'bluebird' });
    await fireEvent.changeText(screen.getByLabelText('Area (optional)'), 'Johar & co');
    tell({ ok: false, reason: 'signed_out' });
    await send();
    const next = '/explore/list?search=bluebird&missing=bluebird&missingArea=Johar%20%26%20co';
    expect(mockRouter.push).toHaveBeenLastCalledWith(`/sign-in?next=${encodeURIComponent(next)}`);
    expect(screen.getByText('Sign in to send this. What you typed stays here.')).toBeOnTheScreen();
  });

  it('opens with the form as it was after signing in', async () => {
    await renderList({ search: 'bluebird', missing: 'Bluebird', missingArea: 'Johar & co' });
    expect(screen.getByLabelText(LABEL).props.value).toBe('bluebird');
    expect(screen.getByLabelText('Café').props.value).toBe('Bluebird');
    expect(screen.getByLabelText('Area (optional)').props.value).toBe('Johar & co');
  });

  it('takes a name in other letters as nothing found', async () => {
    await renderList({ search: 'کیفے' });
    expect(screen.getByTestId('search-empty')).toBeOnTheScreen();
  });

  it('clears the search', async () => {
    await renderList({ search: 'bluebird' });
    await press('Clear the search');
    expect(screen.queryByTestId('search-empty')).toBeNull();
    expect(rows()).toEqual(all('nearest'));
  });
});

describe('8.20 no internet', () => {
  it('says so over the list the phone has, and searches that', async () => {
    await renderList();
    await act(() => setConnection('offline'));
    await act(async () => {});
    await fireEvent.press(screen.getByRole('search', { name: LABEL }));
    expect(screen.getByLabelText('No connection. Search needs the internet.')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Saved list' })).toBeOnTheScreen();
    expect(rows()).toEqual(all('nearest'));
    // The field stays, and what is saved can still be found; else the whole of it.
    await fireEvent.changeText(screen.getByLabelText(LABEL), 'lantern');
    expect(rows()).toEqual(['lantern']);
    await fireEvent.changeText(screen.getByLabelText(LABEL), 'bluebird');
    expect(rows()).toEqual(all('nearest'));
    expect(screen.queryByTestId('search-empty')).toBeNull();
    await act(() => setConnection('online'));
  });

  it('has the list itself with how old it is', async () => {
    await renderList();
    await act(() => setConnection('offline'));
    await act(async () => {});
    expect(screen.getByLabelText(/^No internet\. Showing the list as of/)).toBeOnTheScreen();
    expect(rows()).toEqual(all('nearest'));
    await act(() => setConnection('online'));
  });

  it('says when the search did not load for another reason', async () => {
    await renderList({ search: 'Gulb' });
    const source = jest.requireActual<typeof import('../src/data/active')>('../src/data/active');
    jest.spyOn(source.dataSource(), 'searchCafes').mockRejectedValue(new Error('down'));
    await fireEvent.changeText(screen.getByLabelText(LABEL), 'oakl');
    await waitFor(() =>
      expect(
        screen.getByLabelText('Search did not load. The problem is on our side.'),
      ).toBeOnTheScreen(),
    );
    expect(rows()).toEqual(all('nearest'));
  });
});

describe('the preview page', () => {
  it.each([
    ['8.7 Café list, nearest first', {}],
    ['8.7 Café list, location off', {}],
    ['8.21 Café list, top rated', { order: 'topRated' }],
    ['8.18 Search, ready to type', { type: '1' }],
    ['8.8 Search, an area ("Gulb")', { search: 'Gulb' }],
    ['8.8 Search, a café by name ("lantern")', { search: 'lantern' }],
    ['8.9 Search, nothing found ("bluebird")', { search: 'bluebird' }],
    ['8.19 Search, a missing café sent', { sent: 'bluebird' }],
  ])('opens %s in the Explore tab', async (label, params) => {
    await render(<PreviewScreen />);
    await act(async () => {});
    await fireEvent.press(screen.getByRole('button', { name: label }));
    await waitFor(() =>
      expect(mockRouter.dismissTo).toHaveBeenLastCalledWith({
        pathname: '/explore/list',
        params: { ...params, at: expect.any(String) },
      }),
    );
  });

  it('draws 8.21 and 8.19 as it opens them', async () => {
    await renderList({ order: 'topRated', at: '1' }, '8.21 Café list, top rated');
    expect(screen.getByText('Top rated')).toBeOnTheScreen();
    await screen.unmount();
    await renderList({ sent: 'bluebird', at: '2' }, '8.19 Search, a missing café sent');
    expect(screen.getByText('Thanks. Our team will look for bluebird.')).toBeOnTheScreen();
  });
});
