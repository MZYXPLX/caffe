// The Leaderboard is hidden at the launch (lib/leaderboardShown): no screen, seen or spoken, says
// anything about XP, a season, a challenge or a person's or a community's rank, and none is left with a
// hole. After a scan is in leaderboard-hidden-scan.test, and that a link to a hidden screen goes to Home
// in first-version.test. The kept code is in leaderboard-kept.test and the tests of its own screens.
import { act, screen, waitFor } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import TabsLayout from '../src/app/(tabs)/_layout';
import CommunityScreen from '../src/app/(tabs)/communities/[id]';
import ExploreLayout from '../src/app/(tabs)/explore/_layout';
import CafePage from '../src/app/(tabs)/explore/cafe/[id]';
import Home from '../src/app/(tabs)/home';
import Wallet from '../src/app/(tabs)/wallet';
import CheckIn from '../src/app/check-in';
import SettingsScreen from '../src/app/communities/[id]/settings';
import EventScreen from '../src/app/communities/event/[id]';
import LinkScreen from '../src/app/l/[code]';
import Notifications from '../src/app/notifications';
import PersonScreen from '../src/app/person/[id]';
import Profile from '../src/app/profile';
import DeleteAccount from '../src/app/profile/delete';
import SignIns from '../src/app/profile/sign-ins';
import SharePunches from '../src/app/share-punches/[visit]';
import NameScreen from '../src/app/sign-in/name';
import { AnotherPhoneView } from '../src/components/account/AnotherPhoneView';
import { gateRootScreen } from '../src/components/FirstVersionGate';
import { SeasonResultOpener } from '../src/components/season/SeasonResultOpener';
import { TABS } from '../src/components/ui';
import { dataSource, type MapCafe, type Notice } from '../src/data';
import { BOARD_SECTIONS, skipToNextMonth } from '../src/data/sim';
import { GROVE } from '../src/data/sim/boards/kit';
import { AuthProvider } from '../src/lib/auth';
import { LEADERBOARD_SHOWN } from '../src/lib/firstVersion';
import { focusNote, hasDiamond, hutTone, spokenCafe } from '../src/lib/map/cafes';
import { wordsOnScreen } from '../testing/words';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
const mockPhone = { width: 360, height: 780, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));

const Pages = () => <Stack screenOptions={{ headerShown: false }} />;
const app = {
  _layout: () => (
    <AuthProvider>
      <Stack screenLayout={gateRootScreen} screenOptions={{ headerShown: false }} />
      <SeasonResultOpener />
    </AuthProvider>
  ),
  '(tabs)/_layout': TabsLayout,
  '(tabs)/home': Home,
  '(tabs)/explore/_layout': ExploreLayout,
  '(tabs)/explore/cafe/[id]': CafePage,
  '(tabs)/communities/_layout': Pages,
  '(tabs)/communities/[id]/index': CommunityScreen,
  '(tabs)/hangouts': () => <Text>Hangouts screen</Text>,
  '(tabs)/leaderboard/_layout': Pages,
  '(tabs)/leaderboard/index': () => <Text>Leaderboard screen</Text>,
  '(tabs)/wallet/index': Wallet,
  'check-in': CheckIn,
  'communities/[id]/settings': SettingsScreen,
  'communities/event/[id]': EventScreen,
  'l/[code]': LinkScreen,
  'leaderboard/result/[id]': () => <Text>Result screen</Text>,
  notifications: Notifications,
  'person/[id]/index': PersonScreen,
  profile: Profile,
  'profile/delete/index': DeleteAccount,
  'profile/sign-ins': SignIns,
  'share-punches/[visit]': SharePunches,
  'sign-in/name': NameScreen,
};

const settle = (ms = 0) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

/** Opens a board of the preview page at its own address, with its parameters. */
async function open(label: string) {
  const board = await openBoard(label);
  const { params = {} } = board;
  // The board opens the café's page through the map; here it is opened by itself.
  const pathname = label.startsWith('8.6 ') ? `/explore/cafe/${GROVE}` : board.pathname;
  const rest: Record<string, string> = { ...params };
  const path = pathname.replace(/\[(\w+)\]/g, (_, key: string) => {
    const value = rest[key]!;
    delete rest[key];
    return encodeURIComponent(value);
  });
  const view = await renderRouter(app, { initialUrl: `${path}?${new URLSearchParams(rest)}` });
  await settle(1000);
  return view;
}

const HIDDEN = /\bXP\b|\bseasons?\b|challenge|leaderboard|community board|points/i;
const said = () => wordsOnScreen().filter((line) => HIDDEN.test(line));

beforeEach(() => {
  mockPhone.fontScale = 1;
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('is hidden', () => expect(LEADERBOARD_SHOWN).toBe(false));

describe.each([1, 2])('360 wide, text at %s', (fontScale) => {
  beforeEach(() => {
    mockPhone.fontScale = fontScale;
  });

  it.each([
    ['7.1 Home, a returning customer', 'home'],
    ['7.1 Home, checked in at a café', 'home-first-here'],
    ['7.35 Home, an ordinary evening', 'home-first-friend'],
    ['7.1 Home, not near a café', 'home'],
    ['7.2 Home, the first day', 'home'],
    ['7.1 Home, nobody signed in', 'home-signed-out'],
    ['7.3 Settings', 'toggle-show-name'],
    ['7.3 Settings, add another sign-in', ''],
    ['7.5 Delete account, what goes', 'delete-account'],
    ['7.8 Notifications', 'notifications'],
    ['7.12 Person page', 'page-photo'],
    ['8.6 Full café page', 'cafe-page'],
    ['9.1 Show my card', 'pass-adds'],
    ['10.8 Share punches', 'share-stays'],
    ['10.1 Wallet, all punch cards', 'wallet'],
    ['12.4 Community page: joined', 'community-page'],
    ['12.6 Event page', 'event-page'],
    ['12.10 Leave: are you sure', 'community-settings'],
    ['12.13 Event page: over', 'event-page'],
    ['12.13 Event page: over, not scanned', 'event-page'],
    ['6.8 One-time link, what it does', ''],
  ])('%s says nothing about it', async (label, testID) => {
    await open(label);
    if (testID) expect(screen.getByTestId(testID)).toBeOnTheScreen();
    expect(wordsOnScreen().length).toBeGreaterThan(5);
    expect(said()).toEqual([]);
  });

  it('says what a new person’s name is for, and what another phone keeps', async () => {
    await openBoard('7.1 Home, a returning customer');
    await renderRouter(app, { initialUrl: '/sign-in/name' });
    await settle();
    expect(said()).toEqual([]);
    await screen.unmount();
    await renderRouter({
      index: () => (
        <AuthProvider>
          <AnotherPhoneView next="/" onClose={() => {}} />
        </AuthProvider>
      ),
    });
    await settle();
    expect(screen.getByText(/Your cards and rewards stay as they are/)).toBeOnTheScreen();
    expect(said()).toEqual([]);
  });
});

describe('the tabs', () => {
  it('are four, and none is the Leaderboard', async () => {
    expect(TABS.map(({ label }) => label)).toEqual(['Home', 'Explore', 'Communities', 'Hangouts']);
    await open('7.1 Home, a returning customer');
    expect(screen.getAllByRole('tab')).toHaveLength(4);
  });
});

describe('a season that ends', () => {
  it('opens nothing by itself, and tells nobody', async () => {
    await openBoard('7.1 Home, a returning customer');
    await act(async () => void (await skipToNextMonth()));
    const view = await renderRouter(app, { initialUrl: '/home' });
    await settle(2000);
    expect(view.getPathname()).toBe('/home');
    expect(screen.queryByText('Result screen')).toBeNull();
    expect(said()).toEqual([]);
  });
});

describe('the list of notifications', () => {
  it('leaves out what the server kept about a challenge or a season', async () => {
    await openBoard('7.8 Notifications');
    const notice = (id: string, kind: Notice['kind'], title: string): Notice => ({
      id,
      kind,
      title,
      body: 'Words.',
      at: new Date(Date.now()).toISOString(),
      read: false,
      target: null,
      picture: null,
    });
    jest
      .spyOn(dataSource().account, 'notices')
      .mockResolvedValue([
        notice('1', 'challenge', 'Challenge complete'),
        notice('2', 'season', 'October is done'),
        notice('3', 'reward_ready', 'Your reward is ready at Grove Coffee'),
      ]);
    await renderRouter(app, { initialUrl: '/notifications' });
    await settle(1000);
    await waitFor(() => expect(screen.getByTestId('notice-3')).toBeOnTheScreen());
    expect(screen.getAllByTestId(/^notice-/)).toHaveLength(1);
  });
});

describe('the map', () => {
  it('shows a café a challenge still needs as any other café', async () => {
    await openBoard('5.1 Explore, the map');
    const cafes = (await dataSource().explore())!.cafes;
    const needed = cafes.filter((cafe) => cafe.challenge);
    expect(needed.length).toBeGreaterThan(0);
    const look = (cafe: MapCafe) => [
      hutTone(cafe),
      hasDiamond(cafe),
      spokenCafe(cafe, 600),
      focusNote(cafe),
    ];
    for (const cafe of needed) {
      expect(look(cafe)).toEqual(look({ ...cafe, challenge: false, challengeTitle: undefined }));
      expect(JSON.stringify(look(cafe))).not.toMatch(HIDDEN);
    }
  });
});

it('leaves the preview page without its boards', () => {
  // Page 11 is the ticket and the door now: what is left there has nothing of the Leaderboard.
  expect(BOARD_SECTIONS.filter(({ title }) => /leaderboard|challenge/i.test(title))).toEqual([]);
  const boards = BOARD_SECTIONS.flatMap((section) => section.boards);
  const named = boards.map(({ label }) => label).filter((label) => /^11\./.test(label));
  expect(named.filter((label) => /leaderboard|challenge|season|\bXP\b/i.test(label))).toEqual([]);
});
