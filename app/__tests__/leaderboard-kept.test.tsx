// The Leaderboard is hidden (lib/leaderboardShown). With it on, what other screens say about XP is back
// as it was built. Home, the check-in, the map and the Leaderboard's own screens have their own tests.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import TabsLayout from '../src/app/(tabs)/_layout';
import Wallet from '../src/app/(tabs)/wallet';
import EventScreen from '../src/app/communities/event/[id]';
import PersonScreen from '../src/app/person/[id]';
import Profile from '../src/app/profile';
import { lossLines } from '../src/app/profile/delete';
import SharePunches from '../src/app/share-punches/[visit]';
import { gateRootScreen } from '../src/components/FirstVersionGate';
import { TABS } from '../src/components/ui';
import { BOARD_SECTIONS, currentWorld } from '../src/data/sim';
import { AuthProvider } from '../src/lib/auth';
import { HIDDEN_SCREENS, inFirstVersion, setFirstVersion } from '../src/lib/firstVersion';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));

const Pages = () => <Stack screenOptions={{ headerShown: false }} />;
const app = {
  _layout: () => (
    <AuthProvider>
      <Stack screenLayout={gateRootScreen} screenOptions={{ headerShown: false }} />
    </AuthProvider>
  ),
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': () => <Text>Home screen</Text>,
  '(tabs)/leaderboard/_layout': Pages,
  '(tabs)/leaderboard/index': () => <Text>Leaderboard screen</Text>,
  '(tabs)/wallet/index': Wallet,
  'communities/event/[id]': EventScreen,
  'leaderboard/result/[id]': () => <Text>Result screen</Text>,
  'person/[id]/index': PersonScreen,
  profile: Profile,
  'share-punches/[visit]': SharePunches,
};

/** Opens a board of the preview page at its own address, with its parameters. */
async function open(label: string) {
  const { pathname, params = {} } = await openBoard(label);
  const path = pathname.replace(/\[(\w+)\]/g, (_, key: string) => encodeURIComponent(params[key]!));
  const view = await renderRouter(app, { initialUrl: `${path}?${new URLSearchParams(params)}` });
  await act(async () => {});
  return view;
}

afterEach(() => setFirstVersion(false));

it('has its tab, its screens and its boards', async () => {
  expect(TABS.map(({ label }) => label)).toEqual([
    'Home',
    'Explore',
    'Communities',
    'Hangouts',
    'Leaderboard',
  ]);
  setFirstVersion(true);
  expect(inFirstVersion('tabs', 'leaderboard')).toBe(true);
  expect(inFirstVersion('root', 'leaderboard/result/[id]')).toBe(true);
  expect(Object.keys(HIDDEN_SCREENS).join(' ')).not.toMatch(/leaderboard/);
  for (const [url, words] of [
    ['/leaderboard', 'Leaderboard screen'],
    ['/leaderboard/result/2026-11', 'Result screen'],
  ] as const) {
    await renderRouter(app, { initialUrl: url });
    expect(await screen.findByText(words)).toBeOnTheScreen();
    await screen.unmount();
  }
  const boards = BOARD_SECTIONS.flatMap((section) => section.boards);
  expect(boards.filter((board) => /^11\./.test(board.number)).length).toBeGreaterThan(5);
});

it('the wallet points to it for the XP, and the cards do not', async () => {
  const view = await open('10.1 Wallet, all punch cards');
  await fireEvent.press(await screen.findByTestId('wallet-leaderboard'));
  expect(view.getPathname()).toBe('/leaderboard');
});

it('a person page has the XP and the rank', async () => {
  await open('7.12 Person page');
  expect(await screen.findByLabelText('1,240 XP this season, rank: #31 in Lahore')).toBeTruthy();
});

it('an event that is over says what being there paid', async () => {
  await open('12.13 Event page: over');
  expect(await screen.findByText('+30 XP')).toBeOnTheScreen();
});

it('Profile can hide a person from it', async () => {
  await open('7.3 Profile and settings');
  await fireEvent.press(await screen.findByTestId('toggle-hide-boards'));
  await act(async () => {});
  const ayesha = currentWorld()!.auth.accounts.find((account) => account.id === 'ayesha')!;
  expect(ayesha.hiddenFromBoards).toBe(true);
  expect(screen.getByText(/punch cards, rewards and XP out of sight at once/)).toBeOnTheScreen();
});

it('sharing punches says the XP stays', async () => {
  await open('9.3 Share punches, choose friends');
  expect(await screen.findByTestId('share-xp')).toHaveTextContent(/XP from this order stays with/);
});

it('deleting an account names the XP and the rank', () => {
  const none = { cards: 0, punches: 0, rewards: { count: 0, cafe: null }, communities: 0 };
  const lines = lossLines({ ...none, xp: 1240, ranked: true, reviews: 0, events: 0 } as never);
  expect(lines[0]).toBe('1,240 XP and your season rank');
});
