// A3 and B3: the first version's shell. Home and Communities are the tabs, the wallet is the ticket in its top bar, and
// no link, typed route or tap opens a screen the first version leaves out.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';
import { readdirSync } from 'fs';
import { join } from 'path';
import { Text } from 'react-native';

import TabsLayout from '../src/app/(tabs)/_layout';
import Home from '../src/app/(tabs)/index';
import Wallet from '../src/app/(tabs)/wallet';
import Card from '../src/app/(tabs)/wallet/[cafe]';
import { gateRootScreen } from '../src/components/FirstVersionGate';
import { dataSource } from '../src/data';
import { setLocation } from '../src/data/sim';
import { getAppEnv } from '../src/lib/appEnv';
import {
  firstVersionOn,
  forgetFirstVersionForTests,
  inFirstVersion,
  setFirstVersion,
} from '../src/lib/firstVersion';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn(() => 'dev') }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
// Signed in, with no sign-in service around the screens.
jest.mock('../src/lib/auth', () => ({ useAuthIfAny: () => null }));

const env = jest.mocked(getAppEnv);

/** Every route file of the app, as the router names it. */
const APP = join(__dirname, '../src/app');
const ROUTES = (readdirSync(APP, { recursive: true }) as string[])
  .map((file) => file.replace(/\\/g, '/'))
  .filter((file) => file.endsWith('.tsx') && !file.endsWith('_layout.tsx'))
  .map((file) => file.replace(/\.tsx$/, ''));

const urlOf = (route: string) =>
  `/${route
    .replace('(tabs)/', '')
    .replace(/(^|\/)index$/, '')
    .replace(/\[\w+\]/g, 'x1')}`;

const stub = (route: string) =>
  function Stub() {
    return <Text>{`Screen ${route}`}</Text>;
  };
const stubs = Object.fromEntries(ROUTES.map((route) => [route, stub(route)]));
const layouts = {
  _layout: () => <Stack screenLayout={gateRootScreen} screenOptions={{ headerShown: false }} />,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/wallet/_layout': {
    unstable_settings: { initialRouteName: 'index' },
    default: () => <Stack screenOptions={{ headerShown: false }} />,
  },
  '(tabs)/explore/_layout': () => <Stack />,
  '(tabs)/communities/_layout': () => <Stack />,
  '(tabs)/leaderboard/_layout': () => <Stack />,
  'organiser/_layout': () => <Stack />,
};
const stubApp = { ...stubs, ...layouts };
/** Home, the wallet and a card for real; the rest say their name. */
const realApp = {
  ...stubApp,
  '(tabs)/index': Home,
  '(tabs)/wallet/index': Wallet,
  '(tabs)/wallet/[cafe]/index': Card,
};

const OPEN = [
  '(tabs)/communities/[id]/index',
  '(tabs)/communities/index',
  '(tabs)/index',
  '(tabs)/wallet/index',
  '(tabs)/wallet/[cafe]/index',
  '(tabs)/wallet/[cafe]/reward',
  'check-in',
  'communities/[id]/settings',
  'communities/event/[id]',
  'counter',
  'counter-setup',
  'gallery',
  'preview',
  'profile',
  'redeem',
  'sign-in/code',
  'sign-in/index',
  'sign-in/landing',
  'sign-in/name',
  'sign-in/welcome',
];
const HIDDEN = ROUTES.filter((route) => !OPEN.includes(route));

beforeEach(() => {
  env.mockReturnValue('dev');
  setFirstVersion(true);
});
afterEach(() => setFirstVersion(false));

describe('the switch', () => {
  it('is always on in production, whatever was chosen', () => {
    setFirstVersion(false);
    expect(firstVersionOn()).toBe(false);
    env.mockReturnValue('prod');
    expect(firstVersionOn()).toBe(true);
    expect(inFirstVersion('root', 'preview')).toBe(false);
  });

  it('is off until chosen, and remembered', () => {
    jest.spyOn(SecureStore, 'getItem').mockReturnValueOnce(null).mockReturnValueOnce('on');
    forgetFirstVersionForTests();
    expect(firstVersionOn()).toBe(false);
    forgetFirstVersionForTests();
    expect(firstVersionOn()).toBe(true);
  });
});

describe('routes', () => {
  it('knows the screens it opens', () => {
    expect(OPEN.filter((route) => !ROUTES.includes(route))).toEqual([]);
    expect(HIDDEN.length).toBeGreaterThan(20);
  });

  it.each(OPEN)('opens %s', async (route) => {
    await renderRouter(stubApp, { initialUrl: urlOf(route) });
    expect(screen.getByText(`Screen ${route}`)).toBeOnTheScreen();
  });

  it.each(HIDDEN)('goes to Home in place of %s', async (route) => {
    const view = await renderRouter(stubApp, { initialUrl: urlOf(route) });
    await waitFor(() => expect(view.getPathname()).toBe('/'));
    expect(screen.getByText('Screen (tabs)/index')).toBeOnTheScreen();
    expect(screen.queryByText(`Screen ${route}`)).toBeNull();
  });

  it('opens them as before with the switch off', async () => {
    setFirstVersion(false);
    const view = await renderRouter(stubApp, { initialUrl: '/notifications' });
    expect(view.getPathname()).toBe('/notifications');
    expect(screen.getByText('Screen notifications')).toBeOnTheScreen();
  });
});

describe('tabs', () => {
  const tabs = () => screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel);

  it('has Home and Communities, no bar on the wallet, and all five with the switch off', async () => {
    const view = await renderRouter(stubApp, { initialUrl: '/' });
    expect(tabs()).toEqual(['Home', 'Communities']);
    await fireEvent.press(screen.getByRole('tab', { name: 'Communities' }));
    expect(view.getPathname()).toBe('/communities');
    expect(tabs()).toEqual(['Home', 'Communities']);
    await act(async () => router.navigate('/wallet'));
    expect(screen.queryByTestId('tab-bar')).toBeNull();
    await act(async () => setFirstVersion(false));
    expect(tabs()).toEqual(['Home', 'Explore', 'Communities', 'Wallet', 'Leaderboard']);
  });
});

describe('Home', () => {
  it('shows only what the first version has, with the ticket and its dot', async () => {
    await openBoard('7.1 Home, a returning customer');
    const view = await renderRouter(realApp, { initialUrl: '/' });
    const ticket = await screen.findByRole('button', { name: 'Wallet, reward ready' });
    expect(screen.getByTestId('ticket-dot')).toBeOnTheScreen();
    expect(screen.getByTestId('check-in')).toBeOnTheScreen();
    expect(screen.getAllByTestId('home-card').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Notifications/ })).toBeNull();
    expect(screen.queryByText(/leaderboard|challenge|season|next event/i)).toBeNull();
    await fireEvent.press(ticket);
    expect(view.getPathname()).toBe('/wallet');
    expect(await screen.findAllByTestId('wallet-card')).not.toHaveLength(0);
    expect(screen.queryByTestId('wallet-leaderboard')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Notifications' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(view.getPathname()).toBe('/');
  });

  it('has no dot with no reward ready, and says what a card is when there is nothing', async () => {
    await openBoard('7.1 Home, a returning customer');
    const home = await dataSource().home();
    jest.spyOn(dataSource(), 'home').mockResolvedValue({
      ...home!,
      nearby: null,
      rewards: [],
      cards: [],
      firstReward: null,
    });
    await renderRouter(realApp, { initialUrl: '/' });
    expect(await screen.findByRole('button', { name: 'Wallet' })).toBeOnTheScreen();
    expect(screen.queryByTestId('ticket-dot')).toBeNull();
    expect(screen.getByTestId('wallet-empty')).toBeOnTheScreen();
    expect(screen.queryByText(/map/)).toBeNull();
    jest.restoreAllMocks();
  });
});

describe('a card and its code', () => {
  it('offers Check in with location off, and within 150 m, but not further away', async () => {
    await openBoard('7.1 Home, a returning customer');
    const at = () => dataSource().cardCheckIn('grove-coffee');
    await setLocation({ kind: 'off' });
    expect(await at()).toMatchObject({ id: 'grove-coffee' });
    await setLocation({ kind: 'cafe', cafeId: 'grove-coffee' });
    expect(await at()).toMatchObject({ id: 'grove-coffee' });
    await setLocation({ kind: 'away' });
    expect(await at()).toBeNull();
  });

  it('opens the code from the card, with the switch on only', async () => {
    await openBoard('7.1 Home, a returning customer');
    await setLocation({ kind: 'off' });
    const view = await renderRouter(realApp, { initialUrl: '/wallet/grove-coffee' });
    await fireEvent.press(await screen.findByTestId('card-check-in'));
    expect(view.getPathname()).toBe('/check-in');
    await act(async () => setFirstVersion(false));
    expect(screen.queryByTestId('card-check-in')).toBeNull();
  });
});
