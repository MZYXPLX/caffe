// Flow 1 (docs/LAUNCH-FLOWS.md): the app opens on Explore, signed in or out, and goes there when nothing
// else is known. The real tabs in the real router.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import NotFound from '../src/app/+not-found';
import * as tabsLayout from '../src/app/(tabs)/_layout';
import OpenOnExplore from '../src/app/(tabs)/index';
import * as exploreLayout from '../src/app/(tabs)/explore/_layout';
import Explore from '../src/app/(tabs)/explore/index';
import Wallet from '../src/app/(tabs)/wallet/index';
import CheckIn from '../src/app/check-in';
import { signInHref } from '../src/components/SignInGate';
import { WalletTicket } from '../src/components/WalletTicket';
import { useGoOn } from '../src/lib/afterSignIn';
import { setRewardReady } from '../src/lib/rewardDot';
import type { SignInTrip } from '../src/lib/signIn';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
let mockStatus = 'signedIn';
jest.mock('../src/lib/auth', () => ({
  ...jest.requireActual<object>('../src/lib/auth'),
  useAuthIfAny: () => ({ status: mockStatus }),
}));

/** Stands in for sign-in: a press is the moment somebody has signed in. */
function SignIn() {
  const goOn = useGoOn();
  const trip = useLocalSearchParams<SignInTrip>();
  return <Text onPress={() => void goOn(trip, { needs: null, first: false })}>Sign in screen</Text>;
}
const page = (name: string) =>
  function Page() {
    return <Text>{name}</Text>;
  };

const app = {
  _layout: () => <Stack screenOptions={{ headerShown: false }} />,
  '+not-found': NotFound,
  // The whole file: its settings say where Back goes.
  '(tabs)/_layout': tabsLayout,
  '(tabs)/index': OpenOnExplore,
  '(tabs)/home': page('Home screen'),
  '(tabs)/explore/_layout': exploreLayout,
  '(tabs)/explore/index': page('The map'),
  '(tabs)/explore/cafe/[id]': page('Café page'),
  '(tabs)/communities': page('Communities screen'),
  '(tabs)/hangouts': page('Hangouts screen'),
  '(tabs)/wallet': Wallet,
  'sign-in/index': SignIn,
  'check-in': CheckIn,
};
const open = async (initialUrl: string) => {
  const view = await renderRouter(app, { initialUrl });
  await act(async () => {});
  return view;
};
const go = (to: string) => act(async () => router.push(to as Href));
const back = () => act(async () => router.back());

beforeEach(() => {
  mockStatus = 'signedIn';
});

it('opens on Explore, with nothing behind it', async () => {
  const view = await open('/');
  expect(view.getPathname()).toBe('/explore');
  expect(screen.getByRole('tab', { name: 'Explore' })).toBeSelected();
  expect(screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel)).toEqual([
    'Home',
    'Explore',
    'Communities',
    'Hangouts',
  ]);
  expect(router.canGoBack()).toBe(false);
});

it.each(['Home', 'Communities', 'Hangouts'])(
  'Back goes from %s to Explore, and from there out of the app',
  async (name) => {
    const view = await open('/');
    // By way of another tab: Back does not go through all of them.
    await fireEvent.press(screen.getByRole('tab', { name: 'Hangouts' }));
    await fireEvent.press(screen.getByRole('tab', { name }));
    expect(view.getPathname()).toBe(`/${name.toLowerCase()}`);
    await back();
    expect(view.getPathname()).toBe('/explore');
    expect(router.canGoBack()).toBe(false);
  },
);

it('shows Explore for a link that leads nowhere, and its own screen for one that does', async () => {
  expect((await open('/nothing/here')).getPathname()).toBe('/explore');
  expect((await open('/communities')).getPathname()).toBe('/communities');
});

describe('after signing in', () => {
  it.each([
    ['the map', '/explore', '/explore', null],
    ['Home', '/home', '/home', '/explore'],
    ['a café', '/explore/cafe/grove-coffee', '/explore/cafe/grove-coffee', '/explore'],
    ['nowhere in particular', undefined, '/explore', null],
  ])('is back at %s', async (_, next, there, behind) => {
    const view = await open('/');
    if (next && next !== '/explore') await go(next);
    await act(async () => router.push(signInHref(next)));
    expect(view.getPathname()).toBe('/sign-in');
    await fireEvent.press(screen.getByText('Sign in screen'));
    await act(async () => {});
    expect(view.getPathname()).toBe(there);
    // Never the same screen twice, nor sign-in again.
    expect(router.canGoBack()).toBe(behind !== null);
    if (!behind) return;
    await back();
    expect(view.getPathname()).toBe(behind);
    expect(router.canGoBack()).toBe(false);
  });

  it('asks a signed-out person to sign in for a code, and comes back to it', async () => {
    await openBoard('5.1 Explore, the map');
    mockStatus = 'signedOut';
    const { simSignOut } =
      jest.requireActual<typeof import('../src/data/sim/actions')>('../src/data/sim/actions');
    await simSignOut();
    const view = await open('/');
    await go('/check-in?cafe=grove-coffee');
    await act(async () => {});
    expect(view.getPathname()).toBe('/sign-in');
    expect(view.getSearchParams()).toEqual({
      next: '/check-in?cafe=grove-coffee',
      why: 'checkIn',
    });
  });
});

describe('the ticket in the top bar', () => {
  it('goes back from the wallet to the screen it was on, and to Explore from a link', async () => {
    const view = await open('/wallet?from=/home');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(view.getPathname()).toBe('/home');
    const linked = await open('/wallet');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(linked.getPathname()).toBe('/explore');
  });

  it('has its dot from the map, before Home was ever open', async () => {
    await openBoard('5.1 Explore, the map');
    setRewardReady(false);
    await renderRouter({ ...app, '(tabs)/explore/index': Explore }, { initialUrl: '/' });
    await act(async () => {});
    await render(<WalletTicket />);
    // Ayesha's Lantern reward waits.
    expect(screen.getByRole('button', { name: 'Wallet, reward ready' })).toBeOnTheScreen();
  });
});
