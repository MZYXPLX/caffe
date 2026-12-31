// The Explore map as the launch has it (5.1 to 5.17), where it differs by who looks and by the city: a
// thousand cafés and more, a person who is not verified or signed out, a café without a punch card,
// location off, and the largest text on the narrowest phone.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';

import ExploreScreen from '../src/app/(tabs)/explore';
import { dataSource } from '../src/data';
import type { Explore } from '../src/data';
import { playSignedOut } from '../src/data/sim/actions';
import { cafeList } from '../src/lib/cafeList';
import { colors } from '../src/theme';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
const mockRouter = { navigate: jest.fn(), push: jest.fn(), back: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useRouter: () => mockRouter,
    usePathname: () => '/explore',
    useLocalSearchParams: () => mockParams,
    useNavigation: () => ({ getParent: () => undefined, isFocused: () => true }),
    useIsFocused: () => true,
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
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

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockWindow = { width: 390, height: 780, scale: 3, fontScale: 1 };
});
afterEach(() => jest.restoreAllMocks());

async function openAs(board: string) {
  mockParams = (await openBoard(board)).params ?? {};
}
async function draw() {
  const view = await render(<ExploreScreen />);
  await act(async () => {});
  await fireEvent(screen.getByTestId('map-area'), 'layout', {
    nativeEvent: { layout: { width: mockWindow.width, height: 560 } },
  });
  await act(async () => {});
  return view;
}
async function drag(dy: number) {
  const pan = createGestureController('scroll-map-pan');
  await act(async () => {
    pan.begin({ translationY: 0, velocityY: 0 });
    pan.activate({ translationY: 0, velocityY: 0 });
    pan.update({ translationY: dy, velocityY: 0 });
    pan.end({ translationY: dy, velocityY: 0 });
  });
  await act(async () => {});
}
const press = async (name: string | RegExp) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => {});
};
const box = () => within(screen.getByTestId('map-card'));
const chip = (name: string) => screen.queryByRole('button', { name });
const inFront = () =>
  screen
    .getAllByRole('button', { selected: true })
    .map((element) => String(element.props.testID))
    .find((id) => id.startsWith('hut-'));
const rows = () => screen.getAllByTestId(/^row-/, { includeHiddenElements: true }).length;

describe('a city of 1,200 cafés', () => {
  /** The invented cafés over and over, each a little further away: nine in ten without a card. */
  async function city(count: number): Promise<Explore> {
    const explore = (await dataSource().explore())!;
    return {
      ...explore,
      events: [],
      cafes: Array.from({ length: count }, (_, k) => ({
        ...explore.cafes[k % explore.cafes.length]!,
        id: `c${k}`,
        name: `Café ${k}`,
        shortName: `Café ${k}`,
        lat: explore.position!.lat + (k + 1) * 0.0003,
        lon: explore.position!.lon,
        walkMinutes: 1 + Math.floor(k / 2),
        opens: 0,
        closes: 24 * 60,
        slots: k % 10 === 0 ? 6 : null,
        punches: k % 100 === 0 ? 2 : null,
        rewardReady: false,
        challenge: false,
      })),
    };
  }

  beforeEach(async () => {
    await openAs('5.1 Explore, the map');
    const large = await city(1200);
    // In no order, as the server gives them.
    large.cafes.sort((a, b) => a.name.localeCompare(b.name));
    jest.spyOn(dataSource(), 'explore').mockResolvedValue(large);
  });

  it('counts them all, nearest first, the same number on the line and in the box', async () => {
    await draw();
    expect(screen.getByText('Gulberg III · 1,200 cafés')).toBeOnTheScreen();
    expect(inFront()).toBe('hut-c0');
    expect(box().getByText(/· 1 of 1,200$/)).toBeOnTheScreen();
    await drag(96);
    expect(inFront()).toBe('hut-c1');
    expect(box().getByText(/· 2 of 1,200$/)).toBeOnTheScreen();
    // A café without a card says nothing of one.
    expect(box().queryByText(/punch|card|reward/)).toBeNull();
  });

  it('holds only the cafés around the front', async () => {
    await draw();
    expect(rows()).toBeLessThanOrEqual(20);
    for (let k = 0; k < 12; k++) await drag(96);
    expect(inFront()).toBe('hut-c12');
    expect(rows()).toBeLessThanOrEqual(20);
  });

  it('closes up to your cards, and opens out again with the same café in front', async () => {
    await draw();
    await press('My cards');
    expect(screen.getByText('Gulberg III · 12 cafés with your card')).toBeOnTheScreen();
    for (let k = 0; k < 6; k++) await drag(96);
    expect(inFront()).toBe('hut-c600');
    expect(box().getByText(/· 7 of 12$/)).toBeOnTheScreen();
    await press('My cards');
    expect(inFront()).toBe('hut-c600');
    expect(box().getByText(/· 601 of 1,200$/)).toBeOnTheScreen();
    await press('Back to the nearest café');
    expect(inFront()).toBe('hut-c0');
  });
});

describe('5.14 not verified, and signed out', () => {
  it('has no Events filter and no community on the map, even with the filter left on', async () => {
    await openAs('A7 Explore, not verified: no events');
    await draw();
    expect(chip('Open now')).toBeOnTheScreen();
    expect(chip('My cards')).toBeOnTheScreen();
    expect(chip('Events')).toBeNull();
    expect(screen.queryByLabelText(/, tonight$/)).toBeNull();
    // The map is as it is without the filter.
    expect(screen.getByText('Gulberg III · 11 cafés')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Show as a list' })).toBeOnTheScreen();
  });

  it('shows somebody signed out every café, and what each card gives', async () => {
    await openAs('5.1 Explore, the map');
    await playSignedOut();
    await draw();
    expect(chip('Events')).toBeNull();
    expect(screen.getByText('Gulberg III · 11 cafés')).toBeOnTheScreen();
    const offer = box().getByText(/^\d+ punches = 1 /);
    expect(offer).toHaveStyle({ color: colors.text });
    expect(screen.queryByTestId('map-card-cups')).toBeNull();
  });
});

describe('5.15 a café without a punch card', () => {
  it('says its rating and its hours, and nothing of a card', async () => {
    await openAs('5.15 Explore, a café without a punch card');
    await draw();
    expect(inFront()).toBe('hut-fernhouse');
    expect(box().getByText('Fernhouse')).toBeOnTheScreen();
    expect(box().queryByText(/punch|card|reward/)).toBeNull();
    // Its line is in white, as every café's rating is, and there is only one such line.
    const { cafes, position } = (await dataSource().explore())!;
    const fernhouse = cafes.find((cafe) => cafe.id === 'fernhouse')!;
    const place = cafeList({ cafes, position }).cafes.indexOf(fernhouse) + 1;
    expect(box().getByText(new RegExp(`· ${place} of ${cafes.length}$`))).toBeOnTheScreen();
    expect(box().getByText(/^(New|\d\.\d · #\d+ in .+)$/)).toHaveStyle({ color: colors.white });
  });

  it('says when nobody has confirmed the hours', async () => {
    await openAs('5.15 Explore, a café without a punch card');
    const explore = (await dataSource().explore())!;
    jest.spyOn(dataSource(), 'explore').mockResolvedValue({
      ...explore,
      cafes: explore.cafes.map((cafe) =>
        cafe.id === 'fernhouse' ? { ...cafe, hoursConfirmed: false } : cafe,
      ),
    });
    await draw();
    expect(box().getByText(/^(Open until|Opens|Closed).+ · Not confirmed$/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Fernhouse, .+, not confirmed$/ })).toBeTruthy();
  });
});

describe('5.9 location off', () => {
  it('puts search and the list under the banner, and leaves out the names it covers', async () => {
    await openAs('5.9 Explore, location off');
    await draw();
    const list = () => screen.getByRole('button', { name: 'Show as a list' });
    const top = () => StyleSheet.flatten(list().parent!.props.style).top;
    await fireEvent(screen.getByTestId('location-off'), 'layout', {
      nativeEvent: { layout: { width: 350, height: 66 } },
    });
    // The banner ends 74 px down the map, and the buttons begin 80 px down.
    expect(top()).toBe(80);
    await press('Search cafés');
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/explore/list?type=1');
  });
});

describe('the largest text at 360 px (5.11, 5.17)', () => {
  beforeEach(() => {
    mockWindow = { width: 360, height: 780, scale: 3, fontScale: 2 };
  });

  it('keeps the walk, the hours and the rating, and speaks the place it leaves out', async () => {
    await openAs('A7 Explore, not verified: no events');
    await draw();
    expect(box().getByText('1 min walk')).toBeOnTheScreen();
    expect(box().getByText('Open until 6 pm')).toBeOnTheScreen();
    expect(box().queryByText(/ of 11/)).toBeNull();
    expect(screen.getByTestId('map-card-cafe')).toHaveAccessibleName(/, 1 min walk · .+ · 1 of 11/);
    // Fernhouse has no card: its hours are not confirmed, and nothing is said of a card.
    await drag(96);
    expect(box().getByText('Open until 12 am · Not confirmed')).toBeOnTheScreen();
    expect(screen.getByTestId('map-card-cafe')).not.toHaveAccessibleName(/punch/);
    // Juniper has a card this person has not started: what it gives is spoken too, and on its page.
    await drag(96);
    expect(box().getByText(/^\d\.\d · #\d+ in Gulberg$/)).toBeOnTheScreen();
    expect(box().queryByText(/punches = /)).toBeNull();
    expect(screen.getByTestId('map-card-cafe')).toHaveAccessibleName(/, \d+ punches = 1 /);
    // The filters scroll sideways rather than taking a second row from the map.
    expect(screen.getByTestId('explore-filters')).toHaveProp('horizontal', true);
  });
});

it('opens the full page, and steps to the next café, for a screen reader on the box', async () => {
  await openAs('5.1 Explore, the map');
  await draw();
  const act_ = (actionName: string) =>
    fireEvent(screen.getByTestId('map-card-cafe'), 'accessibilityAction', {
      nativeEvent: { actionName },
    });
  expect(inFront()).toBe('hut-grove-coffee');
  await act_('next');
  await act(async () => {});
  expect(inFront()).toBe('hut-fernhouse');
  await act_('previous');
  await act(async () => {});
  expect(inFront()).toBe('hut-grove-coffee');
  await act_('openPage');
  await act(async () => {});
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: '/explore/cafe/[id]',
    params: { id: 'grove-coffee' },
  });
});
