// The ways in and out of Home, Your page, Settings and Friends, walked on the real router: the name beside
// each arrow is that of the screen Back leads to, wherever the page was opened from (lib/backName).
import { act, fireEvent, screen } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import Chats from '../src/app/chats';
import Friends from '../src/app/friends';
import FriendCode from '../src/app/friends/code';
import Owner from '../src/app/owner/[cafeId]';
import OwnerCounter from '../src/app/owner/[cafeId]/counter';
import Settings from '../src/app/profile';
import Blocked from '../src/app/profile/blocked';
import DeleteAccount from '../src/app/profile/delete';
import Help from '../src/app/profile/help';
import YourPage from '../src/app/profile/page';
import EditPage from '../src/app/profile/page/edit';
import SignIns from '../src/app/profile/sign-ins';
import * as TabsLayout from '../src/app/(tabs)/_layout';
import Home from '../src/app/(tabs)/home';
import { goWayBack, openCafeOnMap, takeAskedCafe, useWayBack } from '../src/lib/openCafeOnMap';
import { forgetPageChanges } from '../src/lib/pageChanges';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
let mockStatus: 'signedIn' | 'signedOut' = 'signedIn';
jest.mock('../src/lib/auth', () => {
  const useAuth = () => ({
    status: mockStatus,
    userId: 'ayesha',
    phone: null,
    simulated: true,
    signOut: jest.fn(),
  });
  return { useAuth, useAuthIfAny: useAuth };
});
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

jest.setTimeout(60_000);

/** Explore as far as these ways need it: the café that was asked for, and Back from its sheet. */
function OnTheMap() {
  const back = useWayBack();
  return <Text onPress={() => back && goWayBack(router, back)}>Leave the map</Text>;
}
const Pages = () => <Stack screenOptions={{ headerShown: false, animation: 'none' }} />;
const app = {
  _layout: Pages,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/home': Home,
  '(tabs)/explore/_layout': Pages,
  '(tabs)/explore/index': OnTheMap,
  'friends/index': Friends,
  'friends/code': FriendCode,
  'chats/index': Chats,
  profile: Settings,
  'profile/blocked': Blocked,
  'profile/help': Help,
  'profile/sign-ins': SignIns,
  'profile/delete/index': DeleteAccount,
  'profile/page/index': YourPage,
  'profile/page/edit': EditPage,
  'owner/[cafeId]/index': Owner,
  'owner/[cafeId]/counter': OwnerCounter,
  'communities/[id]': () => <Text>One community</Text>,
};

// The router's test library runs on fake timers.
const settle = () => act(async () => jest.advanceTimersByTimeAsync(600));
let view: Awaited<ReturnType<typeof renderRouter>>;
async function start(path = '/home') {
  view = await renderRouter(app, { initialUrl: path });
  await settle();
}
/** The screen on top: the ones under it stay mounted. */
const tap = async (id: string) => {
  await fireEvent.press(screen.getAllByTestId(id).at(-1)!);
  await settle();
};
const goes = async (path: string) => {
  await act(async () => router.push(path));
  await settle();
};
/** Taps the arrow, which names `page`, and checks that it leads there. */
const backTo = async (page: string, path: string) => {
  await fireEvent.press(screen.getAllByRole('button', { name: `Back to ${page}` }).at(-1)!);
  await settle();
  expect(view.getPathname()).toBe(path);
};

beforeEach(async () => {
  mockStatus = 'signedIn';
  forgetPageChanges();
  await openBoard('7.35 Home, an ordinary evening');
});
afterEach(() => takeAskedCafe());

describe('from Home to Settings', () => {
  it('leads over Your page and the gear, and back the same way', async () => {
    await start();
    expect(screen.getByRole('button', { name: 'Your page' })).toBeOnTheScreen();
    await tap('home-profile');
    expect(view.getPathname()).toBe('/profile/page');
    await tap('your-page-settings');
    expect(view.getPathname()).toBe('/profile');
    // One heading: the name beside the arrow is no second one.
    const headings = screen.getAllByRole('header').map((one) => one.props.children);
    expect(headings).toContain('Settings');
    expect(headings).not.toContain('Your page');
    for (const [row, path] of [
      ['profile-help', '/profile/help'],
      ['profile-delete', '/profile/delete'],
      ['profile-add-sign-in', '/profile/sign-ins'],
    ]) {
      await tap(row!);
      expect(view.getPathname()).toBe(path);
      await backTo('Settings', '/profile');
    }
    await tap('profile-blocked');
    expect(view.getPathname()).toBe('/profile/blocked');
    await fireEvent.press(screen.getAllByRole('button', { name: 'Back' }).at(-1)!);
    await settle();
    await backTo('Your page', '/profile/page');
    await fireEvent.press(screen.getAllByRole('button', { name: 'Back' }).at(-1)!);
    await settle();
    expect(view.getPathname()).toBe('/home');
  });

  it('names Edit your page when it was opened from the area there', async () => {
    await start();
    await tap('home-profile');
    await tap('your-page-edit');
    // As others read it: the larger area, never the neighbourhood itself.
    expect(screen.getByText('Shown as')).toBeOnTheScreen();
    expect(screen.getByText('Gulberg, Lahore')).toBeOnTheScreen();
    expect(screen.queryByText(/Gulberg III/)).toBeNull();
    await tap('edit-area');
    await backTo('Edit your page', '/profile/page/edit');
  });

  it('leads there at once with nobody signed in, and names Home', async () => {
    mockStatus = 'signedOut';
    await start();
    expect(screen.queryByRole('button', { name: 'Your page' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeOnTheScreen();
    await tap('home-profile');
    expect(view.getPathname()).toBe('/profile');
    await tap('profile-help');
    await backTo('Settings', '/profile');
    await backTo('Home', '/home');
  });

  it('names what Back opens when nothing is under it, as after a link', async () => {
    await start('/profile');
    await backTo('Your page', '/profile/page');
  });

  it('has the way back to Settings on Manage café and on the counter phone', async () => {
    await openBoard('7.4 Settings, a café owner');
    await start('/profile/page');
    await goes('/profile');
    await fireEvent.press(screen.getByRole('button', { name: /^Manage / }));
    await settle();
    expect(view.getPathname()).toMatch(/^\/owner\/[\w-]+$/);
    const cafe = view.getPathname();
    await goes(`${cafe}/counter`);
    await backTo('Manage café', cafe);
    await backTo('Settings', '/profile');
    // A café that is not open yet has only its counter phone, straight from Settings.
    await goes(`${cafe}/counter`);
    await backTo('Settings', '/profile');
  });
});

describe('friends and messages', () => {
  it('lead back to Your page', async () => {
    await start();
    await tap('home-profile');
    await tap('profile-friends');
    await tap('friends-messages');
    expect(view.getPathname()).toBe('/chats');
    await backTo('Friends', '/friends');
    await tap('friends-add');
    await backTo('Friends', '/friends');
    await backTo('Your page', '/profile/page');
  });

  it('lead to a café on the map and back to the list, with its own way back', async () => {
    await start();
    await tap('home-profile');
    await tap('profile-friends');
    await tap('friend-cafe-hira');
    expect(view.getPathname()).toBe('/explore');
    await fireEvent.press(screen.getByText('Leave the map'));
    await settle();
    expect(view.getPathname()).toBe('/friends');
    await backTo('Your page', '/profile/page');
  });

  it('lead back over every page there was, also from a chat', async () => {
    await start();
    await tap('home-profile');
    await tap('profile-friends');
    await tap('friends-messages');
    await act(async () => openCafeOnMap(router, 'grove-coffee'));
    await settle();
    await fireEvent.press(screen.getByText('Leave the map'));
    await settle();
    expect(view.getPathname()).toBe('/chats');
    await backTo('Friends', '/friends');
    await backTo('Your page', '/profile/page');
  });

  it('name Home when the code was opened from there', async () => {
    await start();
    await goes('/friends/code');
    await backTo('Home', '/home');
  });

  it.each([
    ['/friends', 'Sign in to see your friends'],
    ['/chats', 'Sign in to read your messages'],
    ['/profile/page', 'Sign in to see your page'],
    ['/profile/blocked', 'Sign in to see who you blocked'],
  ])('ask to sign in at %s, with one main button and a way back', async (path, title) => {
    mockStatus = 'signedOut';
    await start();
    await goes(path);
    expect(screen.getByText(title)).toBeOnTheScreen();
    expect(screen.getAllByTestId('sign-in-gate')).toHaveLength(1);
    expect(screen.queryByTestId('your-page-edit')).toBeNull();
    expect(screen.queryByTestId('friends-add')).toBeNull();
    await fireEvent.press(screen.getAllByRole('button', { name: /^Back/ }).at(-1)!);
    await settle();
    expect(view.getPathname()).toBe('/home');
  });
});
