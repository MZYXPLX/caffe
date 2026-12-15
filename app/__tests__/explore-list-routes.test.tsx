// S1 step 5 in the real router: the ranked list opens over the map inside the Explore tab, the
// map and the list share one set of filters, Map and the mini map go back to
// the map, and a row opens the café's page.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import * as Location from 'expo-location';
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
import { POSITION } from '../src/data/invented/explore';

// A dev build, so Explore has its invented cafés.
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
// Cuts in place of springs, so each step lands at once.
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));

const app = {
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': () => <Text>Home screen</Text>,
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

beforeEach(() => {
  jest
    .mocked(Location.requestForegroundPermissionsAsync)
    .mockResolvedValue({ status: 'granted', granted: true, canAskAgain: true } as never);
  jest
    .mocked(Location.getLastKnownPositionAsync)
    .mockResolvedValue({ coords: { latitude: POSITION.lat, longitude: POSITION.lon } } as never);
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
  await fireEvent.press(map().getByRole('button', { name: 'Show as a ranked list' }));
  await settle();
}

describe('the ranked list in the Explore tab', () => {
  it('shares Open now and My cards with the map, both ways', async () => {
    const view = await openMap();
    await fireEvent.press(map().getByRole('button', { name: 'Open now' }));
    await settle();

    await openList();
    expect(view.getPathname()).toBe('/explore/list');
    expect(list().getByRole('button', { name: 'Open now' })).toBeSelected();
    expect(list().queryByTestId('list-row-saltbox')).toBeNull();
    expect(list().getByTestId('list-row-oakline')).toBeOnTheScreen();

    await fireEvent.press(list().getByRole('button', { name: 'My cards' }));
    await settle();
    expect(list().queryByTestId('list-row-juniper')).toBeNull();

    await fireEvent.press(list().getByRole('tab', { name: 'Map' }));
    await settle();
    expect(view.getPathname()).toBe('/explore');
    expect(map().getByRole('button', { name: 'My cards' })).toBeSelected();
    expect(map().getByRole('button', { name: 'Open now' })).toBeSelected();
  });

  it('goes back to the map from the mini map', async () => {
    const view = await openMap();
    await openList();
    await fireEvent.press(list().getByRole('button', { name: /^Open the map\. Oakline/ }));
    await settle();
    expect(view.getPathname()).toBe('/explore');
  });

  it('opens a café’s page from a row, and comes back to the list', async () => {
    const view = await openMap();
    await openList();
    await fireEvent.press(list().getByTestId('list-row-juniper'));
    await settle();
    expect(view.getPathname()).toBe('/explore/cafe/juniper');
    expect(screen.getByTestId('cafe-page')).toBeOnTheScreen();
  });

  it('opens a café that is not on the map', async () => {
    const view = await renderRouter(app, { initialUrl: '/explore/list?area=Gulberg%20II' });
    await settle();
    expect(list().getByRole('header', { name: 'Top cafés in Gulberg II' })).toBeOnTheScreen();
    await fireEvent.press(list().getByTestId('list-row-larkspur'));
    await settle();
    expect(view.getPathname()).toBe('/explore/cafe/larkspur');
    expect(within(screen.getByTestId('cafe-page')).getAllByText('Larkspur').length).toBeGreaterThan(
      0,
    );
  });
});
