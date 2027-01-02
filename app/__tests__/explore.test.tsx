// S1 steps 3, 4 and 8: the Explore screen as the scroll-up map (D57, canvas 3a to 3f and C1a to
// C1c), its filters, gestures and buttons, the café sheet over it (4a to 4d and 4f), and the
// preview page entries that open them.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Profiler } from 'react';
import * as Location from 'expo-location';
import { AccessibilityInfo, BackHandler, Linking, StyleSheet } from 'react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';
import { getAnimatedStyle } from 'react-native-reanimated';

import ExploreScreen from '../src/app/(tabs)/explore';
import { cardMaxHeight } from '../src/components/explore/MapCard';
import { ExploreTop } from '../src/components/explore/ExploreTop';
import { TextScalePreviewContext } from '../src/components/ui/textScale';
import PreviewScreen from '../src/app/preview';
import { POSITION } from '../src/data/invented/explore';
import { dataSource } from '../src/data';
import { setLocation, skipAhead } from '../src/data/sim';
import { getAppEnv } from '../src/lib/appEnv';
import { cafeList } from '../src/lib/cafeList';
import { somebodyLeft } from '../src/lib/departures';
import { frontRow } from '../src/lib/map/scroll';
import { colors } from '../src/theme';
import { find, layOut as boxesOf, type Json } from '../testing/layout';
import { colourUses } from '../testing/screenJson';
import { boardExplore, openBoard } from '../testing/world';

// The Leaderboard is hidden (lib/leaderboardShown): its kept code is checked as it shows.
jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
let mockReduceMotion = true;
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => mockReduceMotion }));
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
    useLocalSearchParams: () => mockParams,
    useNavigation: () => ({ getParent: () => undefined, isFocused: () => true }),
    useIsFocused: () => true,
    // The screen is always in front here.
    usePathname: () => '/explore',
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    Redirect: () => null,
  };
});
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
let mockWindow = { width: 390, height: 780, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

const mockGetAppEnv = jest.mocked(getAppEnv);
const hidden = { includeHiddenElements: true };
const granted = { status: 'granted', granted: true, canAskAgain: true } as never;
const refused = { status: 'denied', granted: false, canAskAgain: true } as never;
const fix = { coords: { latitude: POSITION.lat, longitude: POSITION.lon } } as never;

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockReduceMotion = true;
  mockWindow = { width: 390, height: 780, scale: 3, fontScale: 1 };
  mockGetAppEnv.mockReturnValue('dev');
  // With the world on the phone's own location, the phone is asked where it is: here it says.
  // Not allowed yet, until the phone asks.
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(refused);
  jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue(granted);
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(fix);
});

/** Explore as a board opens it, or with no params on the board's world. */
async function renderExplore(board?: string, width = 390, height = 560) {
  const { params } = await openBoard(board ?? '5.1 Explore, the map');
  mockParams = board && params ? params : {};
  await renderMap(width, height);
}

/** Explore on the phone's own location. */
async function renderOnThePhonesLocation() {
  await openBoard('5.1 Explore, the map');
  await setLocation({ kind: 'phone' });
  await renderMap(390);
}

async function renderMap(width: number, height = 560) {
  await render(<ExploreScreen />);
  await act(async () => {});
  // With the full page over it from the start, the map is there and nobody can reach it.
  await fireEvent(screen.getByTestId('map-area', hidden), 'layout', {
    nativeEvent: { layout: { y: 120, width, height } },
  });
  await act(async () => {});
}

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const card = () => within(screen.getByTestId('map-card'));
const sheet = () => within(screen.getByTestId('cafe-sheet'));
const styleOf = (id: string) => screen.getByTestId(id).props.style;
// Its types leave out the view it reads.
const styleNow = (id: string) =>
  (
    getAnimatedStyle as unknown as (view: unknown) => {
      opacity: number;
      transform: { translateX?: number; translateY?: number }[];
    }
  )(screen.getByTestId(id, hidden));
/** A hut the customer can reach now: the café in focus and those just above it. */
const hut = (name: RegExp | string) => screen.queryByRole('button', { name });
/** The hut in focus: the one selected (a filter chip on is selected too). */
const focused = () => {
  const huts = screen
    .getAllByRole('button', { selected: true })
    .filter((element) => String(element.props.testID).startsWith('hut-'));
  expect(huts).toHaveLength(1);
  return huts[0]!;
};

const GROVE = 'Grove Coffee, your card, 4 min walk, open until 6\u00a0pm';
const FERNHOUSE = 'Fernhouse, 5 min walk, open until 12\u00a0am, not confirmed';
// Juniper counts toward Ayesha's new cafés challenge (the map's cyan follows the real challenges).
const JUNIPER =
  'Juniper, counts toward your challenge, Try 3 new cafés with a punch card, 7 min walk, open until 10\u00a0pm';
/** Route as a screen reader hears it (canvas 4a): it opens Google Maps. */
const ROUTE = 'Route to Grove Coffee, 4 min walk. Opens Google Maps';
/** Google Maps walking directions to a café: its name together with its position. */
function mapsLink(id: string) {
  const { lat, lon, name } = boardExplore().cafes.find((cafe) => cafe.id === id)!;
  const at = encodeURIComponent(`${name}, ${lat.toFixed(6)},${lon.toFixed(6)}`);
  return `https://www.google.com/maps/dir/?api=1&destination=${at}&travelmode=walking`;
}

/** A drag on the map: down moves up the map to cafés further away. */
async function drag(dy: number, velocityY = 0) {
  const pan = createGestureController('scroll-map-pan');
  await act(async () => {
    pan.begin({ translationY: 0, velocityY: 0 });
    pan.activate({ translationY: 0, velocityY: 0 });
    pan.update({ translationY: dy, velocityY });
    pan.end({ translationY: dy, velocityY });
  });
  await act(async () => {});
}

/** A finger on the box, the sheet or the full page: up is below 0. Without a speed it stands still before it lets go. */
async function pull(dy: number, velocityY = 0) {
  const pan = createGestureController('cafe-surface-pan');
  await act(async () => {
    pan.begin({ translationY: 0, velocityY: 0 });
    pan.activate({ translationY: 0, velocityY: 0 });
    pan.update({ translationY: dy, velocityY });
    pan.end({ translationY: dy, velocityY });
  });
  await act(async () => {});
}
/** The full page over the map, with its own way back. */
const onThePage = () => {
  expect(screen.getByTestId('cafe-page')).toBeOnTheScreen();
  expect(screen.queryByTestId('cafe-sheet')).toBeNull();
  expect(screen.queryByTestId('map-card')).toBeNull();
  expect(screen.queryByTestId('explore-top')).toBeNull();
  // It is the map's own surface: no page is put on top of it.
  expect(mockRouter.push).not.toHaveBeenCalled();
};

describe('behind the two buttons, and beside a name', () => {
  it('draws no café behind the buttons until its name is on the map (5.1)', async () => {
    await renderExplore();
    // Lantern stands in the last column, its name above the map: not drawn, and nothing to tap.
    expect(styleNow('row-lantern').opacity).toBe(0);
    // One in another column shows as before.
    expect(styleNow('row-juniper').opacity).toBeGreaterThan(0.4);
    await fireEvent.press(screen.getByTestId('hut-lantern'));
    expect(focused()).toHaveAccessibleName(GROVE);
    // The next café brings its name onto the map, and the café with it.
    await press('Next café, further up the map');
    await waitFor(() => expect(styleNow('row-lantern').opacity).toBeGreaterThan(0.4));
    await fireEvent.press(screen.getByTestId('hut-lantern'));
    expect(focused()).toHaveAccessibleName(/^Lantern/);
  });

  it('keeps a mark over its name while the sheet only gets taller (8.16)', async () => {
    await renderExplore();
    await fireEvent.press(screen.getByTestId('hut-fernhouse'));
    await fireEvent.press(screen.getByTestId('hut-fernhouse'));
    const rise = (height: number) =>
      fireEvent(screen.getByTestId('cafe-sheet'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 358, height } },
      });
    const across = () => styleNow('marks-juniper').transform[0]!.translateX;
    const fallen = () => styleNow('marks-juniper').transform[1]!.translateY!;
    await rise(260);
    await waitFor(() => expect(fallen()).toBe(0));
    expect(styleNow('stem-juniper').opacity).toBe(1);
    // Asked for a card: the sheet grows, and the mark comes down its stem.
    await rise(286);
    await waitFor(() => expect(fallen()).toBeGreaterThan(0));
    expect(across()).toBe(0);
    expect(fallen()).toBeLessThanOrEqual(12);
  });
});

// A café is in focus in every render that has cafés on the map, not only once things have settled.
describe('the café in focus, render by render', () => {
  /** The huts in focus after each commit that had cafés to show. */
  let commits: string[][] = [];
  const record = () => {
    // Before `render` returns there is nothing to look at yet, and no cafés either.
    let line: unknown;
    try {
      line = screen.queryByText(/^Gulberg III · [1-9]\d* cafés?/);
    } catch {
      return;
    }
    if (!line) return;
    commits.push(
      screen
        .queryAllByRole('button', { selected: true })
        .map((element) => String(element.props.testID))
        .filter((id) => id.startsWith('hut-')),
    );
  };
  const watched = () => (
    <Profiler id="explore" onRender={record}>
      <ExploreScreen />
    </Profiler>
  );
  const layOut = () =>
    fireEvent(screen.getByTestId('map-area'), 'layout', {
      nativeEvent: { layout: { y: 120, width: 390, height: 560 } },
    });
  const without = () => commits.filter((huts) => huts.length !== 1);

  beforeEach(() => {
    commits = [];
  });

  it('has one from the first, when a filter leaves the first café out', async () => {
    const { params } = await openBoard('5.6 Events on, one tonight');
    mockParams = params!;
    await render(watched());
    await act(async () => {});
    await layOut();
    await act(async () => {});
    expect(commits.length).toBeGreaterThan(0);
    expect(without()).toEqual([]);
    expect(focused()).toHaveAccessibleName(/^Juniper/);
  });

  it.each([
    ['with motion', false],
    ['with reduced motion', true],
  ])('keeps one as a filter drops the café in focus, %s', async (_, reduced) => {
    mockReduceMotion = reduced;
    const { params } = await openBoard('5.2 Explore, Lantern in focus');
    mockParams = params!;
    await render(watched());
    await act(async () => {});
    await layOut();
    await act(async () => {});
    commits = [];
    await press('Events');
    // Long enough for the rows to close up.
    await act(() => new Promise((resolve) => setTimeout(resolve, 1500)));
    expect(commits.length).toBeGreaterThan(0);
    expect(without()).toEqual([]);
    // Lantern was fourth; of the two cafés left, the second has closed up nearest its place, and
    // the map never names the first on the way.
    expect(new Set(commits.flat()).size).toBe(1);
    const name = String(focused().props.accessibilityLabel).split(',')[0]!;
    expect(card().getByText(new RegExp(`at ${name}$`))).toBeOnTheScreen();
  });
});

describe('3a Explore, the scroll-up map', () => {
  it('has no headline: the bar, where you are, the filters and the map', async () => {
    await renderExplore();
    expect(screen.getByText('Explore cafés')).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: 'Find your kind of coffee.' })).toBeNull();
    expect(screen.getByText('Gulberg III · 11 cafés')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Open now' })).not.toBeSelected();
    expect(screen.getByTestId('map')).toBeOnTheScreen();
  });

  it('stands the nearest café at the front, in focus, with its card', async () => {
    await renderExplore();
    expect(focused()).toHaveAccessibleName(GROVE);
    expect(card().getByText('Grove Coffee')).toBeOnTheScreen();
    expect(card().getByText('4 min walk · Open until 6 pm · 1 of 11')).toBeOnTheScreen();
    expect(card().getByText('2 more for your reward')).toHaveStyle({ color: colors.pink });
  });

  it('gives every hut it shows spoken words, and never draws a route or a dot', async () => {
    await renderExplore();
    expect(hut(JUNIPER)).toBeOnTheScreen();
    expect(hut(/^Lantern, your card, reward ready/)).toBeOnTheScreen();
    expect(screen.queryByText('You are here', hidden)).toBeNull();
    expect(screen.queryByTestId('route-card')).toBeNull();
    expect(screen.queryByTestId('route', hidden)).toBeNull();
  });

  it('moves one café per swipe, however long, and puts the next one in focus', async () => {
    await renderExplore();
    await drag(400);
    expect(focused()).toHaveAccessibleName(FERNHOUSE);
    expect(card().getByText('5 min walk · 2 of 11')).toBeOnTheScreen();
    await drag(400);
    expect(focused()).toHaveAccessibleName(/^Juniper/);
    expect(card().getByText('7 min walk · Open until 10 pm · 3 of 11')).toBeOnTheScreen();
    expect(card().getByText('Challenge: Try 3 new cafés with a punch card')).toHaveStyle({
      color: colors.cyan,
    });
    await drag(-20);
    expect(focused()).toHaveAccessibleName(FERNHOUSE);
    await drag(-20);
    expect(focused()).toHaveAccessibleName(GROVE);
  });

  it('leaves the map where it is until the finger has gone 12px', async () => {
    await renderExplore();
    await drag(10);
    expect(focused()).toHaveAccessibleName(GROVE);
  });

  it('moves one café on a fast flick too', async () => {
    await renderExplore();
    await drag(60, 9000);
    expect(focused()).toHaveAccessibleName(FERNHOUSE);
    expect(card().getByText(/· 2 of 11$/)).toBeOnTheScreen();
  });

  it('says which way to go when swiping up at the nearest café, until the map moves on', async () => {
    await renderExplore();
    expect(screen.queryByTestId('map-hint')).toBeNull();
    await drag(-60);
    expect(screen.getByText('Swipe down for cafés further away')).toBeOnTheScreen();
    expect(focused()).toHaveAccessibleName(GROVE);
    await drag(96);
    expect(screen.queryByTestId('map-hint')).toBeNull();
  });

  it('brings a tapped café to the front, and shows its sheet on the next tap', async () => {
    await renderExplore();
    await press(JUNIPER);
    expect(focused()).toHaveAccessibleName(/^Juniper/);
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
    await press(JUNIPER);
    expect(sheet().getByRole('header', { name: 'Juniper' })).toBeOnTheScreen();
  });

  it('offers Next café and Previous café, and says where it went', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await renderExplore();
    await press('Next café, further up the map');
    expect(announce).toHaveBeenLastCalledWith(FERNHOUSE);
    await press('Next café, further up the map');
    expect(focused()).toHaveAccessibleName(/^Juniper/);
    expect(announce).toHaveBeenLastCalledWith(JUNIPER);
    await press('Previous café, nearer');
    await press('Previous café, nearer');
    expect(focused()).toHaveAccessibleName(GROVE);
    // There is nothing nearer than the nearest café.
    await press('Previous café, nearer');
    expect(focused()).toHaveAccessibleName(GROVE);
  });

  it('opens search, the list and notifications', async () => {
    await renderExplore();
    await press('Show as a list');
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/explore/list');
    // The same list, ready to type.
    await press('Search cafés');
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/explore/list?type=1');
    await press('Notifications');
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/notifications');
  });

  it('goes back to the nearest café from the locate button', async () => {
    await renderExplore();
    await drag(96);
    await drag(96);
    await drag(96);
    expect(focused()).toHaveAccessibleName(/^Lantern/);
    await press('Back to the nearest café');
    await act(async () => {});
    expect(focused()).toHaveAccessibleName(GROVE);
  });
});

describe('the star of a waiting reward (5.15)', () => {
  it('stands by itself where the buttons can cover it, so that it can go beside the sign', async () => {
    await renderExplore('5.15 Explore, a café without a punch card');
    expect(hut(/^Lantern, your card, reward ready/)).toBeOnTheScreen();
    expect(screen.getByTestId('star-lantern')).toBeOnTheScreen();
    // No star where nothing waits.
    expect(screen.queryByTestId('star-grove-coffee')).toBeNull();
  });
});

describe('every café of the city (5.1)', () => {
  it('goes on up the street, with longer walks in hours', async () => {
    await renderExplore('5.1 Explore, every café of the city');
    expect(screen.getByText(/^Gulberg III · (?:[2-9]\d) cafés$/)).toBeOnTheScreen();
    expect(focused()).toHaveAccessibleName(GROVE);
  });
});

describe('filters', () => {
  it('takes closed cafés off with Open now, and the rest close up', async () => {
    await renderExplore();
    await drag(96);
    await drag(96);
    await drag(96);
    expect(hut(/^Saltbox/)).toBeOnTheScreen();
    await press('Open now');
    expect(screen.getByRole('button', { name: 'Open now' })).toBeSelected();
    expect(hut(/^Saltbox/)).toBeNull();
    // Lantern stays in focus; Nightjar closes up behind it.
    expect(focused()).toHaveAccessibleName(/^Lantern/);
    expect(card().getByText(/· 4 of 10$/)).toBeOnTheScreen();
    await press('Next café, further up the map');
    expect(focused()).toHaveAccessibleName(/^Nightjar/);
  });

  it('keeps only your cards with My cards', async () => {
    await renderExplore();
    await press('My cards');
    expect(hut(/^Juniper/)).toBeNull();
    expect(hut(/^Lantern/)).toBeOnTheScreen();
    expect(screen.getByText('Gulberg III · 4 cafés with your card')).toBeOnTheScreen();
    expect(card().getByText(/· 1 of 4$/)).toBeOnTheScreen();
  });

  it('says nothing is open when Open now leaves your cards closed at night', async () => {
    await renderExplore('5.5 Explore, nothing open nearby');
    await press('Open now');
    await press('My cards');
    expect(focused()).toHaveAccessibleName(/^Grove Coffee/);
    await press('Open now');
    expect(card().getByText('Nothing is open nearby')).toBeOnTheScreen();
  });
});

describe('3b a café further up in focus', () => {
  it('opens with Lantern in focus, fourth up the map', async () => {
    await renderExplore('5.2 Explore, Lantern in focus');
    expect(focused()).toHaveAccessibleName(/^Lantern/);
    expect(card().getByText('9 min walk · Open until 11 pm · 4 of 11')).toBeOnTheScreen();
    expect(card().getByText('Reward ready · 1 free drink')).toHaveStyle({ color: colors.pink });
  });
});

describe('C1a to C1c Events on', () => {
  it('keeps the cafés with an event this week and floats the community over the hut', async () => {
    await renderExplore('5.6 Events on, one tonight');
    expect(screen.getByRole('button', { name: 'Events' })).toBeSelected();
    expect(screen.getByText('Gulberg III · 2 cafés with events this week')).toBeOnTheScreen();
    expect(hut(/^Grove Coffee/)).toBeNull();
    expect(focused()).toHaveAccessibleName(/^Juniper/);
    expect(
      screen.getByRole('button', { name: 'Margin Notes at Juniper, tonight' }),
    ).toBeOnTheScreen();
    // The list has the same filter on, so it is the same cafés (8.7).
    await press('Show as a list');
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/explore/list');
  });

  it('shows the one event at the café in focus, and your place at it', async () => {
    await renderExplore('5.6 Events on, one tonight');
    expect(card().getByText('Margin Notes at Juniper')).toBeOnTheScreen();
    expect(card().getByText('14 of 20 going')).toBeOnTheScreen();
    expect(card().getByText('Juniper · 7 min walk')).toHaveStyle({ color: colors.white });
    expect(card().getByText("You're going")).toBeOnTheScreen();
    expect(card().queryByRole('button', { name: 'Going' })).toBeNull();
    await fireEvent.press(card().getByRole('button', { name: 'See the event' }));
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/communities/event/[id]',
      params: { id: 'margin-notes' },
    });
  });

  it('has Going for somebody with no place yet, and it opens the event', async () => {
    await renderExplore('5.6 Events on, no place yet');
    expect(card().getByText('13 of 20 going')).toBeOnTheScreen();
    await fireEvent.press(card().getByRole('button', { name: 'Going' }));
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/communities/event/[id]',
      params: { id: 'margin-notes' },
    });
  });

  it('is the same at a café without a card', async () => {
    await renderExplore('5.6 Events on, at a café without a card');
    expect(focused()).toHaveAccessibleName(/^Fernhouse/);
    expect(card().getByText('Night Sketch at Fernhouse')).toBeOnTheScreen();
    expect(card().getByRole('button', { name: 'Going' })).toBeOnTheScreen();
    expect(card().queryByText(/card|partner/i)).toBeNull();
  });

  it.each([
    ['5.6 Events on, no place yet', 'event-button'],
    ['5.6 Events on, at a café without a card', 'event-button'],
    ['5.6 Events on, one tonight', 'map-card-see-event'],
    ['5.6 Events on, you run it', 'map-card-see-event'],
  ])('%s: the whole button shows on the map of a small phone', async (board, button) => {
    mockWindow = { ...mockWindow, width: 360, height: 640 };
    await renderExplore(board, 360, 349);
    await act(async () => new Promise((done) => setTimeout(done, 50)));
    const tree = find(screen.toJSON() as unknown as Json, 'map-card')!;
    const boxes = boxesOf(tree, { width: 360, height: 349, fontScale: 1 });
    const box = boxes.find(({ node }) => node.props.testID === button)!;
    expect(box.height).toBeGreaterThanOrEqual(48);
    expect(box.y + box.height - boxes[0]!.y).toBeLessThanOrEqual(cardMaxHeight(349));
    // A place of your own has the whole line: beside the walk its words had no room at all.
    const mine = card().queryByText("You're going") !== null;
    expect(card().queryByText(/min walk$/) === null).toBe(mine);
  });

  it('with the largest text your place stands in for the number, and the walk is left out', async () => {
    mockWindow = { ...mockWindow, fontScale: 2 };
    await renderExplore('5.6 Events on, one tonight');
    expect(card().getByText("You're going")).toBeOnTheScreen();
    expect(card().getByRole('button', { name: 'See the event' })).toBeOnTheScreen();
    expect(card().queryByText('14 of 20 going')).toBeNull();
    expect(card().queryByText('Juniper · 7 min walk')).toBeNull();
  });

  it('has no Going for whoever runs it', async () => {
    await renderExplore('5.6 Events on, you run it');
    await act(async () => new Promise((done) => setTimeout(done, 50)));
    expect(card().getByText('Margin Notes at Juniper')).toBeOnTheScreen();
    expect(card().queryByRole('button', { name: 'Going' })).toBeNull();
    expect(card().getByRole('button', { name: 'See the event' })).toBeOnTheScreen();
  });

  it('draws two marks, then a +N square, when a café has more events', async () => {
    await renderExplore('5.7 Events on, three at Grove tonight');
    expect(focused()).toHaveAccessibleName(/^Grove Coffee/);
    expect(
      screen.getByRole('button', { name: 'Open Verse at Grove Coffee, tonight' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Second Draft at Grove Coffee, tonight' }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Night Sketch at/ })).toBeNull();
    expect(screen.getByRole('button', { name: '1 more event' })).toBeOnTheScreen();
    // 5.7: every event in the card, soonest first, each opening its page.
    expect(card().getByText('Three events at Grove Coffee')).toBeOnTheScreen();
    expect(card().getByText('4 min walk · tonight')).toBeOnTheScreen();
    expect(card().getByText('9 of 12')).toBeOnTheScreen();
    expect(card().getByText('11 going')).toBeOnTheScreen();
    expect(card().getByText('Night Sketch')).toBeOnTheScreen();
    expect(card().queryByRole('button', { name: /^Show all/ })).toBeNull();
    fireEvent.press(card().getByRole('button', { name: /^Night Sketch, / }));
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/communities/event/[id]',
      params: { id: expect.any(String) },
    });
  });

  it('says when there are no events near you this week', async () => {
    await renderExplore('5.8 Events on, none this week');
    expect(screen.getByText('Gulberg III · no events this week')).toBeOnTheScreen();
    expect(card().getByText('No events this week')).toBeOnTheScreen();
    await press('See communities');
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/communities');
  });

  it("with Events off, shows only tonight's marks, at full strength (D67)", async () => {
    await renderExplore();
    expect(
      screen.getByRole('button', { name: 'Margin Notes at Juniper, tonight' }),
    ).toBeOnTheScreen();
    // Tonight's other one, at a café without a card.
    expect(
      screen.getByRole('button', { name: 'Night Sketch at Fernhouse, tonight' }),
    ).toBeOnTheScreen();
    // Later this week waits for Events on.
    expect(screen.getAllByTestId(/^mark-/)).toHaveLength(2);
    await press('Events');
    expect(screen.getAllByTestId(/^mark-/).length).toBeGreaterThan(2);
  });
});

describe('3d nothing open nearby', () => {
  it('says so, with what opens first, and shows the closed cafés on request', async () => {
    await renderExplore('5.5 Explore, nothing open nearby');
    expect(screen.getByText('Gulberg III · 3:10 am')).toBeOnTheScreen();
    expect(card().getByText('Nothing is open nearby')).toBeOnTheScreen();
    expect(card().getByText(/Grove Coffee opens first, at 7:30 am\.$/)).toBeOnTheScreen();
    expect(hut(/^Grove Coffee/)).toBeNull();
    await press('Show closed cafés too');
    expect(screen.getByRole('button', { name: 'Open now' })).not.toBeSelected();
    expect(focused()).toHaveAccessibleName(/^Grove Coffee.*closed, opens 7:30\sam$/);
  });
});

describe('3e location off', () => {
  it('stands the best ranked café first, with names only and no walk times', async () => {
    await renderExplore('5.9 Explore, location off');
    expect(screen.getByText('Gulberg III · location is off')).toBeOnTheScreen();
    expect(
      screen.getByText(/^Location is off\. Best ranked first, no walk times\.$/),
    ).toBeOnTheScreen();
    expect(focused()).toHaveAccessibleName(/^Oakline/);
    expect(card().getByText('Open until 11 pm · #1 in Gulberg · 1 of 11')).toBeOnTheScreen();
    expect(screen.queryByText(/ min$/, hidden)).toBeNull();
    await press('Turn on');
    await act(async () => {});
    expect(screen.getByText('Gulberg III · 11 cafés')).toBeOnTheScreen();
    expect(focused()).toHaveAccessibleName(GROVE);
  });

  it('shows 3e when the phone refuses location, and asks again on Turn on', async () => {
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue(refused);
    await renderOnThePhonesLocation();
    expect(screen.getByTestId('location-off')).toBeOnTheScreen();
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue(granted);
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(granted);
    await press('Turn on');
    await waitFor(() => expect(screen.queryByTestId('location-off')).toBeNull());
    expect(focused()).toHaveAccessibleName(GROVE);
  });

  describe('a new fix from the phone', () => {
    /** The phone's fix this far north of where it was, read again as when the app comes back. */
    async function moved(metres: number) {
      const lat = POSITION.lat + metres / 111_320;
      jest
        .mocked(Location.getLastKnownPositionAsync)
        .mockResolvedValue({ coords: { latitude: lat, longitude: POSITION.lon } } as never);
      await act(async () => {
        await skipAhead(30_000);
      });
      await act(async () => {});
      expect((await dataSource().explore())!.position!.lat).toBeCloseTo(lat, 8);
    }
    const order = async () =>
      cafeList((await dataSource().explore())!).cafes.map((cafe) => cafe.id);

    beforeEach(() => {
      jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(granted);
    });

    it('leaves the map where it is when the cafés keep their order', async () => {
      await renderOnThePhonesLocation();
      const before = await order();
      await drag(2 * 96);
      const there = focused().props.testID;
      expect(there).not.toBe('hut-grove-coffee');
      await moved(5);
      expect(await order()).toEqual(before);
      expect(focused().props.testID).toBe(there);
    });

    it('starts at the front again somewhere else', async () => {
      await renderOnThePhonesLocation();
      const before = await order();
      await drag(2 * 96);
      await moved(1500);
      const now = await order();
      expect(now).not.toEqual(before);
      expect(focused().props.testID).toBe(`hut-${now[0]}`);
    });
  });

  it('says where the setting is once the phone will not ask again (18.2)', async () => {
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue(refused);
    await renderOnThePhonesLocation();
    jest
      .mocked(Location.getForegroundPermissionsAsync)
      .mockResolvedValue({ status: 'denied', granted: false, canAskAgain: false } as never);
    await press('Turn on');
    await act(async () => {});
    expect(mockRouter.push).toHaveBeenLastCalledWith('/ask-location?blocked=1');
    expect(screen.getByTestId('location-off')).toBeOnTheScreen();
  });
});

describe('3f 360 wide', () => {
  it('stands the cafés in three columns, with the same card and top bar', async () => {
    mockWindow = { ...mockWindow, width: 360 };
    await renderExplore('5.10 Explore, 360 wide', 360);
    expect(screen.getByRole('button', { name: 'Show as a list' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Search cafés' })).toBeOnTheScreen();
    expect(card().getByText('4 min walk · Open until 6 pm · 1 of 11')).toBeOnTheScreen();
    expect(screen.getByTestId('explore')).toHaveStyle({ width: 360 });
  });
});

describe('8.1 the café sheet', () => {
  it('rises on a tap on the café in focus, with the bar and filters still above', async () => {
    await renderExplore();
    await press(GROVE);
    expect(sheet().getByRole('header', { name: 'Grove Coffee' })).toBeOnTheScreen();
    expect(screen.queryByTestId('map-card')).toBeNull();
    expect(screen.getByText('Explore cafés')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Open now' })).toBeOnTheScreen();
    expect(screen.getByTestId('map')).toBeOnTheScreen();
  });

  it('rises on a tap on the card too', async () => {
    await renderExplore();
    await fireEvent.press(screen.getByTestId('map-card-cafe'));
    expect(sheet().getByRole('header', { name: 'Grove Coffee' })).toBeOnTheScreen();
  });

  it('goes straight to the full page on a pull up on the card', async () => {
    await renderExplore();
    await pull(-260);
    onThePage();
    // And a short one leaves the box where it was.
    await press('Back');
    await press('Back to the map');
    await pull(-40);
    expect(screen.getByTestId('map-card')).toBeOnTheScreen();
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
  });

  it('opens the full page on a pull up past 40%, and comes back to the sheet', async () => {
    await renderExplore('8.1 Café sheet, open');
    await pull(-140);
    onThePage();
    await press('Back');
    expect(screen.getByTestId('cafe-sheet')).toBeOnTheScreen();
    expect(screen.queryByTestId('cafe-page')).toBeNull();
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('takes the full page back to the sheet on a pull down from its top', async () => {
    await renderExplore('8.1 Café sheet, open');
    await pull(-140);
    await pull(120);
    expect(screen.getByTestId('cafe-sheet')).toBeOnTheScreen();
  });

  it('stays at peek after a short slow drag', async () => {
    await renderExplore('8.1 Café sheet, open');
    await pull(-20);
    expect(screen.getByTestId('cafe-sheet')).toBeOnTheScreen();
    expect(screen.queryByTestId('cafe-page')).toBeNull();
  });

  it('goes away on a pull down', async () => {
    await renderExplore('8.1 Café sheet, open');
    await pull(120);
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
    expect(screen.getByTestId('map-card')).toBeOnTheScreen();
  });

  it('goes away on a tap on the map above it', async () => {
    await renderExplore('8.1 Café sheet, open');
    await press('Back to the map');
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
  });

  it('shows the rating, hours, your card and the two buttons', async () => {
    await renderExplore('8.1 Café sheet, open');
    expect(sheet().getByLabelText('Open')).toBeOnTheScreen();
    const rating = within(sheet().getByTestId('cafe-rating-line'));
    expect(rating.getByText('4.6')).toHaveStyle({ color: colors.white });
    expect(rating.getByText('#2 in Gulberg')).toBeOnTheScreen();
    expect(rating.getByText('128 reviews')).toBeOnTheScreen();
    expect(sheet().getByText('Open until 6 pm')).toHaveStyle({ color: colors.text });
    expect(sheet().getByText('2 more for your reward')).toHaveStyle({ color: colors.pink });
    expect(sheet().getByText('4 of 6')).toHaveStyle({ color: colors.pink });
    expect(sheet().getByRole('button', { name: ROUTE })).toBeOnTheScreen();
    expect(sheet().getByText('Route · 4\u00A0min')).toBeOnTheScreen();
    expect(sheet().getByRole('button', { name: 'Plan a hangout at Grove Coffee' })).toBeEnabled();
    expect(sheet().queryByText(/[Cc]heck in/)).toBeNull();
  });

  it('opens the card from its cups, and the page at Rating and rank from the rating', async () => {
    await renderExplore('8.1 Café sheet, open');
    await press('Your Grove punch card, 4 of 6 punches, 2 more for your reward. Opens the card');
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/wallet/grove-coffee');
    await press(/Go to rating and rank$/);
    onThePage();
  });

  it('is as tall as what it says, 24 round, borderless, 8 above the tab bar', async () => {
    await renderExplore('8.1 Café sheet, open');
    const ground = screen.getByTestId('cafe-sheet-ground', hidden);
    expect(ground).toHaveStyle({ borderRadius: 24, backgroundColor: colors.surface });
    expect(JSON.stringify(ground.props.style)).not.toMatch(/borderWidth|minHeight/);
    expect(screen.getByTestId('cafe-sheet')).toHaveStyle({
      bottom: 8,
      left: 16,
      right: 16,
    });
    expect(JSON.stringify(styleOf('cafe-sheet'))).not.toMatch(/borderWidth|minHeight/);
  });

  it('opens the full page from the handle and the name', async () => {
    await renderExplore('8.1 Café sheet, open');
    await fireEvent.press(sheet().getByTestId('cafe-sheet-handle'));
    onThePage();
    await press('Back');
    await fireEvent.press(
      sheet().getAllByRole('button', { name: 'Open the full page for Grove Coffee' })[1]!,
    );
    onThePage();
  });

  it('opens the page with a press on the handle', async () => {
    await renderExplore('8.2 Café sheet, closing soon');
    await fireEvent.press(sheet().getByTestId('cafe-sheet-handle'));
    onThePage();
  });

  it('opens Google Maps with the walk, and the map draws no route (D57)', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderExplore('8.1 Café sheet, open');
    await press(ROUTE);
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(openURL).toHaveBeenCalledWith(mapsLink('grove-coffee'));
    expect(screen.getByTestId('cafe-sheet')).toBeOnTheScreen();
    expect(screen.queryByTestId('route-card')).toBeNull();
    expect(screen.queryByTestId('route-error')).toBeNull();
  });

  it('says so in the danger colour when Google Maps does not open', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('No app can open this link'));
    await renderExplore('8.1 Café sheet, open');
    await press(ROUTE);
    await act(async () => {});
    expect(sheet().getByText('Google Maps did not open. Try again.')).toHaveStyle({
      color: colors.danger,
    });
  });

  it('goes away with the back button, back to the map', async () => {
    const listen = jest.spyOn(BackHandler, 'addEventListener');
    await renderExplore('8.1 Café sheet, open');
    const onBack = listen.mock.calls.at(-1)![1];
    let handled: boolean | null | undefined;
    await act(async () => {
      handled = onBack(undefined as never);
    });
    expect(handled).toBe(true);
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
    expect(screen.getByTestId('map-card')).toBeOnTheScreen();
  });

  it('steps back from the page to the sheet and to the map with the back button', async () => {
    const listen = jest.spyOn(BackHandler, 'addEventListener');
    await renderExplore('8.1 Café sheet, open');
    const goBack = async () => {
      let handled: boolean | null | undefined;
      await act(async () => {
        handled = listen.mock.calls.at(-1)![1](undefined as never);
      });
      return handled;
    };
    await fireEvent.press(sheet().getByTestId('cafe-sheet-handle'));
    onThePage();
    expect(await goBack()).toBe(true);
    expect(screen.getByTestId('cafe-sheet')).toBeOnTheScreen();
    expect(await goBack()).toBe(true);
    expect(screen.getByTestId('map-card')).toBeOnTheScreen();
    // From the map it leaves Explore, as before.
    expect(await goBack()).toBe(false);
  });

  it("keeps the map in its place in the phone's tree, so that no street is taken out and put back", async () => {
    await renderExplore('8.1 Café sheet, open');
    expect(screen.getByTestId('map-area')).toHaveProp('collapsable', false);
    await fireEvent.press(sheet().getByTestId('cafe-sheet-handle'));
    onThePage();
    expect(screen.getByTestId('map-area', hidden)).toHaveProp('collapsable', false);
  });

  it('lets a screen reader reach "Back to the map" where the sheet has the room of the header', async () => {
    await renderExplore('8.1 Café sheet, open');
    const back = screen.getByRole('button', { name: 'Back to the map' });
    // Not in the map, which is as small as the header leaves it: the phone would cut it there.
    const inTheMap = within(screen.getByTestId('map-area'));
    expect(inTheMap.queryByRole('button', { name: 'Back to the map' })).toBeNull();
    await fireEvent.press(back);
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
  });

  it('goes one stop on with a flick, however short, also where a slow phone sees all of it at once', async () => {
    await renderExplore('8.1 Café sheet, open');
    await pull(-12, -900);
    onThePage();
    await pull(12, 900);
    expect(screen.getByTestId('cafe-sheet')).toBeOnTheScreen();
    await pull(12, 900);
    expect(screen.getByTestId('map-card')).toBeOnTheScreen();
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
  });

  it('counts what a finger went before the phone told of it: all of a pull in one frame', async () => {
    await renderExplore('8.1 Café sheet, open');
    const pan = createGestureController('cafe-surface-pan');
    await act(async () => {
      pan.begin({ translationY: 0, velocityY: 0 });
      // 90 points down by the time it is the surface's, and no more after that.
      pan.activate({ translationY: 0, velocityY: 0, absoluteY: 90 });
      pan.end({ translationY: 0, velocityY: 0, absoluteY: 90 });
    });
    expect(screen.getByTestId('map-card')).toBeOnTheScreen();
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
  });

  it('leaves no café open for the next person on this phone', async () => {
    await renderExplore('8.1 Café sheet, open');
    await fireEvent.press(sheet().getByTestId('cafe-sheet-handle'));
    onThePage();
    await act(async () => somebodyLeft());
    expect(screen.queryByTestId('cafe-page')).toBeNull();
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
    expect(screen.getByTestId('map-card')).toBeOnTheScreen();
  });

  it('has the page and its words ready before anybody asks, and reads an older one again', async () => {
    jest.useFakeTimers();
    const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
    try {
      const read = jest.spyOn(dataSource(), 'cafePage');
      await renderExplore();
      // A café the map only goes past is not read: its box has to stand still first.
      await pass(300);
      expect(screen.queryByTestId('cafe-sheet', hidden)).toBeNull();
      // The sheet first.
      await pass(400);
      expect(screen.getByTestId('cafe-sheet', hidden)).toBeOnTheScreen();
      expect(screen.queryByTestId('cafe-page', hidden)).toBeNull();
      expect(read).not.toHaveBeenCalled();
      await pass(600);
      expect(screen.getByTestId('cafe-page', hidden)).toBeOnTheScreen();
      // Android fades a scroll bar that nobody sees too, and draws the whole screen again for it.
      const bar = () => screen.getByTestId('cafe-page-scroll', hidden).props;
      expect(bar()).toMatchObject({ showsVerticalScrollIndicator: false });
      // Out of the way of every finger and every screen reader, and of what is on the map.
      expect(screen.queryByTestId('cafe-page')).toBeNull();
      expect(styleNow('cafe-surface-moving')).toMatchObject({
        opacity: 0,
        transform: [{ translateX: 10_000 }],
      });
      expect(read.mock.calls).toEqual([['grove-coffee']]);
      expect(screen.getByTestId('cafe-today', hidden)).toBeOnTheScreen();
      expect(screen.queryByLabelText('Loading the café', hidden)).toBeNull();
      await fireEvent.press(screen.getByTestId('map-card-cafe'));
      await pass(300);
      await fireEvent.press(sheet().getByTestId('cafe-sheet-handle'));
      await pass(300);
      onThePage();
      expect(screen.getByText('Rating and rank')).toBeOnTheScreen();
      expect(read).toHaveBeenCalledTimes(1);
      expect(bar()).toMatchObject({ showsVerticalScrollIndicator: true });
      // The way back finds the sheet as it was, and a page that is opened again later is read again.
      await press('Back');
      await press('Back to the map');
      expect(bar()).toMatchObject({ showsVerticalScrollIndicator: false });
      await pass(11_000);
      await fireEvent.press(screen.getByTestId('map-card-cafe'));
      await pass(300);
      expect(read).toHaveBeenCalledTimes(2);
      // Until the newer one is there, the words stay.
      expect(screen.getByTestId('cafe-today', hidden)).toBeOnTheScreen();
      read.mockRestore();
    } finally {
      jest.useRealTimers();
    }
  });

  it('leaves the place of words that are still to be read empty, and never shows both', async () => {
    jest.useFakeTimers();
    const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
    const real = dataSource().cafePage;
    let answer = () => {};
    const read = jest.spyOn(dataSource(), 'cafePage').mockImplementation(async (id) => {
      await new Promise<void>((done) => (answer = done));
      return real.call(dataSource(), id);
    });
    try {
      await renderExplore();
      await pass(1000);
      await fireEvent.press(screen.getByTestId('map-card-cafe'));
      await pass(300);
      await fireEvent.press(sheet().getByTestId('cafe-sheet-handle'));
      await pass(1000);
      onThePage();
      expect(screen.getByLabelText('Loading the café')).toBeEmptyElement();
      expect(screen.queryByTestId('cafe-today')).toBeNull();
      await act(async () => answer());
      await pass(300);
      expect(screen.getByTestId('cafe-today')).toBeOnTheScreen();
      expect(screen.queryByLabelText('Loading the café')).toBeNull();
    } finally {
      read.mockRestore();
      jest.useRealTimers();
    }
  });

  it('turns round with the back button on its way up, and goes on with motion on', async () => {
    jest.useFakeTimers();
    const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
    try {
      mockReduceMotion = false;
      const listen = jest.spyOn(BackHandler, 'addEventListener');
      await renderExplore();
      await press(GROVE);
      await pass(250);
      const place = () => styleNow('cafe-surface-moving').opacity;
      expect(place()).toBe(1);
      await act(async () => {
        expect(listen.mock.calls.at(-1)![1](undefined as never)).toBe(true);
      });
      await pass(1200);
      expect(place()).toBe(0);
      expect(screen.getByTestId('map-card')).toBeOnTheScreen();
      expect(screen.queryByTestId('cafe-sheet')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('shows the cups to come and what a full card gives where you hold none', async () => {
    await renderExplore();
    await press('Next café, further up the map');
    await press('Next café, further up the map');
    await fireEvent.press(screen.getByTestId('hut-juniper'));
    expect(sheet().getByText('8 punches = 1 free drink')).toHaveStyle({ color: colors.text });
    expect(sheet().queryByRole('button', { name: /Opens the card/ })).toBeNull();
    expect(sheet().queryByTestId('ask-card')).toBeNull();
  });

  it('offers to turn location on over the route when it is off', async () => {
    await renderExplore('5.9 Explore, location off');
    await press('Next café, further up the map');
    await fireEvent.press(screen.getByTestId('hut-grove-coffee'));
    // Google Maps knows where they are: the route is there without it.
    expect(
      sheet().getByRole('button', { name: 'Route to Grove Coffee. Opens Google Maps' }),
    ).toBeEnabled();
    // One burgundy button: the banner's Turn on steps aside while the sheet is up.
    expect(screen.queryByTestId('location-off')).toBeNull();
    await press('Turn on location to see how far it is');
    await act(async () => {});
    expect(sheet().queryByTestId('cafe-turn-on-location')).toBeNull();
    expect(sheet().getByRole('button', { name: ROUTE })).toBeOnTheScreen();
  });

  it('rises on its spring with motion on, and carries on to the page', async () => {
    jest.useFakeTimers();
    const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
    try {
      mockReduceMotion = false;
      await renderExplore();
      await press(GROVE);
      // The box is there until the sheet is.
      expect(screen.queryByTestId('cafe-sheet')).toBeNull();
      await pass(400);
      expect(screen.queryByTestId('cafe-sheet')).toBeNull();
      await pass(600);
      expect(screen.getByTestId('cafe-sheet')).toBeOnTheScreen();
      expect(screen.queryByTestId('map-card')).toBeNull();
      await fireEvent.press(sheet().getByTestId('cafe-sheet-handle'));
      // A tap on its way there does nothing.
      await pass(300);
      await fireEvent.press(sheet().getByTestId('cafe-sheet-handle'));
      await pass(1200);
      onThePage();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('8.2 to 8.4 the café sheet, by state', () => {
  it('8.2 says when it closes, in caution, with the Closing soon chip', async () => {
    await renderExplore('8.2 Café sheet, closing soon');
    expect(sheet().getByLabelText('Closing soon')).toBeOnTheScreen();
    expect(sheet().queryByLabelText('Open')).toBeNull();
    expect(sheet().getByText('Closes at 6 pm, in 25 min')).toHaveStyle({
      fontFamily: 'AtkinsonHyperlegibleNext_600SemiBold',
    });
    expect(sheet().getByRole('button', { name: ROUTE })).toBeOnTheScreen();
  });

  it('8.3 says when it opens again, with the Closed chip', async () => {
    await renderExplore('8.3 Café sheet, closed');
    expect(sheet().getByLabelText('Closed')).toBeOnTheScreen();
    expect(sheet().getByText('Closed now · opens 7:30 am tomorrow')).toBeOnTheScreen();
    expect(sheet().getByRole('button', { name: ROUTE })).toBeOnTheScreen();
  });

  it('8.4 shows New, not a rank, under 5 reviews', async () => {
    await renderExplore('8.4 Café sheet, a new café');
    expect(sheet().getByLabelText('Open')).toBeOnTheScreen();
    const rating = within(sheet().getByTestId('cafe-rating-line'));
    expect(rating.getByText('New')).toBeOnTheScreen();
    expect(rating.getByText('not ranked yet')).toBeOnTheScreen();
    expect(sheet().queryByText(/#2 in Gulberg/)).toBeNull();
  });
});

describe('8.5 you are here', () => {
  it.each(['8.5 Café sheet, you are here', '8.5 You are here, after closing'])(
    'makes Show my card the main button within 150 m: %s',
    async (board) => {
      await renderExplore(board);
      expect(sheet().queryByRole('button', { name: /^Route/ })).toBeNull();
      expect(sheet().getByTestId('cafe-second-action')).toHaveTextContent('Check in');
      await press('Show my card');
      expect(mockRouter.navigate).toHaveBeenLastCalledWith({
        pathname: '/check-in',
        params: { cafe: 'grove-coffee' },
      });
    },
  );

  it('keeps one burgundy button on the screen', async () => {
    await renderExplore('8.5 Café sheet, you are here');
    // The full page waits behind it with a button of its own, for nobody to see, touch or read.
    await screen.findByTestId('cafe-page', { includeHiddenElements: true });
    expect(screen.queryByTestId('cafe-page')).toBeNull();
    expect(colourUses(colors.action, 'cafe-page')).toBe(2);
  });
});

describe('large text', () => {
  it('keeps the main action in view and lets the sheet details scroll', async () => {
    mockWindow = { ...mockWindow, fontScale: 2 };
    await renderExplore('8.1 Café sheet, open');
    expect(sheet().getByRole('button', { name: ROUTE })).toBeOnTheScreen();
    expect(screen.getByTestId('cafe-sheet')).toHaveStyle({ maxHeight: 420 });
    // The name, the rating, the card and one button; the rest is on the page (8.27).
    expect(sheet().getByText('2 more, 4 of 6')).toBeOnTheScreen();
    expect(sheet().queryByTestId('cafe-second-action')).toBeNull();
    expect(sheet().queryByTestId('cafe-hours')).toBeNull();
    expect(sheet().queryByText('128 reviews')).toBeNull();
    await fireEvent.press(sheet().getByTestId('cafe-sheet-name'));
    onThePage();
  });

  it('lets the card take up to 72% of the map, shortening the map, never the text (5.11)', async () => {
    mockWindow = { ...mockWindow, fontScale: 2 };
    await renderExplore();
    // A 560 map: 72% is 403, and the front café still clears it.
    expect(screen.getByTestId('map-card')).toHaveStyle({ maxHeight: 403 });
  });
});

describe('a small phone, 360 by 640', () => {
  const laid = (testID: string, width: number, height: number) =>
    fireEvent(screen.getByTestId(testID, { includeHiddenElements: true }), 'layout', {
      nativeEvent: { layout: { x: 0, y: 14, width, height } },
    });
  const words = (height: number) =>
    fireEvent(screen.getByTestId('cafe-sheet-details'), 'contentSizeChange', 288, height);
  /** What stands over the map has made room for the sheet. */
  const topAway = () => screen.queryByTestId('explore-top') === null;
  const mostOf = () => StyleSheet.flatten(styleOf('cafe-sheet')).maxHeight as number;

  it('has the whole sheet of a café in view, and gives it the room of what stands over the map', async () => {
    mockWindow = { ...mockWindow, width: 360, height: 640 };
    await renderExplore('8.1 Café sheet, open', 360, 365);
    expect(mostOf()).toBe(274);
    expect(topAway()).toBe(false);
    const map = styleOf('map');
    await words(184);
    await laid('cafe-sheet-foot', 320, 56);
    expect(topAway()).toBe(true);
    expect(mostOf()).toBeGreaterThan(184 + 56 + 66);
    // The map goes up under it and is as tall as it was: nothing of it is drawn again.
    expect(styleOf('map')).toEqual(map);
    // Away again, the map has its top back.
    await fireEvent.press(screen.getByRole('button', { name: 'Back to the map' }));
    expect(topAway()).toBe(false);
  });

  it('leaves the top of a usual phone where it is: there the details scroll under a thin line', async () => {
    mockWindow = { ...mockWindow, fontScale: 2 };
    await renderExplore('8.1 Café sheet, open');
    expect(screen.getByTestId('cafe-sheet-details')).not.toHaveStyle({ borderBottomWidth: 1 });
    await words(400);
    await laid('cafe-sheet-details', 288, 250);
    await laid('cafe-sheet-foot', 320, 66);
    expect(topAway()).toBe(false);
    expect(screen.getByTestId('cafe-sheet-details')).toHaveStyle({ borderBottomWidth: 1 });
  });

  it("shows a bar at the side of an event's box while there is more of it", async () => {
    mockWindow = { ...mockWindow, width: 360, height: 640, fontScale: 2 };
    await renderExplore('5.6 Events on, one tonight', 360, 333);
    const box = () => card().getByTestId('map-card-scroll');
    await laid('map-card-scroll', 288, 180);
    // Its last button in view, and only the room under it not.
    await fireEvent(box(), 'contentSizeChange', 288, 192);
    expect(card().queryByTestId('map-card-more')).toBeNull();
    await fireEvent(box(), 'contentSizeChange', 288, 240);
    expect(card().getByTestId('map-card-more')).toHaveStyle({ height: 135, top: 14 });
    await fireEvent.scroll(box(), { nativeEvent: { contentOffset: { y: 60 } } });
    expect(card().getByTestId('map-card-more')).toHaveStyle({ height: 135, top: 59 });
  });

  it('leaves out whole lines of the box with the largest text, and still says them', async () => {
    mockWindow = { ...mockWindow, width: 360, height: 640, fontScale: 2 };
    await renderExplore('5.1 Explore, the map', 360, 333);
    const name = screen.getByTestId('map-card-cafe').props.accessibilityLabel as string;
    const line = (text: string, height: number) =>
      fireEvent(card().getByText(text), 'layout', {
        nativeEvent: { layout: { width: 288, height } },
      });
    await fireEvent(card().getByTestId('map-card-name'), 'layout', {
      nativeEvent: { layout: { width: 288, height: 72 } },
    });
    await line('4 min walk', 34);
    await line('Open until 6\u00a0pm', 34);
    await line('2 more for your reward', 32);
    await laid('map-card-note', 288, 50);
    expect(card().queryByText('4 min walk')).toBeNull();
    expect(card().getByText('Open until 6\u00a0pm')).toBeOnTheScreen();
    expect(card().getByText('2 more for your reward')).toBeOnTheScreen();
    expect(card().queryByTestId('map-card-cups')).toBeNull();
    expect(screen.getByTestId('map-card-cafe').props.accessibilityLabel).toBe(name);
    expect(name).toContain('4 min walk');
  });
});

describe('a production build', () => {
  it('has no cafés, card or preview state on the map', async () => {
    mockGetAppEnv.mockReturnValue('prod');
    mockParams = { preview: 'events' };
    await render(<ExploreScreen />);
    await act(async () => {});
    expect(screen.getByText('Explore cafés')).toBeOnTheScreen();
    expect(screen.queryByTestId('map')).toBeNull();
    expect(screen.queryByTestId('map-card')).toBeNull();
    expect(screen.queryByText(/nearby|events this week/)).toBeNull();
  });
});

describe('preview page', () => {
  it.each([
    ['5.1 Explore, the map', 'default'],
    ['5.2 Explore, Lantern in focus', 'focus'],
    ['5.5 Explore, nothing open nearby', 'openNow'],
    ['5.9 Explore, location off', 'default'],
    ['5.10 Explore, 360 wide', 'narrow'],
    ['5.4 Explore, My cards on', 'myCards'],
    ['5.6 Events on, one tonight', 'events'],
    ['5.7 Events on, three at Grove tonight', 'events'],
    ['5.8 Events on, none this week', 'events'],
    ['8.1 Café sheet, open', 'selected'],
    ['8.2 Café sheet, closing soon', 'selected'],
    ['8.3 Café sheet, closed', 'selected'],
    ['8.4 Café sheet, a new café', 'selected'],
    ['8.5 Café sheet, you are here', 'selected'],
    ['8.5 You are here, after closing', 'selected'],
  ])('opens %s', async (label, preview) => {
    await render(<PreviewScreen />);
    await act(async () => {});
    await press(label);
    await waitFor(() =>
      expect(mockRouter.dismissTo).toHaveBeenLastCalledWith({
        pathname: '/explore',
        params: { preview, at: expect.any(String) },
      }),
    );
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('opens 4e Full café page over the map, with Grove picked under it', async () => {
    await render(<PreviewScreen />);
    await act(async () => {});
    await press('8.6 Full café page');
    await waitFor(() =>
      expect(mockRouter.dismissTo).toHaveBeenLastCalledWith({
        pathname: '/explore',
        params: { preview: 'page', at: expect.any(String) },
      }),
    );
    await screen.unmount();
    await renderExplore('8.6 Full café page');
    onThePage();
    await press('Back');
    expect(sheet().getByRole('header', { name: 'Grove Coffee' })).toBeOnTheScreen();
  });

  it('opens My cards with the filter on', async () => {
    await renderExplore('5.4 Explore, My cards on');
    expect(screen.getByRole('button', { name: 'My cards' })).toBeSelected();
  });
});

describe('5.11 the map with the largest text', () => {
  it('scrolls the filters sideways, each still in one piece', async () => {
    await render(
      <TextScalePreviewContext.Provider value={2}>
        <ExploreTop
          sub="Gulberg III · 11 cafés nearby"
          gutter={16}
          filters={{ openNow: false, myCards: false, events: false }}
          located
          events
          onFilters={() => {}}
          onLocate={() => {}}
          onNotifications={() => {}}
        />
      </TextScalePreviewContext.Provider>,
    );
    for (const label of ['Open now', 'My cards', 'Events']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.getByTestId('explore-filters')).toHaveProp('horizontal', true);
  });

  it('lets the card take more of the map, shortening the map, never the text', () => {
    expect(cardMaxHeight(1000)).toBe(550);
    expect(cardMaxHeight(1000, true)).toBe(720);
    // On a short map it stops where the front café and its label still clear it.
    expect(cardMaxHeight(600, true)).toBe(432);
    expect(cardMaxHeight(450, true)).toBe(450 - 112 - 30);
    // The front café then sits just above the card, its label still on the map.
    expect(frontRow(450, 308, false, true)).toBe(112);
    expect(frontRow(450, 200, false, true)).toBe(450 - 230);
    expect(frontRow(800, 300, false, true)).toBe(800 - 330);
    expect(frontRow(800, 300, false)).toBe(800 - 346);
  });

  it('keeps the card clear of "Location is off" (5.9)', () => {
    // Room for all three: the front café still stands between them.
    expect(cardMaxHeight(700, true, 166)).toBe(cardMaxHeight(700 - 166, true));
    // On a short map the card keeps the café's name in view, and never reaches the banner.
    expect(cardMaxHeight(400, true, 166)).toBe(160);
    expect(cardMaxHeight(330, true, 166)).toBe(330 - 166 - 24);
    // At the usual size the banner is far from it.
    expect(cardMaxHeight(560, false, 74)).toBe(cardMaxHeight(560));
  });

  it('says only that location is off, beside Turn on, and keeps the card under the banner', async () => {
    mockWindow = { ...mockWindow, width: 360, fontScale: 2 };
    await renderExplore('5.9 Explore, location off', 360);
    const banner = screen.getByTestId('location-off');
    expect(banner).toHaveStyle({ flexDirection: 'row' });
    expect(
      within(banner).getByLabelText('Location is off. Best ranked first, no walk times.'),
    ).toHaveTextContent('Location is off.');
    await fireEvent(banner, 'layout', { nativeEvent: { layout: { width: 328, height: 158 } } });
    const { maxHeight } = StyleSheet.flatten(styleOf('map-card')) as { maxHeight: number };
    expect(8 + 158 + maxHeight + 16).toBeLessThan(560);
    expect(maxHeight).toBe(cardMaxHeight(560, true, 166));
  });
});
