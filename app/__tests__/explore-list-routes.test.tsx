// The café list in the real router: it opens over the map inside the Explore tab, the two share one set of
// filters, the map button goes back to the map, and a row opens the café's page.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import TabsLayout from '../src/app/(tabs)/_layout';
import Communities from '../src/app/(tabs)/communities';
import Explore from '../src/app/(tabs)/explore';
import ExploreLayout from '../src/app/(tabs)/explore/_layout';
import CafePage from '../src/app/(tabs)/explore/cafe/[id]';
import CafeList from '../src/app/(tabs)/explore/list';
import Leaderboard from '../src/app/(tabs)/leaderboard';
import Wallet from '../src/app/(tabs)/wallet';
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
  '(tabs)/explore/list': CafeList,
  '(tabs)/explore/cafe/[id]': CafePage,
  '(tabs)/communities': Communities,
  '(tabs)/wallet': Wallet,
  '(tabs)/leaderboard': Leaderboard,
};

const settle = () => act(async () => {});
const map = () => within(screen.getByTestId('explore'));
const list = () => within(screen.getByTestId('cafe-list'));

beforeEach(async () => {
  await openBoard('5.1 Explore, the map');
});

async function openMap() {
  const view = await renderRouter(app, { initialUrl: '/explore' });
  await settle();
  await fireEvent(screen.getByTestId('map-area'), 'layout', {
    nativeEvent: { layout: { width: 390, height: 560 } },
  });
  await settle();
  return view;
}

async function openList() {
  await fireEvent.press(map().getByRole('button', { name: /^Show as a (ranked )?list$/ }));
  await settle();
}

describe('the café list in the Explore tab', () => {
  it('shares Open now and My cards with the map, both ways', async () => {
    const view = await openMap();
    await fireEvent.press(map().getByRole('button', { name: 'Open now' }));
    await settle();
    await openList();
    expect(view.getPathname()).toBe('/explore/list');
    expect(list().getByRole('button', { name: 'Open now' })).toBeSelected();
    // The same cafés in the same order as on the map, and the same line over them.
    const line = String(list().getByTestId('list-line').props.children);
    await fireEvent.press(list().getByRole('button', { name: 'My cards' }));
    await fireEvent.press(list().getByRole('button', { name: 'Back to the map' }));
    await settle();
    expect(view.getPathname()).toBe('/explore');
    expect(map().getByRole('button', { name: 'My cards' })).toBeSelected();
    await fireEvent.press(map().getByRole('button', { name: 'My cards' }));
    await settle();
    expect(map().getByRole('button', { name: 'Open now' })).toBeSelected();
    expect(map().getByText(line)).toBeOnTheScreen();
  });

  it('opens a café’s page from a row, and comes back to the list', async () => {
    const view = await openMap();
    await openList();
    await fireEvent.press(list().getByTestId('list-row-juniper'));
    await settle();
    expect(view.getPathname()).toBe('/explore/cafe/juniper');
    expect(screen.getByTestId('cafe-page')).toBeOnTheScreen();
    await act(async () => router.back());
    await settle();
    expect(view.getPathname()).toBe('/explore/list');
  });

  it('opens in search with type=1, and a café from what was found', async () => {
    const view = await renderRouter(app, { initialUrl: '/explore/list?type=1' });
    await settle();
    await fireEvent.changeText(screen.getByTestId('search-field'), 'larkspur');
    await fireEvent.press(await screen.findByTestId('list-row-larkspur'));
    await settle();
    expect(view.getPathname()).toBe('/explore/cafe/larkspur');
    expect(within(screen.getByTestId('cafe-page')).getAllByText('Larkspur').length).toBeGreaterThan(
      0,
    );
    // Back to what was typed and found.
    await act(async () => router.back());
    await settle();
    expect(screen.getByTestId('search-field').props.value).toBe('larkspur');
    expect(screen.getByTestId('list-row-larkspur')).toBeOnTheScreen();
  });
});
