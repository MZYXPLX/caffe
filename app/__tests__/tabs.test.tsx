// S1 step 2: the tabs, in the real router. Where the app opens is in opens-on-explore.test. Step 4: a café's
// full page opens inside the Explore tab, over the map.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Linking, Text } from 'react-native';

import TabsLayout from '../src/app/(tabs)/_layout';
import Communities from '../src/app/(tabs)/communities';
import Explore from '../src/app/(tabs)/explore';
import ExploreLayout from '../src/app/(tabs)/explore/_layout';
import CafePage from '../src/app/(tabs)/explore/cafe/[id]';
import Hangouts from '../src/app/(tabs)/hangouts';
import Wallet from '../src/app/(tabs)/wallet';
import { colors } from '../src/theme';
import { openBoard } from '../testing/world';

// A dev build, so Explore has its invented cafés.
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
// Cuts in place of springs, so each step lands at once.
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));

const app = {
  '(tabs)/_layout': TabsLayout,
  '(tabs)/home': () => <Text>Home screen</Text>,
  '(tabs)/explore/_layout': ExploreLayout,
  '(tabs)/explore/index': Explore,
  '(tabs)/explore/cafe/[id]': CafePage,
  '(tabs)/communities': Communities,
  '(tabs)/hangouts': Hangouts,
  '(tabs)/wallet': Wallet,
};

const tab = (name: string) => screen.getByRole('tab', { name });
const titles = ['Explore', 'Communities', 'Hangouts'];

describe('tab bar', () => {
  it('has the four tabs in order', async () => {
    const view = await renderRouter(app, { initialUrl: '/home' });
    expect(view.getPathname()).toBe('/home');
    expect(screen.getByText('Home screen')).toBeOnTheScreen();
    expect(screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel)).toEqual([
      'Home',
      ...titles,
    ]);
    expect(tab('Home')).toBeSelected();
  });

  it('marks the active tab in text white at 600, the others muted, with no burgundy', async () => {
    await renderRouter(app, { initialUrl: '/home' });
    const label = (name: string) => screen.getByText(name, { includeHiddenElements: true });
    expect(label('Home')).toHaveStyle({
      color: colors.text,
      fontFamily: 'AtkinsonHyperlegibleNext_600SemiBold',
      fontSize: 12,
    });
    expect(label('Hangouts')).toHaveStyle({
      color: colors.textMuted,
      fontFamily: 'AtkinsonHyperlegibleNext_400Regular',
    });
    expect(JSON.stringify(screen.toJSON())).not.toContain(colors.action);
  });

  it('goes to each tab’s screen and back', async () => {
    const view = await renderRouter(app, { initialUrl: '/home' });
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
    expect(view.getPathname()).toBe('/home');
    expect(tab('Home')).toBeSelected();
  });

  it('is not on the wallet, which is a page from the ticket and no tab', async () => {
    const view = await renderRouter(app, { initialUrl: '/wallet' });
    expect(view.getPathname()).toBe('/wallet');
    expect(screen.getByRole('header', { name: 'Your punch cards' })).toBeOnTheScreen();
    expect(screen.queryByTestId('tab-bar')).toBeNull();
    expect(screen.queryAllByRole('tab')).toEqual([]);
  });
});

describe('a café in the Explore tab', () => {
  // Ayesha is 4 min from Grove, the nearest café, so it stands at the front.
  beforeEach(async () => {
    await openBoard('5.1 Explore, the map');
  });

  it('opens its sheet, then its full page with the tab bar, and back to the sheet', async () => {
    const view = await renderRouter(app, { initialUrl: '/explore' });
    await act(async () => {});
    await fireEvent(screen.getByTestId('map-area'), 'layout', {
      nativeEvent: { layout: { y: 120, width: 360, height: 560 } },
    });
    await act(async () => {});
    await fireEvent.press(screen.getByTestId('hut-grove-coffee'));
    await fireEvent.press(screen.getByTestId('cafe-sheet-handle'));
    await act(async () => {});
    // The page is the sheet's own surface, on the map's screen.
    expect(view.getPathname()).toBe('/explore');
    expect(within(screen.getByTestId('cafe-page')).getByText('Rating and rank')).toBeOnTheScreen();
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
    expect(tab('Explore')).toBeSelected();

    await fireEvent.press(
      within(screen.getByTestId('cafe-page')).getByRole('button', { name: 'Back' }),
    );
    await act(async () => {});
    expect(view.getPathname()).toBe('/explore');
    expect(within(screen.getByTestId('cafe-sheet')).getByText('Grove Coffee')).toBeOnTheScreen();

    // The tab leads back to the sheet too, and does nothing more there.
    await fireEvent.press(screen.getByTestId('cafe-sheet-handle'));
    await act(async () => {});
    expect(screen.getByTestId('cafe-page')).toBeOnTheScreen();
    await fireEvent.press(tab('Explore'));
    await act(async () => {});
    expect(screen.getByTestId('cafe-sheet')).toBeOnTheScreen();
    await fireEvent.press(tab('Explore'));
    await act(async () => {});
    expect(screen.getByTestId('cafe-sheet')).toBeOnTheScreen();
  });

  it('opens Google Maps from the page, and stays on it', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const view = await renderRouter(app, { initialUrl: '/explore' });
    await act(async () => {});
    await fireEvent(screen.getByTestId('map-area'), 'layout', {
      nativeEvent: { layout: { y: 120, width: 360, height: 560 } },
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
    expect(view.getPathname()).toBe('/explore');
    expect(screen.getByTestId('cafe-page')).toBeOnTheScreen();
    expect(screen.queryByTestId('route-card')).toBeNull();
  });
});
