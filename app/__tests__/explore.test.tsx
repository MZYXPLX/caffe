// S1 steps 3 and 4: the Explore screen in each state (canvas 3a to 3e), its filters and buttons,
// the café sheet over it (4a to 4d and 4f), and the preview page entries that open them.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import ExploreScreen from '../src/app/(tabs)/explore';
import PreviewScreen from '../src/app/preview';
import { getAppEnv } from '../src/lib/appEnv';
import { colors } from '../src/theme';
import { colourUses } from '../testing/screenJson';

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
    useLocalSearchParams: () => mockParams,
    // The screen is always in front here.
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    Redirect: () => null,
  };
});
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
let mockWindow = { width: 360, height: 780, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

const mockGetAppEnv = jest.mocked(getAppEnv);
const hidden = { includeHiddenElements: true };

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockWindow = { width: 360, height: 780, scale: 3, fontScale: 1 };
  mockGetAppEnv.mockReturnValue('dev');
});

async function renderExplore(preview?: string) {
  mockParams = preview ? { preview } : {};
  await render(<ExploreScreen />);
  await act(async () => {});
  await fireEvent(screen.getByTestId('map-area'), 'layout', {
    nativeEvent: { layout: { width: 360, height: 560 } },
  });
}

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const hut = (id: string) => screen.queryByTestId(`hut-${id}`);

describe('3a Explore', () => {
  it('shows where you are, how many are near and what the pink means', async () => {
    await renderExplore();
    expect(screen.getByRole('header', { name: 'Find your kind of coffee.' })).toBeOnTheScreen();
    expect(screen.getByText('Gulberg III · 5 cafés nearby')).toBeOnTheScreen();
    expect(screen.getByText('5 cafés within a 15 min walk')).toBeOnTheScreen();
    expect(screen.getByText('You are here', hidden)).toBeOnTheScreen();
    expect(screen.getByText('Grove Coffee · 4 min', hidden)).toBeOnTheScreen();
  });

  it('gives every hut on screen a spoken name', async () => {
    await renderExplore();
    expect(
      screen.getByRole('button', {
        name: 'Grove Coffee, your card, counts toward a challenge, 4 min walk, open until 6 pm',
      }),
    ).toBeOnTheScreen();
  });

  it('starts with Open now on, and shows the closed café when it is off', async () => {
    await renderExplore();
    expect(screen.getByRole('button', { name: 'Open now' })).toBeSelected();
    expect(hut('saltbox')).toBeNull();
    await press('Open now');
    expect(hut('saltbox')).not.toBeNull();
  });

  it('keeps only your cards with My cards', async () => {
    await renderExplore();
    await press('My cards');
    expect(hut('grove-coffee')).not.toBeNull();
    expect(hut('juniper')).toBeNull();
    expect(screen.getByText('Gulberg III · 3 cafés nearby')).toBeOnTheScreen();
  });

  it('shows the Events chip, which does nothing until S3', async () => {
    await renderExplore();
    await press('Events');
    expect(screen.getByRole('button', { name: 'Events' })).not.toBeSelected();
    expect(screen.getByText('Gulberg III · 5 cafés nearby')).toBeOnTheScreen();
  });

  it('opens the list and notifications from the top', async () => {
    await renderExplore();
    await press('Show as a ranked list');
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/cafe-list');
    await press('Notifications');
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/notifications');
  });
});

describe('3b the route to a café', () => {
  it('shows the walk with a small card, and the filters again', async () => {
    await renderExplore('route');
    expect(screen.getByRole('button', { name: /^Grove Coffee.*selected$/ })).toBeSelected();
    const card = within(screen.getByTestId('route-card'));
    expect(card.getByText('4 min walk · Open until 6 pm · 6-punch card')).toBeOnTheScreen();
    expect(card.getByText('Swipe up to get to know this café')).toHaveStyle({ color: colors.pink });
    expect(screen.getByRole('button', { name: 'Open now' })).toBeOnTheScreen();
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
    expect(screen.queryByTestId('map-card')).toBeNull();
  });

  it('brings the sheet back from the card', async () => {
    await renderExplore('route');
    await press('Open Grove Coffee');
    expect(screen.getByTestId('cafe-sheet')).toBeOnTheScreen();
    expect(screen.queryByTestId('route-card')).toBeNull();
  });

  it('clears the selection from the locate button', async () => {
    await renderExplore('route');
    await press('Centre on my location');
    expect(screen.queryByTestId('route-card')).toBeNull();
    expect(screen.getByTestId('map-card')).toBeOnTheScreen();
  });
});

const sheet = () => within(screen.getByTestId('cafe-sheet'));
const styleOf = (id: string) => screen.getByTestId(id).props.style;

describe('4a the café sheet', () => {
  it('opens on a tapped hut, over the map, with only the bar above', async () => {
    await renderExplore();
    await press(/^Grove Coffee, your card/);
    expect(screen.getByRole('button', { name: /^Grove Coffee.*selected$/ })).toBeSelected();
    expect(sheet().getByRole('header', { name: 'Grove Coffee' })).toBeOnTheScreen();
    expect(screen.queryByTestId('map-card')).toBeNull();
    // Canvas 4a: the headline and filters make way, the bar and the map stay.
    expect(screen.getByText('Explore cafés')).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: 'Find your kind of coffee.' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open now' })).toBeNull();
    expect(screen.getByTestId('map')).toBeOnTheScreen();
  });

  it('shows the rating, hours, your card and the route', async () => {
    await renderExplore('selected');
    expect(sheet().getByLabelText('Open')).toBeOnTheScreen();
    expect(sheet().queryByLabelText('New')).toBeNull();
    expect(sheet().getByText('4.6 (128) · #2 in Gulberg · 4 min walk')).toBeOnTheScreen();
    expect(sheet().getByText('Open until 6 pm')).toHaveStyle({ color: colors.text });
    expect(sheet().getByText('Your card')).toBeOnTheScreen();
    expect(sheet().getByLabelText('4 of 6 punches, 2 more for your reward')).toBeOnTheScreen();
    expect(sheet().getByRole('button', { name: 'Route · 4 min walk' })).toBeOnTheScreen();
    expect(sheet().queryByText(/^You are at/)).toBeNull();
    expect(sheet().queryByRole('button', { name: /^Check in/ })).toBeNull();
  });

  it('is about 40% of the screen, 24 round, borderless, 8 above the tab bar', async () => {
    await renderExplore('selected');
    expect(screen.getByTestId('cafe-sheet')).toHaveStyle({
      minHeight: 312,
      borderRadius: 24,
      backgroundColor: colors.surface,
      bottom: 8,
      left: 16,
      right: 16,
    });
    expect(JSON.stringify(styleOf('cafe-sheet'))).not.toContain('borderWidth');
  });

  it('opens the full page from the handle and the name', async () => {
    await renderExplore('selected');
    const page = { pathname: '/explore/cafe/[id]', params: { id: 'grove-coffee' } };
    await fireEvent.press(sheet().getByTestId('cafe-sheet-handle'));
    expect(mockRouter.push).toHaveBeenLastCalledWith(page);
    mockRouter.push.mockClear();
    await fireEvent.press(
      sheet().getAllByRole('button', { name: 'Open the full page for Grove Coffee' })[1]!,
    );
    expect(mockRouter.push).toHaveBeenLastCalledWith(page);
  });

  it('hands the page the moment it is showing', async () => {
    await renderExplore('closingSoon');
    await fireEvent.press(sheet().getByTestId('cafe-sheet-handle'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/explore/cafe/[id]',
      params: { id: 'grove-coffee', preview: 'closingSoon' },
    });
  });

  it('puts the sheet away to show the route on the map (3b)', async () => {
    await renderExplore('selected');
    await press('Route · 4 min walk');
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
    expect(screen.getByTestId('route-card')).toBeOnTheScreen();
  });

  it('goes away with the back button, back to the map', async () => {
    const listen = jest.spyOn(BackHandler, 'addEventListener');
    await renderExplore('selected');
    const onBack = listen.mock.calls.at(-1)![1];
    let handled: boolean | null | undefined;
    await act(async () => {
      handled = onBack(undefined as never);
    });
    expect(handled).toBe(true);
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
    expect(screen.getByTestId('map-card')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Open now' })).toBeOnTheScreen();
  });

  it('says there is no card yet at a café where you hold none', async () => {
    await renderExplore();
    await press(/^Juniper, café/);
    expect(sheet().getByText('No card here yet · 8-punch card')).toBeOnTheScreen();
    expect(sheet().queryByText('Your card')).toBeNull();
  });

  it('asks for location before a route when location is off', async () => {
    await renderExplore('locationOff');
    await press(/^Grove Coffee, your card/);
    expect(sheet().getByText('4.6 (128) · #2 in Gulberg')).toBeOnTheScreen();
    await press('Turn on location');
    await act(async () => {});
    expect(sheet().getByRole('button', { name: 'Route · 4 min walk' })).toBeOnTheScreen();
  });
});

describe('4b to 4d the café sheet, by state', () => {
  it('4b says when it closes, in caution, with the Closing soon chip', async () => {
    await renderExplore('closingSoon');
    expect(sheet().getByLabelText('Closing soon')).toBeOnTheScreen();
    expect(sheet().queryByLabelText('Open')).toBeNull();
    expect(sheet().getByText('Closing at 6 pm, in 25 min')).toHaveStyle({ color: colors.caution });
    expect(sheet().getByRole('button', { name: 'Route · 4 min walk' })).toBeOnTheScreen();
  });

  it('4c says when it opens again, muted, with the Closed chip', async () => {
    await renderExplore('closed');
    expect(sheet().getByLabelText('Closed')).toBeOnTheScreen();
    expect(sheet().getByText('Closed now · opens 7:30 am tomorrow')).toHaveStyle({
      color: colors.textMuted,
    });
    expect(sheet().getByRole('button', { name: 'Route · 4 min walk' })).toBeOnTheScreen();
  });

  it('4d shows New, not a rank, under 5 reviews', async () => {
    await renderExplore('newCafe');
    expect(sheet().getByLabelText('Open')).toBeOnTheScreen();
    expect(sheet().getByLabelText('New')).toBeOnTheScreen();
    expect(sheet().getByText('New, not ranked yet · 4 min walk')).toBeOnTheScreen();
    expect(sheet().queryByText(/#2 in Gulberg/)).toBeNull();
  });

  it('shows New for a café on the map with under 5 reviews', async () => {
    await renderExplore();
    await press(/^Juniper, café/);
    expect(sheet().getByLabelText('New')).toBeOnTheScreen();
    expect(sheet().getByText('New, not ranked yet · 7 min walk')).toBeOnTheScreen();
  });
});

describe('4f you are here', () => {
  it('makes Check in the main action within 150 m', async () => {
    await renderExplore('here');
    expect(sheet().getByText('You are at Grove Coffee')).toBeOnTheScreen();
    expect(sheet().getByText('4.6 (128) · #2 in Gulberg')).toBeOnTheScreen();
    expect(sheet().queryByRole('button', { name: /^Route/ })).toBeNull();
    await press('Check in at Grove');
    expect(mockRouter.navigate).toHaveBeenLastCalledWith({
      pathname: '/check-in',
      params: { cafe: 'grove-coffee' },
    });
  });

  it('waits for opening time at a closed café', async () => {
    await renderExplore('hereClosed');
    expect(sheet().getByText('You are at Grove Coffee')).toBeOnTheScreen();
    expect(sheet().getByRole('button', { name: 'Check in opens at 7:30 am' })).toBeDisabled();
    expect(sheet().queryByRole('button', { name: /^Route/ })).toBeNull();
  });

  it('keeps one burgundy button on the screen', async () => {
    await renderExplore('here');
    expect(colourUses(colors.action)).toBe(2);
  });
});

describe('the café sheet with large text', () => {
  it('keeps the main action in view and lets the details scroll', async () => {
    mockWindow = { ...mockWindow, fontScale: 2 };
    await renderExplore('selected');
    expect(sheet().getByRole('button', { name: 'Route · 4 min walk' })).toBeOnTheScreen();
    expect(screen.getByTestId('cafe-sheet')).toHaveStyle({ maxHeight: 420 });
  });
});

describe('3c zoomed out', () => {
  it('counts cafés by neighbourhood', async () => {
    await renderExplore('clusters');
    expect(screen.getByText('Lahore · 13 cafés in view')).toBeOnTheScreen();
    expect(screen.getByText('13 cafés in view')).toBeOnTheScreen();
    expect(screen.getByText('Gulberg III · 6 cafés', hidden)).toBeOnTheScreen();
    expect(screen.getByText('Johar Town', hidden)).toBeOnTheScreen();
  });

  it('zooms into a tapped group', async () => {
    await renderExplore('clusters');
    await press('Gulberg III · 6 cafés, zoom in');
    expect(screen.queryByText('13 cafés in view')).toBeNull();
    expect(screen.getByText('5 cafés within a 15 min walk')).toBeOnTheScreen();
  });
});

describe('3d nothing open nearby', () => {
  it('says so, with what opens first, and offers the rest of Lahore', async () => {
    await renderExplore('nothingOpen');
    expect(screen.getByText('Gulberg III · 3:10 am')).toBeOnTheScreen();
    expect(screen.getByText('Nothing is open nearby')).toBeOnTheScreen();
    expect(screen.getByText(/Grove opens first, at 7:30 am\.$/)).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: /^Grove Coffee.*closed, opens 7:30 am$/ }),
    ).toBeOnTheScreen();
    await press('Show open cafés across Lahore');
    expect(screen.queryByText('Nothing is open nearby')).toBeNull();
    // City zoom: every café, the open DHA one among them.
    expect(screen.getByText('13 cafés in view')).toBeOnTheScreen();
  });
});

describe('3e location off', () => {
  it('has no walk times until location is turned on', async () => {
    await renderExplore('locationOff');
    expect(screen.getByText('Gulberg III · location is off')).toBeOnTheScreen();
    expect(screen.queryByText('You are here', hidden)).toBeNull();
    expect(screen.queryByText(/ min$/, hidden)).toBeNull();
    await press('Turn on location');
    await act(async () => {});
    expect(screen.getByText('Gulberg III · 5 cafés nearby')).toBeOnTheScreen();
    expect(screen.getByText('You are here', hidden)).toBeOnTheScreen();
  });
});

describe('large text', () => {
  it('drops the headline so the map keeps its room, and keeps the line under it', async () => {
    mockWindow = { ...mockWindow, fontScale: 2 };
    await renderExplore();
    expect(screen.queryByRole('header', { name: 'Find your kind of coffee.' })).toBeNull();
    expect(screen.getByText('Gulberg III · 5 cafés nearby')).toBeOnTheScreen();
  });
});

describe('a production build', () => {
  it('has no cafés, card or preview state on the map', async () => {
    mockGetAppEnv.mockReturnValue('prod');
    await renderExplore('clusters');
    expect(screen.getByText('Explore cafés')).toBeOnTheScreen();
    expect(screen.queryByTestId('map')).toBeNull();
    expect(screen.queryByTestId('map-card')).toBeNull();
    expect(screen.queryByText(/café.* nearby|cafés in view/)).toBeNull();
  });
});

describe('preview page', () => {
  it.each([
    ['3a Explore, the map', 'default'],
    ['3b Explore, the route to Grove', 'route'],
    ['3c Explore, zoomed out', 'clusters'],
    ['3d Explore, nothing open nearby', 'nothingOpen'],
    ['3e Explore, location off', 'locationOff'],
  ])('opens %s', async (label, preview) => {
    await render(<PreviewScreen />);
    await press(label);
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith({
      pathname: '/explore',
      params: { preview, at: expect.any(String) },
    });
  });

  it.each([
    ['4a Café sheet, open', 'selected'],
    ['4b Café sheet, closing soon', 'closingSoon'],
    ['4c Café sheet, closed', 'closed'],
    ['4d Café sheet, a new café', 'newCafe'],
    ['4f Café sheet, you are here', 'here'],
    ['4f You are here, after closing', 'hereClosed'],
  ])('opens %s', async (label, preview) => {
    await render(<PreviewScreen />);
    await press(label);
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith({
      pathname: '/explore',
      params: { preview, at: expect.any(String) },
    });
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('opens 4e Full café page over the map, with Grove picked under it', async () => {
    await render(<PreviewScreen />);
    await press('4e Full café page');
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith({
      pathname: '/explore',
      params: { preview: 'page', at: expect.any(String) },
    });
    await renderExplore('page');
    expect(screen.getByTestId('cafe-sheet')).toBeOnTheScreen();
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/explore/cafe/[id]',
      params: { id: 'grove-coffee' },
    });
  });

  it('says the Events chip does nothing yet', async () => {
    await render(<PreviewScreen />);
    expect(screen.getByText(/The Events chip does nothing yet/)).toBeOnTheScreen();
  });
});
