// A3, B3 and D1, opened for the launch (D119, D130): what the store version shows. Everything that works
// from end to end is open, and no link, typed route or tap opens a screen it leaves out, each of which has
// its reason in storeBuild.js.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { Text } from 'react-native';

import TabsLayout from '../src/app/(tabs)/_layout';
import NotFound from '../src/app/+not-found';
import Hangouts from '../src/app/(tabs)/hangouts';
import Home from '../src/app/(tabs)/home';
import Wallet from '../src/app/(tabs)/wallet';
import Card from '../src/app/(tabs)/wallet/[cafe]';
import { gateRootScreen } from '../src/components/FirstVersionGate';
import { NOTICE_LOOK, noticeHref } from '../src/components/account/notices';
import { dataSource, type NoticeTarget } from '../src/data';
import { setLocation } from '../src/data/sim';
import { getAppEnv } from '../src/lib/appEnv';
import {
  firstVersionOn,
  forgetFirstVersionForTests,
  inFirstVersion,
  setFirstVersion,
} from '../src/lib/firstVersion';
import { isLeftOut } from '../storeBuild';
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
  // `+native-intent` and `+not-found` are no screens to open.
  .filter((file) => file.endsWith('.tsx') && !/(^|\/)(_layout|\+[\w-]+)\.tsx$/.test(file))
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
  '(tabs)/home': Home,
  '(tabs)/hangouts': Hangouts,
  '(tabs)/wallet/index': Wallet,
  '(tabs)/wallet/[cafe]/index': Card,
};

const OPEN = [
  '(tabs)/communities/[id]/index',
  '(tabs)/communities/index',
  '(tabs)/communities/most-visited',
  '(tabs)/explore/cafe/[id]',
  '(tabs)/explore/index',
  '(tabs)/explore/list',
  '(tabs)/explore/reviews/[id]',
  '(tabs)/hangouts',
  '(tabs)/home',
  '(tabs)/index',
  '(tabs)/wallet/index',
  '(tabs)/wallet/[cafe]/index',
  '(tabs)/wallet/[cafe]/reward',
  'ask-location',
  'chats/[id]',
  'chats/index',
  'chats/report/[message]',
  'check-in',
  'communities/[id]/settings',
  'communities/event/[id]',
  'communities/pay/[id]',
  'communities/report',
  'communities/request',
  'communities/submit',
  'communities/submitted',
  'communities/ticket/[id]',
  'counter',
  'counter-setup',
  'f/[code]',
  'friends/code',
  'friends/index',
  'friends/scan',
  'gallery',
  'hangouts/[id]/change',
  'hangouts/[id]/index',
  'hangouts/[id]/report',
  'hangouts/[id]/requests',
  'hangouts/now',
  'hangouts/start',
  'i/[code]',
  'l/[code]',
  'l/index',
  'notifications',
  // The organiser's area: every screen of it, each of which refuses anyone without the role.
  ...ROUTES.filter((route) => route.startsWith('organiser/')),
  'owner/[cafeId]/counter',
  'owner/[cafeId]/index',
  'owner/[cafeId]/look',
  'owner/[cafeId]/request/[eventId]',
  'owner/[cafeId]/reviews/[reviewId]/reply',
  'owner/[cafeId]/reviews/[reviewId]/report',
  'owner/[cafeId]/reviews/index',
  'person/[id]/index',
  'person/[id]/report',
  'preview',
  'profile',
  'profile/blocked',
  'profile/delete/confirm',
  'profile/delete/done',
  'profile/delete/index',
  'profile/page/answer',
  'profile/page/edit',
  'profile/page/index',
  'profile/page/photo',
  'profile/page/prompt',
  'profile/sign-ins',
  'redeem',
  'report-review/[id]',
  'share-punches/[visit]',
  'sign-in/email',
  'sign-in/index',
  'sign-in/invite',
  'sign-in/name',
  'sign-in/terms',
  'verify',
  'write-review/[id]',
];
const HIDDEN = ROUTES.filter((route) => !OPEN.includes(route));

/** Where each of them lands. Explore for what is hidden with the leaderboard: an old push may still name it. */
const LANDS: Record<NoticeTarget['screen'], string> = {
  card: '(tabs)/wallet/[cafe]/index',
  reward: '(tabs)/wallet/[cafe]/reward',
  reviews: '(tabs)/explore/reviews/[id]',
  cafe: '(tabs)/explore/cafe/[id]',
  leaderboard: '(tabs)/explore/index',
  challenges: '(tabs)/explore/index',
  season: '(tabs)/explore/index',
  event: 'communities/event/[id]',
  community: '(tabs)/communities/[id]/index',
  communityRequest: 'communities/request',
  organiser: 'organiser/[communityId]/index',
  organiserEvent: 'organiser/[communityId]/event/[eventId]/index',
  scanTickets: 'organiser/[communityId]/event/[eventId]/index',
  markGuests: 'organiser/[communityId]/event/[eventId]/index',
  joinRequests: 'organiser/[communityId]/event/[eventId]/requests',
  payment: 'communities/pay/[id]',
  eventPayments: 'organiser/[communityId]/event/[eventId]/payments',
  ownerRequest: 'owner/[cafeId]/request/[eventId]',
  ownerReviews: 'owner/[cafeId]/reviews/index',
  chat: 'chats/[id]',
  verification: 'verify',
  hangout: 'hangouts/[id]/index',
  hangoutRequests: 'hangouts/[id]/requests',
};

/** What the server writes, from its own migrations: a new one there needs a screen here. */
const MIGRATIONS = join(__dirname, '../../supabase/migrations');
const SQL = readdirSync(MIGRATIONS)
  .filter((file) => file.endsWith('.sql'))
  .map((file) => readFileSync(join(MIGRATIONS, file), 'utf8'))
  .join('\n');
const allOf = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((m) => m[1]!);
const SERVER_KINDS = allOf(SQL, /insert into private\.notice_kinds([\s\S]*?);/g).flatMap((rows) =>
  allOf(rows, /\(\s*'([a-z_]+)'/g),
);
/** `'screen', 'card'`, `"screen": "card"`, and a `case` that picks one of several. */
const SERVER_SCREENS = [
  ...allOf(SQL, /'screen'\s*,\s*'(\w+)'/g),
  ...allOf(SQL, /"screen"\s*:\s*"(\w+)"/g),
  ...allOf(SQL, /'screen'\s*,\s*(case\b[\s\S]*?\bend\b)/g).flatMap((one) =>
    allOf(one, /\b(?:then|else)\s+'(\w+)'/g),
  ),
];

/** One of every kind of screen a notification leads to (7.8). */
const NOTICES: Record<NoticeTarget['screen'], NoticeTarget> = {
  card: { screen: 'card', cafeId: 'x1' },
  reward: { screen: 'reward', cafeId: 'x1' },
  reviews: { screen: 'reviews', cafeId: 'x1' },
  cafe: { screen: 'cafe', cafeId: 'x1' },
  leaderboard: { screen: 'leaderboard' },
  challenges: { screen: 'challenges' },
  season: { screen: 'season', seasonId: 'x1' },
  event: { screen: 'event', eventId: 'x1' },
  community: { screen: 'community', communityId: 'x1' },
  communityRequest: { screen: 'communityRequest' },
  organiser: { screen: 'organiser', communityId: 'x1' },
  organiserEvent: { screen: 'organiserEvent', communityId: 'x1', eventId: 'x1' },
  scanTickets: { screen: 'scanTickets', communityId: 'x1', eventId: 'x1' },
  markGuests: { screen: 'markGuests', communityId: 'x1', eventId: 'x1' },
  joinRequests: { screen: 'joinRequests', communityId: 'x1', eventId: 'x1' },
  payment: { screen: 'payment', eventId: 'x1' },
  eventPayments: { screen: 'eventPayments', communityId: 'x1', eventId: 'x1' },
  ownerRequest: { screen: 'ownerRequest', cafeId: 'x1', eventId: 'x1' },
  ownerReviews: { screen: 'ownerReviews', cafeId: 'x1' },
  chat: { screen: 'chat', chatId: 'x1' },
  verification: { screen: 'verification' },
  hangout: { screen: 'hangout', hangoutId: 'x1' },
  hangoutRequests: { screen: 'hangoutRequests', hangoutId: 'x1' },
};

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
    // These and no others, so a screen is never left out by mistake.
    expect([...HIDDEN].sort()).toEqual([
      // The leaderboard is hidden (lib/leaderboardShown).
      '(tabs)/leaderboard/challenge/[id]',
      '(tabs)/leaderboard/index',
      '(tabs)/leaderboard/seasons',
      'ask-notifications',
      'leaderboard/result/[id]',
      'not-built',
      // Phone codes are switched off (lib/phoneCodes).
      'profile/delete/code',
      'profile/help',
      'sign-in/code',
      'sign-in/landing',
      'sign-in/phone',
      'sign-in/welcome',
    ]);
  });

  it('is without them in the stores: the same ones, and what only we use (storeBuild.js)', () => {
    const gone = ROUTES.filter((route) => isLeftOut(`src/app/${route}.tsx`));
    expect(gone.sort()).toEqual([...HIDDEN, 'gallery', 'preview'].sort());
  });

  it.each(OPEN)('opens %s', async (route) => {
    await renderRouter(stubApp, { initialUrl: urlOf(route) });
    expect(screen.getByText(`Screen ${route}`)).toBeOnTheScreen();
  });

  it.each(HIDDEN)('goes to Explore in place of %s', async (route) => {
    const view = await renderRouter(stubApp, { initialUrl: urlOf(route) });
    await waitFor(() => expect(view.getPathname()).toBe('/explore'));
    expect(screen.getByText('Screen (tabs)/explore/index')).toBeOnTheScreen();
    expect(screen.queryByText(`Screen ${route}`)).toBeNull();
  });

  // The app in the stores: the files are not there, so nothing answers to the address.
  it.each([...HIDDEN, 'preview', 'gallery'])(
    'goes to Explore where %s is not there',
    async (route) => {
      env.mockReturnValue('prod');
      const warned = jest.spyOn(console, 'warn');
      const kept = Object.entries(stubApp).filter(([name]) => !isLeftOut(`src/app/${name}.tsx`));
      const view = await renderRouter(
        { ...Object.fromEntries(kept), '+not-found': NotFound },
        { initialUrl: urlOf(route) },
      );
      await waitFor(() => expect(view.getPathname()).toBe('/explore'));
      expect(screen.getByText('Screen (tabs)/explore/index')).toBeOnTheScreen();
      // No navigator asks for a screen that is not there.
      expect(warned).not.toHaveBeenCalled();
    },
  );

  it('opens them as before with the switch off', async () => {
    setFirstVersion(false);
    const view = await renderRouter(stubApp, { initialUrl: '/profile/help' });
    expect(view.getPathname()).toBe('/profile/help');
    expect(screen.getByText('Screen profile/help')).toBeOnTheScreen();
  });

  it('keeps the phone number screens and the leaderboard shut in the whole app too', async () => {
    setFirstVersion(false);
    for (const url of [
      '/sign-in/phone',
      '/sign-in/code',
      '/profile/delete/code',
      '/leaderboard',
      '/leaderboard?show=challenges',
      '/leaderboard/seasons',
      '/leaderboard/challenge/x1',
      '/leaderboard/result/2026-11',
    ]) {
      const view = await renderRouter(stubApp, { initialUrl: url });
      await waitFor(() => expect(view.getPathname()).toBe('/explore'));
      await screen.unmount();
    }
  });

  it.each(Object.values(NOTICES))('opens what a notification is about: $screen', async (target) => {
    const href = noticeHref(target)!;
    const view = await renderRouter(stubApp, { initialUrl: href });
    const lands = LANDS[target.screen];
    const path = lands === '(tabs)/explore/index' ? '/explore' : href.split('?')[0];
    await waitFor(() => expect(view.getPathname()).toBe(path));
    // The screen itself: an address nothing answers to keeps its path as well.
    expect(screen.getByText(`Screen ${lands}`)).toBeOnTheScreen();
  });

  it('knows every kind of notification the server sends, and every screen it names', () => {
    expect([...new Set(SERVER_KINDS)].sort()).toEqual(Object.keys(NOTICE_LOOK).sort());
    expect([...new Set(SERVER_SCREENS)].sort()).toEqual(Object.keys(NOTICES).sort());
  });
});

describe('tabs', () => {
  const tabs = () => screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel);

  const FOUR = ['Home', 'Explore', 'Communities', 'Hangouts'];

  it('has the same four with the switch on and off, and no bar on the wallet', async () => {
    const view = await renderRouter(stubApp, { initialUrl: '/home' });
    for (const on of [true, false]) {
      await act(async () => {
        setFirstVersion(on);
        router.navigate('/home');
      });
      expect(tabs()).toEqual(FOUR);
      for (const name of FOUR.slice(1)) {
        await fireEvent.press(screen.getByRole('tab', { name }));
        expect(view.getPathname()).toBe(`/${name.toLowerCase()}`);
        expect(tabs()).toEqual(FOUR);
      }
      await act(async () => router.navigate('/wallet'));
      expect(screen.queryByTestId('tab-bar')).toBeNull();
    }
  });
});

describe('Home', () => {
  it('shows one thing first and her cards, with the ticket, its dot and the bell', async () => {
    await openBoard('7.1 Home, a returning customer');
    const view = await renderRouter(realApp, { initialUrl: '/home' });
    const ticket = await screen.findByRole('button', { name: 'Wallet, reward ready' });
    expect(screen.getByTestId('ticket-dot')).toBeOnTheScreen();
    expect(await screen.findByTestId('home-first-friend')).toBeOnTheScreen();
    expect(screen.getAllByTestId('home-card').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /^Notifications/ })).toBeOnTheScreen();
    expect(screen.queryByTestId('home-season')).toBeNull();
    expect(screen.queryByTestId('home-challenge')).toBeNull();
    await fireEvent.press(ticket);
    expect(view.getPathname()).toBe('/wallet');
    expect(await screen.findAllByTestId('wallet-card')).not.toHaveLength(0);
    expect(screen.queryByTestId('wallet-leaderboard')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Notifications' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(view.getPathname()).toBe('/home');
  });

  it('opens the wallet from another tab, and Back goes there again', async () => {
    await openBoard('7.1 Home, a returning customer');
    const view = await renderRouter(realApp, { initialUrl: '/hangouts' });
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeOnTheScreen();
    await fireEvent.press(await screen.findByTestId('top-ticket'));
    expect(view.getPathname()).toBe('/wallet');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(view.getPathname()).toBe('/hangouts');
    // The wallet has read the reward by now.
    expect(await screen.findByTestId('top-ticket-dot')).toBeOnTheScreen();
  });

  it('has no dot with no reward ready, and says what will show when there is nothing', async () => {
    await openBoard('7.1 Home, a returning customer');
    const home = await dataSource().home();
    jest.spyOn(dataSource(), 'home').mockResolvedValue({
      ...home!,
      nearby: null,
      rewards: [],
      cards: [],
      event: null,
      challenge: null,
      challengeCount: 0,
      suggestion: null,
      season: null,
    });
    await renderRouter(realApp, { initialUrl: '/home' });
    expect(await screen.findByRole('button', { name: 'Wallet' })).toBeOnTheScreen();
    expect(screen.queryByTestId('ticket-dot')).toBeNull();
    expect(screen.getByTestId('home-will-show')).toBeOnTheScreen();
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

  it('opens the code from the card, with the switch on and off', async () => {
    await openBoard('7.1 Home, a returning customer');
    await setLocation({ kind: 'off' });
    const view = await renderRouter(realApp, { initialUrl: '/wallet/grove-coffee' });
    await fireEvent.press(await screen.findByTestId('card-check-in'));
    expect(view.getPathname()).toBe('/check-in');
    await act(async () => {
      setFirstVersion(false);
      router.back();
    });
    await fireEvent.press(await screen.findByTestId('card-check-in'));
    expect(view.getPathname()).toBe('/check-in');
  });
});
