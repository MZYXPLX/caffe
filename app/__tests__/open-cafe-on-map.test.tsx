// A café opened on the map from somewhere else, in the real router: it stands in front with its sheet up,
// whatever Explore was doing, and Back leads to where the person came from.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { BackHandler, Text } from 'react-native';

import * as TabsLayout from '../src/app/(tabs)/_layout';
import Explore from '../src/app/(tabs)/explore';
import * as ExploreLayout from '../src/app/(tabs)/explore/_layout';
import CafePage from '../src/app/(tabs)/explore/cafe/[id]';
import CafeList from '../src/app/(tabs)/explore/list';
import { openCafeOnMap, whereIn } from '../src/lib/openCafeOnMap';
import { setLocation } from '../src/data/sim';
import { openBoard } from '../testing/world';

// A dev build, so Explore has its invented cafés.
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
// Cuts in place of springs, so each step lands at once.
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));

function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Text>{`Chat ${id}`}</Text>;
}
const Pages = () => <Stack screenOptions={{ headerShown: false }} />;
const app = {
  _layout: Pages,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/home': () => <Text>Home screen</Text>,
  '(tabs)/explore/_layout': ExploreLayout,
  '(tabs)/explore/index': Explore,
  '(tabs)/explore/list': CafeList,
  '(tabs)/explore/cafe/[id]': CafePage,
  '(tabs)/communities/_layout': Pages,
  '(tabs)/communities/index': () => <Text>Communities</Text>,
  '(tabs)/communities/[id]': () => <Text>One community</Text>,
  'friends/index': () => <Text>Friends screen</Text>,
  'chats/[id]': Chat,
};

const settle = () => act(async () => {});
const go = async (path: string) => {
  await act(async () => router.navigate(path));
  await settle();
};
const open = async (id: string) => {
  await act(async () => openCafeOnMap(router, id));
  await settle();
  // The map waits for its size, which a test gives.
  if (!screen.queryByTestId('scroll-map')) {
    await fireEvent(screen.getByTestId('map-area'), 'layout', {
      nativeEvent: { layout: { y: 120, width: 390, height: 560 } },
    });
    await settle();
  }
};
type Take = Parameters<typeof BackHandler.addEventListener>[1];
let backs: Take[] = [];
/** The phone's own Back: the last screen that asked for it takes it. False when it would leave the app. */
const pressBack = async () => {
  let taken = false;
  await act(async () => {
    taken = [...backs].reverse().some((take) => take({} as never));
  });
  await settle();
  return taken;
};
const sheet = () => within(screen.getByTestId('cafe-sheet'));

beforeEach(async () => {
  backs = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, take) => {
    backs.push(take);
    return { remove: () => void (backs = backs.filter((one) => one !== take)) };
  });
  await openBoard('5.1 Explore, the map');
});

describe('a café opened on the map', () => {
  const start = async (path: string) => {
    const view = await renderRouter(app, { initialUrl: path });
    await settle();
    return view;
  };
  const shows = (name: string) => expect(sheet().getAllByText(name).length).toBeGreaterThan(0);

  it('stands in front with its sheet up when Explore was not open yet, and Back leads to Home', async () => {
    const view = await start('/home');
    await open('oakline');
    expect(view.getPathname()).toBe('/explore');
    shows('Oakline');
    expect(await pressBack()).toBe(true);
    expect(view.getPathname()).toBe('/home');
    // The visit is over: the map opens as it always does, and Back leaves the app from it.
    await go('/explore');
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
    expect(await pressBack()).toBe(false);
  });

  it('comes in the place of the café that was open there', async () => {
    const view = await start('/home');
    await open('oakline');
    await act(async () => router.navigate('/home'));
    await open('lantern');
    shows('Lantern');
    expect(sheet().queryByText('Oakline')).toBeNull();
    await pressBack();
    expect(view.getPathname()).toBe('/home');
  });

  it('puts away a filter that leaves the café out', async () => {
    await start('/home');
    await open('oakline');
    await act(async () => router.navigate('/explore/list'));
    await settle();
    const list = () => within(screen.getByTestId('cafe-list'));
    await fireEvent.press(list().getByRole('button', { name: 'My cards' }));
    await act(async () => router.navigate('/home'));
    await open('fernhouse');
    shows('Fernhouse');
    expect(
      within(screen.getByTestId('explore')).getByRole('button', { name: 'My cards' }),
    ).not.toBeSelected();
  });

  it.each(['/explore/list', '/explore/list?type=1', '/explore/cafe/juniper'])(
    'comes out from under %s',
    async (over) => {
      const view = await start('/explore');
      await go(over);
      await go('/home');
      await open('oakline');
      expect(view.getPathname()).toBe('/explore');
      expect(screen.queryByTestId('cafe-list')).toBeNull();
      shows('Oakline');
      await pressBack();
      expect(view.getPathname()).toBe('/home');
    },
  );

  it('opens with location off', async () => {
    await setLocation({ kind: 'off' });
    await start('/home');
    await open('oakline');
    shows('Oakline');
  });

  it('leaves the map as it is for a café that is no longer there', async () => {
    const view = await start('/home');
    await open('gone');
    expect(view.getPathname()).toBe('/explore');
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
    expect(screen.getByTestId('map-card')).toBeOnTheScreen();
    await pressBack();
    expect(view.getPathname()).toBe('/home');
  });

  it('leads back through the chat and the friends it was opened from, and leaves one map', async () => {
    const view = await start('/home');
    await go('/friends');
    await go('/chats/c1');
    await open('oakline');
    expect(view.getPathname()).toBe('/explore');
    shows('Oakline');
    // Not a second one over the pages: the map there is came to the front.
    expect(screen.queryByText('Chat c1')).toBeNull();
    expect(screen.getAllByTestId('explore', { includeHiddenElements: true })).toHaveLength(1);
    await pressBack();
    expect(view.getPathname()).toBe('/chats/c1');
    expect(screen.getByText('Chat c1')).toBeOnTheScreen();
    await pressBack();
    expect(view.getPathname()).toBe('/friends');
    await pressBack();
    expect(view.getPathname()).toBe('/home');
  });

  it('keeps the page of a tab the person was on', async () => {
    const view = await start('/communities');
    await go('/communities/margin-notes');
    await go('/friends');
    await open('oakline');
    await pressBack();
    expect(view.getPathname()).toBe('/friends');
    await pressBack();
    expect(view.getPathname()).toBe('/communities/margin-notes');
  });

  it('still leads back once its sheet is put away, and another café closes first', async () => {
    const view = await start('/home');
    await open('oakline');
    await fireEvent.press(screen.getByRole('button', { name: 'Back to the map' }));
    await settle();
    expect(screen.queryByTestId('cafe-sheet')).toBeNull();
    await fireEvent.press(screen.getByTestId('map-card'));
    await settle();
    await pressBack();
    expect(view.getPathname()).toBe('/home');
  });

  it('forgets the way back once the person goes to another tab', async () => {
    const view = await start('/home');
    await open('oakline');
    await go('/communities');
    await go('/explore');
    // Its sheet is still up, as on any other day, so Back puts that away and stays on the map.
    expect(await pressBack()).toBe(true);
    expect(view.getPathname()).toBe('/explore');
    expect(await pressBack()).toBe(false);
  });
});

describe('where the person was', () => {
  it('is the tab and the pages over it', () => {
    expect(
      whereIn({
        index: 0,
        routes: [
          {
            name: '__root',
            state: {
              index: 2,
              routes: [
                {
                  name: '(tabs)',
                  state: { index: 1, routes: [{ name: 'explore' }, { name: 'home' }] },
                },
                { name: 'friends/index' },
                { name: 'chats/[id]', params: { id: 'c1' } },
              ],
            },
          },
        ],
      }),
    ).toEqual({
      tab: { pathname: '/home' },
      pages: [{ pathname: '/friends' }, { pathname: '/chats/[id]', params: { id: 'c1' } }],
    });
  });

  it('is the map without anything to go by', () => {
    expect(whereIn(undefined)).toEqual({ tab: null, pages: [] });
  });
});
