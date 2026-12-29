// S1 step 5: Explore's ranked list and search (canvas 5a to 5c). The ranking rule and the "New"
// rule, rank order per neighbourhood and per city, search by letter case, part words and
// neighbourhoods, and each board state on screen.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import CafeListScreen from '../src/app/(tabs)/explore/list';
import PreviewScreen from '../src/app/preview';
import type { MapCafe } from '../src/data';
import { getAppEnv } from '../src/lib/appEnv';
import { NO_FILTERS } from '../src/lib/map/cafes';
import {
  cardLine,
  listMeta,
  placeIn,
  rankLabel,
  rankOrder,
  ratingLine,
  searchRank,
  shownInList,
  spokenRow,
  walkLine,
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
import { screenJson } from '../testing/screenJson';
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

describe('what a row says (canvas 5a)', () => {
  const oakline = () => cafe('oakline');

  it('shows the place on the list’s scale, or "New" under 5 reviews', () => {
    expect(rankLabel(oakline(), 'area')).toBe('#1');
    expect(placeIn(cafe('ferrow'), 'area')).toBe(1);
    expect(placeIn(cafe('ferrow'), 'city')).toBe(cafe('ferrow').rank!.inCity);
    expect(rankLabel(cafe('thistle'), 'area')).toBe('New');
    expect(rankLabel({ ...oakline(), reviews: 4 }, 'area')).toBe('New');
  });

  it('orders ranked cafés first, then the new ones, most reviewed first', () => {
    const order = rankOrder([cafe('thistle'), cafe('dovecote'), cafe('larkspur')], 'area');
    expect(names(order)).toEqual(['Larkspur', 'Thistle', 'Dovecote']);
  });

  it('says the stars, or how many reviews a new café has', () => {
    expect(ratingLine(oakline())).toBe('4.7 (203)');
    expect(ratingLine(cafe('thistle'))).toBe('3 reviews so far');
    expect(ratingLine({ rating: null, reviews: 1 })).toBe('1 review so far');
    expect(ratingLine({ rating: null, reviews: 0 })).toBe('No reviews yet');
    expect(searchRank(oakline())).toBe('#1 · 4.7');
    expect(searchRank(cafe('thistle'))).toBe('New');
  });

  it('says the walk and the hours, and where the café is across the city', () => {
    const now = city().clock;
    expect(listMeta(oakline(), now, false)).toBe('14 min walk · Open until 11 pm');
    expect(listMeta(cafe('saltbox'), now, false)).toBe('10 min walk · Closed · opens 8 am');
    expect(listMeta(oakline(), now, true)).toBe('Gulberg III · 14 min walk · Open until 11 pm');
    const off = boardCity('locationOff').cafes.find((c) => c.id === 'oakline')!;
    expect(listMeta(off, now, false)).toBe('Open until 11 pm');
    expect(walkLine(45)).toBe('45 min walk');
    expect(walkLine(60)).toBe('1 hr walk');
    expect(walkLine(91)).toBe('1 hr 31 min walk');
    expect(walkLine(null)).toBeNull();
  });

  it('says the card in pink words: yours, a ready reward, or the card the café gives', () => {
    expect(cardLine(oakline())).toEqual({ text: 'Your card 3 of 10', ready: false });
    expect(cardLine(cafe('lantern'))).toEqual({ text: 'Reward ready', ready: true });
    expect(cardLine(cafe('juniper'))).toEqual({ text: '8-punch card', ready: false });
  });

  it('gives every row a spoken label', () => {
    expect(spokenRow(oakline(), city().clock, { scale: 'area', withArea: false })).toBe(
      'Oakline, number 1 in Gulberg III, rated 4.7 from 203 reviews, 14 min walk, open until 11 pm, your card 3 of 10',
    );
    expect(spokenRow(cafe('thistle'), city().clock, { scale: 'city', withArea: true })).toBe(
      'Thistle, new, not ranked yet, Gulberg II, 32 min walk, open until 8 pm, 6-punch card',
    );
  });

  it('keeps what the map’s Open now and My cards keep', () => {
    const list = boardRanked({ kind: 'nearby' })!;
    expect(names(shownInList(list, { ...NO_FILTERS, openNow: true }))).not.toContain('Saltbox');
    expect(names(shownInList(list, { ...NO_FILTERS, myCards: true }))).toEqual([
      'Oakline',
      'Grove Coffee',
      'Lantern',
    ]);
    // The list has no Events filter: it shows every café.
    expect(shownInList(list, { ...NO_FILTERS, events: true })).toHaveLength(10);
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

async function renderList(
  params: Record<string, string> = {},
  board = '8.7 Ranked list, Gulberg III',
) {
  await openBoard(board);
  mockParams = params;
  await render(<CafeListScreen />);
  await act(async () => {});
  const strip = screen.queryByTestId('mini-map');
  if (strip) {
    await fireEvent(strip, 'layout', { nativeEvent: { layout: { width: 350, height: 140 } } });
    await act(async () => {});
  }
}

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const row = (id: string) => within(screen.getByTestId(`list-row-${id}`));
const listed = () =>
  screen.queryAllByTestId(/^list-row-/).map((el) => String(el.props.testID).slice(9));

/** Scrolls the list, its rows 130 high in a view of 500. */
const scrollTo = (y: number) =>
  fireEvent.scroll(screen.getByTestId('list-scroll'), {
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { width: 390, height: listed().length * 130 },
      layoutMeasurement: { width: 390, height: 500 },
    },
  });
async function scrollToEnd() {
  for (let rows = 0; rows < listed().length;) {
    rows = listed().length;
    await scrollTo(rows * 130 - 500);
  }
}

describe('5a the ranked list', () => {
  it('ranks Gulberg III from verified visitors’ reviews, with Change', async () => {
    await renderList();
    expect(screen.getByRole('header', { name: 'Top cafés in Gulberg III' })).toBeOnTheScreen();
    expect(screen.getByText("Ranked from verified visitors' reviews")).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Change neighbourhood, Gulberg III' }),
    ).toBeOnTheScreen();
    expect(listed()).toEqual([
      'oakline',
      'grove-coffee',
      'lantern',
      'juniper',
      'nightjar',
      'saltbox',
      'fernhouse',
      'tiller',
      'sable',
      'marigold',
    ]);
  });

  it('draws the rank and stars in white and the card line in pink', async () => {
    await renderList();
    expect(row('oakline').getByText('#1')).toHaveStyle({ color: colors.white });
    expect(row('oakline').getByText('Oakline')).toHaveStyle({ fontSize: 20 });
    expect(row('oakline').getByText('4.7 (203)')).toHaveStyle({ color: colors.white });
    expect(row('oakline').getByText('14 min walk · Open until 11 pm')).toHaveStyle({
      color: colors.textMuted,
    });
    expect(row('oakline').getByText('Your card 3 of 10')).toHaveStyle({
      color: colors.pink,
      borderColor: colors.pink,
    });
    expect(row('lantern').getByText('Reward ready')).toHaveStyle({
      color: colors.onNeon,
      backgroundColor: colors.pink,
    });
    expect(row('juniper').getByText('8-punch card')).toHaveStyle({ color: colors.pink });
  });

  it('gives every row a spoken label and opens the café page', async () => {
    await renderList();
    const grove = screen.getByRole('button', {
      name: /^Grove Coffee, number 2 in Gulberg III, rated 4.6 from 128 reviews, 4 min walk/,
    });
    await fireEvent.press(grove);
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/explore/cafe/[id]',
      params: { id: 'grove-coffee' },
    });
    expect(screen.getAllByRole('button', { name: /, number \d+ in Gulberg III,/ })).toHaveLength(
      10,
    );
  });

  it('opens with Open now on from the preview, as drawn, and turns it off again', async () => {
    await renderList({ open: '1', at: '1' });
    expect(screen.getByRole('button', { name: 'Open now' })).toBeSelected();
    expect(listed()).not.toContain('saltbox');
    await press('Open now');
    expect(screen.getByRole('button', { name: 'Open now' })).not.toBeSelected();
    expect(listed()).toContain('saltbox');
  });

  it('keeps only your cards with My cards', async () => {
    await renderList();
    await press('My cards');
    expect(listed()).toEqual(['oakline', 'grove-coffee', 'lantern']);
    await press('Open now');
    expect(listed()).toEqual(['oakline', 'grove-coffee', 'lantern']);
  });

  it('says when the filters leave nothing, and shows every café again', async () => {
    await renderList({ area: 'DHA Phase 5' });
    await press('My cards');
    expect(listed()).toEqual([]);
    expect(
      screen.getByText('No café here matches these filters. Turn one off to see more.'),
    ).toBeOnTheScreen();
    await press('Show every café');
    expect(listed()).toEqual(['tidewater', 'kestrel', 'wrenfield']);
  });

  it('shows the first café on the mini map and goes back to the map from it', async () => {
    await renderList();
    expect(
      screen.getByRole('button', {
        name: 'Open the map. Oakline, first in the list, is highlighted',
      }),
    ).toBeOnTheScreen();
    expect(screen.getByText('1 Oakline', { includeHiddenElements: true })).toHaveStyle({
      backgroundColor: colors.pink,
    });
    await press(/^Open the map/);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('goes back to the map from the Map and List switch', async () => {
    await renderList();
    expect(screen.getByRole('tab', { name: 'List' })).toBeSelected();
    await fireEvent.press(screen.getByRole('tab', { name: 'Map' }));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('is in rank order with no walk times when location is off (as 3e)', async () => {
    await renderList({}, '8.7 Ranked list, location off');
    expect(listed().slice(0, 3)).toEqual(['oakline', 'grove-coffee', 'lantern']);
    expect(row('oakline').getByText('Open until 11 pm')).toBeOnTheScreen();
    expect(screen.queryByText(/min walk/)).toBeNull();
  });

  it('ranks the whole city, saying where each café is', async () => {
    await renderList({ scope: 'city' });
    expect(screen.getByRole('header', { name: 'Top cafés in Lahore' })).toBeOnTheScreen();
    expect(listed().slice(0, 3)).toEqual(['oakline', 'grove-coffee', 'larkspur']);
    expect(row('larkspur').getByText('#3')).toBeOnTheScreen();
    expect(
      row('larkspur').getByText('Gulberg II · 24 min walk · Open until 10 pm'),
    ).toBeOnTheScreen();
    await scrollToEnd();
    expect(row('tidewater').getByText(/^DHA Phase 5 · 1 hr 31 min walk/)).toBeOnTheScreen();
  });

  it('draws a dozen rows of a long list, and more as it scrolls', async () => {
    await renderList({ scope: 'city' });
    const all = boardRanked({ kind: 'city' })!.cafes.map((cafe) => cafe.id);
    expect(all.length).toBeGreaterThan(12);
    expect(listed()).toEqual(all.slice(0, 12));
    // More than two screens from the end: nothing more yet.
    await scrollTo(0);
    expect(listed()).toHaveLength(12);
    await scrollTo(300);
    expect(listed()).toEqual(all.slice(0, 24));
    await scrollToEnd();
    expect(listed()).toEqual(all);
  });

  it('shows a café too new to rank as New, after the ranked ones', async () => {
    await renderList({ area: 'Gulberg II' });
    expect(listed().at(-1)).toBe('thistle');
    expect(row('thistle').getByText('New')).toHaveStyle({ color: colors.white });
    expect(row('thistle').getByText('3 reviews so far')).toBeOnTheScreen();
  });

  it('fits 360 wide at the largest text, the top scrolling with the list', async () => {
    mockWindow = { width: 360, height: 640, scale: 3, fontScale: 2 };
    await renderList();
    const scroll = within(screen.getByTestId('list-scroll'));
    expect(
      scroll.getByRole('search', { name: 'Search cafés or neighbourhoods' }),
    ).toBeOnTheScreen();
    expect(scroll.getByRole('header', { name: 'Top cafés in Gulberg III' })).toBeOnTheScreen();
    expect(listed()).toHaveLength(10);
    expect(screen.getByRole('button', { name: /^Change neighbourhood/ })).toHaveStyle({
      minHeight: 48,
    });
  });

  it('never says "club" or "points"', async () => {
    await renderList();
    expect(screenJson()).not.toMatch(/club|points/i);
  });
});

describe('5b and 5c search', () => {
  const field = () => screen.getByLabelText('Search cafés or neighbourhoods');

  it('opens from the search box with the field ready to type', async () => {
    await renderList();
    await fireEvent.press(screen.getByRole('search', { name: 'Search cafés or neighbourhoods' }));
    expect(screen.getByTestId('cafe-search')).toBeOnTheScreen();
    expect(field().props.value).toBe('');
    // Nothing typed yet: the city and every neighbourhood, to pick from.
    expect(screen.getByRole('button', { name: /^All of Lahore, \d+ cafés$/ })).toBeOnTheScreen();
  });

  it('finds neighbourhoods with their counts, then the cafés in Gulberg III (5b)', async () => {
    await renderList({ search: 'Gulb' });
    expect(field().props.value).toBe('Gulb');
    expect(screen.getByRole('header', { name: 'Neighbourhoods' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Gulberg III, 10 cafés' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Gulberg II, 5 cafés' })).toBeOnTheScreen();
    expect(screen.getAllByText('Gulb')[0]).toHaveStyle({
      fontFamily: 'AtkinsonHyperlegibleNext_600SemiBold',
    });
    expect(screen.getByRole('header', { name: 'Cafés in Gulberg' })).toBeOnTheScreen();
    const oakline = within(screen.getByTestId('search-row-oakline'));
    expect(oakline.getByText('14 min walk · Open until 11 pm')).toBeOnTheScreen();
    expect(oakline.getByText('#1 · 4.7')).toHaveStyle({ color: colors.white });
    expect(
      within(screen.getByTestId('search-row-saltbox')).getByText(
        '10 min walk · Closed · opens 8 am',
      ),
    ).toBeOnTheScreen();
  });

  it('opens a neighbourhood’s ranked list, and a café’s page', async () => {
    await renderList({ search: 'Gulb' });
    await fireEvent.press(screen.getByTestId('search-row-grove-coffee'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/explore/cafe/[id]',
      params: { id: 'grove-coffee' },
    });
    await press('Gulberg II, 5 cafés');
    expect(screen.queryByTestId('cafe-search')).toBeNull();
    expect(screen.getByRole('header', { name: 'Top cafés in Gulberg II' })).toBeOnTheScreen();
  });

  it('follows what is typed, whatever the letter case', async () => {
    await renderList({ search: '' });
    await fireEvent.changeText(field(), 'LANTERN');
    await act(async () => {});
    expect(screen.getByRole('header', { name: 'Cafés' })).toBeOnTheScreen();
    expect(screen.getByTestId('search-row-lantern')).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('search-row-lantern-model-town')).getByText(
        /^Model Town · \d+ min walk/,
      ),
    ).toBeOnTheScreen();
  });

  it('says when nothing matches, and Clear search starts again (5c)', async () => {
    await renderList({ search: 'bluebird' });
    expect(screen.getByRole('header', { name: 'No cafés match "bluebird"' })).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Check the spelling, or search by neighbourhood. Commotion adds partner cafés one at a time, so yours may not be here yet.',
      ),
    ).toBeOnTheScreen();
    const clears = screen.getAllByRole('button', { name: 'Clear search' });
    // The X in the field and the button under the words.
    expect(clears).toHaveLength(2);
    await fireEvent.press(clears[1]!);
    await act(async () => {});
    expect(field().props.value).toBe('');
    expect(screen.queryByText(/No cafés match/)).toBeNull();
    expect(screen.getByRole('button', { name: /^All of Lahore/ })).toBeOnTheScreen();
  });

  it('goes back to the list with Cancel', async () => {
    await renderList({ search: 'Gulb' });
    await press('Cancel');
    expect(screen.queryByTestId('cafe-search')).toBeNull();
    expect(screen.getByTestId('cafe-list')).toBeOnTheScreen();
  });

  it('changes the neighbourhood from Change, marking the one shown', async () => {
    await renderList();
    await press('Change neighbourhood, Gulberg III');
    expect(screen.getByRole('button', { name: 'Gulberg III, 10 cafés' })).toBeSelected();
    await press(/^All of Lahore/);
    expect(screen.getByRole('header', { name: 'Top cafés in Lahore' })).toBeOnTheScreen();
    await press('Change neighbourhood, all of Lahore');
    expect(screen.getByRole('button', { name: /^All of Lahore/ })).toBeSelected();
  });
});

describe('the preview page', () => {
  it.each([
    ['8.7 Ranked list, Gulberg III', { open: '1' }],
    ['8.7 Ranked list, location off', {}],
    ['8.7 Ranked list, all of Lahore', { scope: 'city' }],
    ['8.7 Ranked list, Gulberg II with a new café', { area: 'Gulberg II' }],
    ['8.8 Search, a neighbourhood ("Gulb")', { search: 'Gulb' }],
    ['8.8 Search, a café by name ("lantern")', { search: 'lantern' }],
    ['8.9 Search, no results ("bluebird")', { search: 'bluebird' }],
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
});
