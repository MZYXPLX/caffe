// S1 step 2: the five tabs, in the real router. Home is where the app opens. Step 4: a café's
// full page opens inside the Explore tab, over the map.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { renderRouter } from 'expo-router/testing-library';
import { Linking, Text } from 'react-native';

import TabsLayout from '../src/app/(tabs)/_layout';
import Communities from '../src/app/(tabs)/communities';
import Explore from '../src/app/(tabs)/explore';
import ExploreLayout from '../src/app/(tabs)/explore/_layout';
import CafePage from '../src/app/(tabs)/explore/cafe/[id]';
import Leaderboard from '../src/app/(tabs)/leaderboard';
import Wallet from '../src/app/(tabs)/wallet';
import { POSITION } from '../src/data/invented/explore';
import { colors } from '../src/theme';

// A dev build, so Explore has its invented cafés.
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
// Cuts in place of springs, so each step lands at once.
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));

const app = {
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': () => <Text>Home screen</Text>,
  '(tabs)/explore/_layout': ExploreLayout,
  '(tabs)/explore/index': Explore,
  '(tabs)/explore/cafe/[id]': CafePage,
  '(tabs)/communities': Communities,
  '(tabs)/wallet': Wallet,
  '(tabs)/leaderboard': Leaderboard,
};

const tab = (name: string) => screen.getByRole('tab', { name });
const titles = ['Explore', 'Communities', 'Wallet', 'Leaderboard'];

describe('tab bar', () => {
  it('opens on Home, with the five tabs in order', async () => {
    const view = await renderRouter(app, { initialUrl: '/' });
    expect(view.getPathname()).toBe('/');
    expect(screen.getByText('Home screen')).toBeOnTheScreen();
    expect(screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel)).toEqual([
      'Home',
      ...titles,
    ]);
    expect(tab('Home')).toBeSelected();
  });

  it('marks the active tab in text white at 600, the others muted, with no burgundy', async () => {
    await renderRouter(app, { initialUrl: '/' });
    const label = (name: string) => screen.getByText(name, { includeHiddenElements: true });
    expect(label('Home')).toHaveStyle({
      color: colors.text,
      fontFamily: 'AtkinsonHyperlegibleNext_600SemiBold',
      fontSize: 12,
    });
    expect(label('Wallet')).toHaveStyle({
      color: colors.textMuted,
      fontFamily: 'AtkinsonHyperlegibleNext_400Regular',
    });
    expect(JSON.stringify(screen.toJSON())).not.toContain(colors.action);
  });

  it('goes to each tab’s screen and back', async () => {
    const view = await renderRouter(app, { initialUrl: '/' });
    for (const title of titles) {
      await fireEvent.press(tab(title));
      expect(view.getPathname()).toBe(`/${title.toLowerCase()}`);
      // Explore is built; the others are placeholders with their name as the headline.
      if (title === 'Explore') expect(screen.getByText('Explore cafés')).toBeOnTheScreen();
      else expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
      expect(tab(title)).toBeSelected();
      expect(tab('Home')).not.toBeSelected();
    }
    await fireEvent.press(tab('Home'));
    expect(view.getPathname()).toBe('/');
    expect(tab('Home')).toBeSelected();
  });
});

describe('a café in the Explore tab', () => {
  // The phone says where it is, so Grove, the nearest café, stands at the front.
  beforeEach(() => {
    jest
      .mocked(Location.requestForegroundPermissionsAsync)
      .mockResolvedValue({ status: 'granted', granted: true, canAskAgain: true } as never);
    jest
      .mocked(Location.getLastKnownPositionAsync)
      .mockResolvedValue({ coords: { latitude: POSITION.lat, longitude: POSITION.lon } } as never);
  });
  afterEach(() => {
    jest.mocked(Location.requestForegroundPermissionsAsync).mockReset();
    jest.mocked(Location.getLastKnownPositionAsync).mockReset();
  });

  it('opens its sheet, then its full page with the tab bar, and back to the sheet', async () => {
    const view = await renderRouter(app, { initialUrl: '/explore' });
    await act(async () => {});
    await fireEvent(screen.getByTestId('map-area'), 'layout', {
      nativeEvent: { layout: { width: 360, height: 560 } },
    });
    await act(async () => {});
    await fireEvent.press(screen.getByTestId('hut-grove-coffee'));
    await fireEvent.press(screen.getByTestId('cafe-sheet-handle'));
    await act(async () => {});
    expect(view.getPathname()).toBe('/explore/cafe/grove-coffee');
    expect(within(screen.getByTestId('cafe-page')).getByText('Rating and rank')).toBeOnTheScreen();
    expect(tab('Explore')).toBeSelected();

    await fireEvent.press(
      within(screen.getByTestId('cafe-page')).getByRole('button', { name: 'Back' }),
    );
    await act(async () => {});
    expect(view.getPathname()).toBe('/explore');
    expect(within(screen.getByTestId('cafe-sheet')).getByText('Grove Coffee')).toBeOnTheScreen();
  });

  it('opens Google Maps from the page, and stays on it', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const view = await renderRouter(app, { initialUrl: '/explore' });
    await act(async () => {});
    await fireEvent(screen.getByTestId('map-area'), 'layout', {
      nativeEvent: { layout: { width: 360, height: 560 } },
    });
    await act(async () => {});
    await fireEvent.press(screen.getByTestId('hut-grove-coffee'));
    await fireEvent.press(screen.getByTestId('cafe-sheet-handle'));
    await act(async () => {});
    await fireEvent.press(
      within(screen.getByTestId('cafe-page')).getByRole('button', {
        name: 'Route to Grove Coffee, 4 min walk. Opens Google Maps',
      }),
    );
    await act(async () => {});
    expect(openURL).toHaveBeenCalledWith(expect.stringContaining('travelmode=walking'));
    expect(view.getPathname()).toBe('/explore/cafe/grove-coffee');
    expect(screen.queryByTestId('route-card')).toBeNull();
  });
});
