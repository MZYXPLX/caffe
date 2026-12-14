// S1 step 3: the Explore screen in each state (canvas 3a to 3e), its filters and buttons, and the
// preview page entries that open them.
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import ExploreScreen from '../src/app/(tabs)/explore';
import PreviewScreen from '../src/app/preview';
import { getAppEnv } from '../src/lib/appEnv';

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
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  Redirect: () => null,
}));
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

describe('3b a café selected', () => {
  it('selects a tapped hut and leaves only the map', async () => {
    await renderExplore();
    await press(/^Grove Coffee, your card/);
    expect(screen.getByRole('button', { name: /^Grove Coffee.*selected$/ })).toBeSelected();
    expect(screen.getByText('Grove Coffee', hidden)).toBeOnTheScreen();
    expect(screen.queryByTestId('map-card')).toBeNull();
  });

  it('clears the selection from the locate button', async () => {
    await renderExplore('selected');
    expect(screen.queryByTestId('map-card')).toBeNull();
    await press('Centre on my location');
    expect(screen.getByTestId('map-card')).toBeOnTheScreen();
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
    ['3b Explore, Grove selected', 'selected'],
    ['3c Explore, zoomed out', 'clusters'],
    ['3d Explore, nothing open nearby', 'nothingOpen'],
    ['3e Explore, location off', 'locationOff'],
  ])('opens %s', async (label, preview) => {
    await render(<PreviewScreen />);
    await press(label);
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith({
      pathname: '/explore',
      params: { preview },
    });
  });

  it('says the Events chip does nothing yet', async () => {
    await render(<PreviewScreen />);
    expect(screen.getByText(/The Events chip does nothing yet/)).toBeOnTheScreen();
  });
});
