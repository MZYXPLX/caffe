// Page 18 in the simulated world, driven by the preview page's Connection switch: what each screen
// shows with no internet, with the server down and while it loads, and what comes back.
import { act, fireEvent, screen } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { router, Stack, type Href } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { AppState, Dimensions, Linking } from 'react-native';

import TabsLayout from '../src/app/(tabs)/_layout';
import Communities from '../src/app/(tabs)/communities';
import CommunitiesLayout from '../src/app/(tabs)/communities/_layout';
import Hangouts from '../src/app/(tabs)/hangouts';
import Home from '../src/app/(tabs)/home';
import Explore from '../src/app/(tabs)/explore';
import ExploreLayout from '../src/app/(tabs)/explore/_layout';
import CafePage from '../src/app/(tabs)/explore/cafe/[id]';
import List from '../src/app/(tabs)/explore/list';
import Leaderboard from '../src/app/(tabs)/leaderboard';
import Card from '../src/app/(tabs)/wallet/[cafe]/index';
import WalletLayout from '../src/app/(tabs)/wallet/_layout';
import Wallet from '../src/app/(tabs)/wallet/index';
import AskLocation from '../src/app/ask-location';
import CheckIn from '../src/app/check-in';
import EventPage from '../src/app/communities/event/[id]';
import WriteReview from '../src/app/write-review/[id]';
import { UpdateGate } from '../src/components/states/UpdateGate';
import { gateRootScreen } from '../src/components/FirstVersionGate';
import { SLOW_MS } from '../src/data/useData';
import {
  loadWorld,
  playSignedOut,
  setConnection,
  setLocation,
  setOldVersion,
  simSource,
} from '../src/data/sim';
import { AuthProvider } from '../src/lib/auth';
import { NOT_SENT } from '../src/lib/connection';
import { CounterProvider } from '../src/lib/counterMode';
import { isOlder } from '../src/lib/updateNeeded';

// The Leaderboard is hidden (lib/leaderboardShown): its kept code is checked as it shows.
jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
// The version comes from the installed app.
jest.mock('expo-constants', () => {
  const actual = jest.requireActual('expo-constants');
  const expoConfig = { ...actual.default.expoConfig, version: '1.0.0' };
  return {
    ...actual,
    __esModule: true,
    default: Object.create(actual.default, { expoConfig: { value: expoConfig } }),
  };
});

const app = {
  _layout: () => (
    <AuthProvider>
      <CounterProvider>
        <Stack screenLayout={gateRootScreen} screenOptions={{ headerShown: false }} />
        <UpdateGate />
      </CounterProvider>
    </AuthProvider>
  ),
  '(tabs)/_layout': TabsLayout,
  '(tabs)/home': Home,
  '(tabs)/hangouts': Hangouts,
  '(tabs)/explore/_layout': ExploreLayout,
  '(tabs)/explore/index': Explore,
  '(tabs)/explore/list': List,
  '(tabs)/explore/cafe/[id]': CafePage,
  '(tabs)/communities/_layout': CommunitiesLayout,
  '(tabs)/communities/index': Communities,
  '(tabs)/wallet/_layout': WalletLayout,
  '(tabs)/wallet/index': Wallet,
  '(tabs)/wallet/[cafe]/index': Card,
  '(tabs)/leaderboard': Leaderboard,
  'communities/event/[id]': EventPage,
  'write-review/[id]': WriteReview,
  'ask-location': AskLocation,
  'check-in': CheckIn,
};

const settle = () => act(async () => {});
async function open(initialUrl: string) {
  const view = await renderRouter(app, { initialUrl });
  await settle();
  await settle();
  return view;
}
const connection = (to: Parameters<typeof setConnection>[0]) => act(() => setConnection(to));

beforeEach(async () => {
  await loadWorld();
});

describe('no internet, with something saved (18.4)', () => {
  it.each([
    ['/home', 'Home'],
    ['/explore', 'the map'],
    ['/wallet', 'your cards'],
    ['/communities', 'communities'],
    ['/hangouts', 'hangouts'],
    ['/leaderboard', 'the leaderboard'],
  ])('says on %s how old it is', async (url, what) => {
    await setConnection('offline');
    await open(url);
    expect(screen.getByTestId('saved-line')).toHaveAccessibleName(
      new RegExp(`^No internet\\. Showing ${what} as of \\d+(:\\d\\d)? (am|pm)\\.$`),
    );
  });

  it('keeps what is on screen as the internet goes, and takes the line away as it comes back', async () => {
    await open('/wallet');
    expect(screen.queryByTestId('saved-line')).toBeNull();
    const cards = screen.getAllByTestId('wallet-card').length;
    await connection('offline');
    expect(screen.getAllByTestId('wallet-card')).toHaveLength(cards);
    expect(screen.getByTestId('saved-line')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Show my card' })).toBeOnTheScreen();
    await connection('online');
    expect(screen.queryByTestId('saved-line')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show my card' })).toBeNull();
  });

  it('says so under a page that draws no line of its own', async () => {
    await open('/explore/cafe/grove-coffee');
    await connection('offline');
    expect(screen.getByTestId('saved-line')).toHaveAccessibleName(/Showing this page as of/);
  });

  it('says the server did not answer when the internet is there', async () => {
    await open('/wallet');
    await connection('down');
    await act(() => setLocation({ kind: 'away' }));
    expect(screen.getByTestId('saved-line')).toHaveAccessibleName(/^Could not update\./);
  });
});

describe('nothing to show (18.6, 18.9)', () => {
  it.each([
    '/home',
    '/explore',
    '/explore/list',
    '/wallet',
    '/wallet/grove-coffee',
    '/communities',
    '/hangouts',
    '/leaderboard',
    '/explore/cafe/grove-coffee',
    '/write-review/grove-coffee',
  ])('%s says it is offline, offers the code, and loads by itself later', async (url) => {
    await setConnection('nothingSaved');
    await open(url);
    expect(screen.getByText('You are offline')).toBeOnTheScreen();
    expect(screen.getAllByText(/Your card works without it\.$/)).toHaveLength(1);
    expect(screen.getByTestId('my-code')).toBeOnTheScreen();
    await connection('online');
    expect(screen.queryByText('You are offline')).toBeNull();
  });

  it('is a first start with no internet for somebody who is not signed in: no card to show', async () => {
    await playSignedOut();
    await setConnection('nothingSaved');
    await open('/explore');
    expect(screen.getByText('The map needs the internet the first time.')).toBeOnTheScreen();
    expect(screen.queryByTestId('my-code')).toBeNull();
    // Nothing to filter, and the way to try again.
    expect(screen.queryByTestId('explore-filters')).toBeNull();
    expect(screen.getByTestId('try-again')).toBeOnTheScreen();
    await connection('online');
    expect(screen.queryByText('You are offline')).toBeNull();
    expect(screen.getByTestId('explore-filters')).toBeOnTheScreen();
  });

  it('stays where it is while the signal comes and goes', async () => {
    await setConnection('nothingSaved');
    await open('/home');
    for (const to of ['online', 'offline', 'online'] as const) await connection(to);
    expect(screen.queryByText('You are offline')).toBeNull();
    expect(screen.queryByTestId('saved-line')).toBeNull();
  });

  it('says it is our problem when the server is down, and tries again', async () => {
    await setConnection('down');
    await open('/wallet');
    expect(screen.getByText('This did not load')).toBeOnTheScreen();
    expect(
      screen.getByText('The problem is on our side. Your punches, rewards and XP are safe.'),
    ).toBeOnTheScreen();
    await connection('online');
    await fireEvent.press(screen.queryByTestId('try-again') ?? screen.getByTestId('wallet'));
    await settle();
    expect(screen.getAllByTestId('wallet-card').length).toBeGreaterThan(0);
  });

  it('stops waiting after 10 seconds, and still takes a late answer', async () => {
    jest.useFakeTimers();
    try {
      let answer = (_: null) => {};
      const read = jest
        .spyOn(simSource, 'wallet')
        .mockImplementation(() => new Promise((resolve) => (answer = resolve)));
      await open('/wallet');
      expect(screen.getByLabelText('Loading your punch cards')).toBeOnTheScreen();
      await act(async () => jest.advanceTimersByTimeAsync(SLOW_MS));
      expect(screen.getByText('This did not load')).toBeOnTheScreen();
      await act(async () => answer(null));
      expect(screen.queryByText('This did not load')).toBeNull();
      read.mockRestore();
    } finally {
      jest.useRealTimers();
    }
  });
});

it('shows the streets and "Finding cafés near you" while the map loads (18.8)', async () => {
  const read = jest.spyOn(simSource, 'explore').mockImplementation(() => new Promise(() => {}));
  await open('/explore');
  await fireEvent(screen.getByTestId('map-area'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 560 } },
  });
  expect(screen.getByText('Finding cafés near you')).toBeOnTheScreen();
  expect(await screen.findByTestId('outline-the-map')).toBeOnTheScreen();
  read.mockRestore();
});

it('search needs the internet, with the last list under it (8.8)', async () => {
  await open('/explore/list');
  const shown = screen.getAllByRole('button', { name: /Grove Coffee/ }).length;
  await connection('offline');
  await fireEvent.press(screen.getByRole('search'));
  await fireEvent.changeText(screen.getByTestId('search-field'), 'gr');
  await settle();
  expect(screen.getByText(/Search needs the internet\./)).toBeOnTheScreen();
  expect(screen.getAllByRole('button', { name: /Grove Coffee/ }).length).toBeGreaterThanOrEqual(
    Math.min(shown, 1),
  );
});

describe('the code with no internet (18.5)', () => {
  it.each(['/check-in?cafe=grove-coffee', '/check-in?own=1'])('%s shows it', async (url) => {
    await setConnection('nothingSaved');
    await open(url);
    expect(screen.getByTestId('pass-qr')).toBeOnTheScreen();
    expect(screen.getByTestId('pass-offline')).toHaveAccessibleName(
      'No connection. This still works.',
    );
  });

  it('opens from a screen with nothing saved', async () => {
    await setConnection('nothingSaved');
    const view = await open('/home');
    await fireEvent.press(screen.getByTestId('my-code'));
    await settle();
    expect(view.getPathname()).toBe('/check-in');
    expect(screen.getByText('Show this to the barista')).toBeOnTheScreen();
    expect(screen.getByTestId('pass-qr')).toBeOnTheScreen();
  });
});

describe('changes with no internet', () => {
  it('says at once that an RSVP was not sent', async () => {
    const tab = await simSource.communities.tab();
    const event = [...tab!.week].find((e) => e.mine === null) ?? tab!.week[0]!;
    await open(`/communities/event/${event.id}`);
    await connection('offline');
    await fireEvent.press(screen.getByTestId('event-button'));
    await settle();
    expect(screen.getByText(NOT_SENT)).toBeOnTheScreen();
    expect((await loadWorld()).settings.connection).toBe('offline');
  });

  it('keeps a review that could not post, and starts from it next time (8.11)', async () => {
    const { cafes } = (await simSource.explore())!;
    let url = '';
    for (const { id } of cafes) {
      const draft = await simSource.reviews.reviewDraft(id);
      if (draft?.access.kind === 'open') url = `/write-review/${id}`;
    }
    const view = await open(url);
    await fireEvent.press(screen.getByTestId('overall-star-4'));
    await fireEvent.changeText(screen.getByTestId('review-text'), 'Quiet in the mornings.');
    await connection('offline');
    await fireEvent.press(screen.getByTestId('review-post'));
    const accept = screen.queryByTestId('review-terms-accept');
    if (accept) await fireEvent.press(accept);
    await settle();
    await settle();
    expect(
      screen.getByText('No internet. Your review stays on this phone until you can post it.'),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Quiet in the mornings.')).toBeOnTheScreen();
    await view.unmount();
    await connection('online');
    await open(url);
    expect(screen.getByDisplayValue('Quiet in the mornings.')).toBeOnTheScreen();
  });
});

describe('location (18.1, 18.2)', () => {
  const phone = (permission: object) =>
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission as never);
  const never = { status: 'undetermined', granted: false, canAskAgain: true };

  it('asks with our own screen the first time Explore opens, and once', async () => {
    phone(never);
    await setLocation({ kind: 'phone' });
    const view = await open('/explore');
    expect(view.getPathname()).toBe('/ask-location');
    expect(screen.getByText('See the cafés closest to you')).toBeOnTheScreen();
    expect(screen.getByText('Where your phone is stays on your phone.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    await settle();
    expect(view.getPathname()).toBe('/explore');
    expect(screen.getByTestId('location-off')).toBeOnTheScreen();
    await view.unmount();
    expect((await open('/explore')).getPathname()).toBe('/explore');
  });

  it('says where the setting is once the phone no longer asks, and leaves when it is on', async () => {
    const listen = jest.mocked(AppState.addEventListener).mockClear();
    const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    phone({ status: 'denied', granted: false, canAskAgain: false });
    await setLocation({ kind: 'phone' });
    const view = await open('/explore');
    await fireEvent.press(screen.getByRole('button', { name: 'Turn on' }));
    await settle();
    expect(screen.getByText('Location is off for Commotion')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Open settings' }));
    expect(settings).toHaveBeenCalledTimes(1);
    phone({ status: 'granted', granted: true, canAskAgain: true });
    await act(async () => listen.mock.calls.forEach(([, call]) => call('active' as never)));
    await settle();
    expect(view.getPathname()).toBe('/explore');
  });

  it('leaves what a link or a tapped push opened over it, also when it brings the app back', async () => {
    const listen = jest.mocked(AppState.addEventListener).mockClear();
    phone({ status: 'denied', granted: false, canAskAgain: false });
    await setLocation({ kind: 'phone' });
    const view = await open('/explore');
    await fireEvent.press(screen.getByRole('button', { name: 'Turn on' }));
    await settle();
    expect(view.getPathname()).toBe('/ask-location');
    phone({ status: 'granted', granted: true, canAskAgain: true });
    // Both at once, as on a phone: the app comes back, and the link opens its page.
    await act(async () => {
      listen.mock.calls.forEach(([, call]) => call('active' as never));
      router.push('/check-in?own=1' as Href);
    });
    await settle();
    expect(view.getPathname()).toBe('/check-in');
    // Under it is the map: the page that asked is gone.
    await act(async () => router.back());
    await settle();
    expect(view.getPathname()).toBe('/explore');
  });
});

describe('an old version (18.10)', () => {
  it('knows which version is older', () => {
    expect(isOlder('1.9.0', '1.10.0')).toBe(true);
    expect(isOlder('1.10.0', '1.10.0')).toBe(false);
    expect(isOlder('2.0', '1.10.0')).toBe(false);
  });

  it('covers the app, but not without internet', async () => {
    await open('/wallet');
    await act(() => setOldVersion(true));
    expect(screen.getByText('Update Commotion to carry on')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Update on the App Store' })).toBeOnTheScreen();
    await connection('offline');
    expect(screen.queryByText('Update Commotion to carry on')).toBeNull();
  });
});

describe('360px wide with the largest text', () => {
  const window = { width: 360, height: 640, scale: 2, fontScale: 2 };
  let size: jest.SpyInstance;
  beforeEach(() => {
    size = jest.spyOn(Dimensions, 'get').mockReturnValue(window);
  });
  afterEach(() => size.mockRestore());

  it.each(['/home', '/explore', '/wallet', '/communities', '/leaderboard'])(
    'keeps every word and button of %s with nothing saved',
    async (url) => {
      await setConnection('nothingSaved');
      await open(url);
      for (const text of ['You are offline', 'Try again', 'Show my card']) {
        expect(screen.getByText(text).props.numberOfLines).toBeUndefined();
      }
    },
  );

  it.each(['/ask-location', '/ask-location?blocked=1', '/check-in?own=1'])(
    'scrolls %s',
    async (url) => {
      await setConnection('nothingSaved');
      await open(url);
      expect(JSON.stringify(screen.toJSON())).toContain('RCTScrollView');
    },
  );
});
