// The kept copy on the screens, on the preview page's Slow connection: something at once, nothing in
// it that may have changed, and the answer in its place (owner's direction 2).
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import TabsLayout from '../src/app/(tabs)/_layout';
import Communities from '../src/app/(tabs)/communities';
import CommunityPage from '../src/app/(tabs)/communities/[id]';
import Home from '../src/app/(tabs)/home';
import ExploreLayout from '../src/app/(tabs)/explore/_layout';
import CafePage from '../src/app/(tabs)/explore/cafe/[id]';
import Leaderboard from '../src/app/(tabs)/leaderboard';
import Card from '../src/app/(tabs)/wallet/[cafe]/index';
import Reward from '../src/app/(tabs)/wallet/[cafe]/reward';
import WalletLayout from '../src/app/(tabs)/wallet/_layout';
import Wallet from '../src/app/(tabs)/wallet/index';
import { OUTLINE_AFTER_MS } from '../src/components/outlines/parts';
import { loadWorld, setConnection, simSource } from '../src/data/sim';
import { SLOW_ANSWER_MS } from '../src/data/sim/connection';
import type { Wallet as WalletData } from '../src/data/types';
import { AuthProvider } from '../src/lib/auth';

// The Leaderboard is hidden (lib/leaderboardShown): its kept code is checked as it shows.
jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));

const routes = {
  _layout: () => (
    <AuthProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </AuthProvider>
  ),
  '(tabs)/_layout': TabsLayout,
  '(tabs)/home': Home,
  '(tabs)/communities/index': Communities,
  '(tabs)/leaderboard': Leaderboard,
  '(tabs)/wallet/_layout': WalletLayout,
  '(tabs)/wallet/index': Wallet,
  '(tabs)/wallet/[cafe]/index': Card,
  '(tabs)/wallet/[cafe]/reward': Reward,
  '(tabs)/explore/_layout': ExploreLayout,
  '(tabs)/explore/cafe/[id]': CafePage,
  '(tabs)/communities/[id]/index': CommunityPage,
};

async function open(initialUrl: string) {
  const view = await renderRouter(routes, { initialUrl });
  await act(async () => jest.advanceTimersByTimeAsync(50));
  expect(view.getPathname()).toBe(initialUrl);
  return view;
}
/** The grey blocks: hidden from a screen reader, so asked for by name. */
const blocks = () => screen.queryAllByTestId('not-yet', { includeHiddenElements: true });
const answer = () => act(async () => jest.advanceTimersByTimeAsync(SLOW_ANSWER_MS + 100));

let wallet: WalletData;
/** A café where a reward waits. */
let ready: string;
beforeEach(async () => {
  await loadWorld();
  wallet = (await simSource.wallet())!;
  ready = wallet.cards.find((card) => card.rewards!.length > 0)!.brand.cafes[0]!.id;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

describe('over a kept copy', () => {
  beforeEach(() => setConnection('slow'));

  it('Home shows its cards at once, and the rewards once they are known', async () => {
    await open('/home');
    expect(screen.queryByTestId('outline')).toBeNull();
    expect(screen.getAllByTestId('home-card').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('saved-line')).toBeNull();
    expect(screen.queryByTestId('home-reward')).toBeNull();
    expect(screen.queryByText('Reward ready')).toBeNull();
    expect(blocks().length).toBeGreaterThan(0);
    await answer();
    expect(screen.getAllByTestId('home-reward').length).toBeGreaterThan(0);
    expect(blocks()).toHaveLength(0);
  });

  it('the wallet keeps its order, and the reward its row, saved until the answer says it is ready', async () => {
    const view = await open('/wallet');
    const names = () =>
      screen.getAllByTestId('wallet-card').map((card) => card.props.accessibilityLabel as string);
    const first = () =>
      screen.getByTestId('wallet-first-reward').props.accessibilityLabel as string;
    const before = names();
    expect(first()).toMatch(/, Saved, \d/);
    await fireEvent.press(screen.getAllByTestId('wallet-card')[0]!);
    expect(view.getPathname()).not.toContain('/reward');
    await view.unmount();
    await open('/wallet');
    await answer();
    expect(names()).toEqual(before);
    // In its last days that is until when it is kept.
    expect(first()).toMatch(/, Keep it until /);
    expect(first()).not.toMatch(/Saved/);
  });

  it('a reward opens from a copy, and its code cannot be asked for', async () => {
    const view = await open(`/wallet/${ready}/reward`);
    expect(screen.getByTestId('reward-state')).toHaveTextContent(/^Saved, /);
    expect(screen.getByTestId('redeem')).toBeDisabled();
    await answer();
    expect(view.getPathname()).toBe(`/wallet/${ready}/reward`);
    expect(screen.getByTestId('reward-state')).toHaveTextContent('Reward ready');
    expect(screen.getByTestId('redeem')).toBeEnabled();
  });

  it('the card says its reward is saved, and the café page nothing of it yet', async () => {
    const view = await open(`/wallet/${ready}`);
    expect(screen.getByTestId('card-detail')).toBeOnTheScreen();
    expect(screen.queryByTestId('no-rewards')).toBeNull();
    expect(screen.getByTestId('wallet-reward-state')).toHaveTextContent(/^Saved, /);
    await view.unmount();
    await open(`/explore/cafe/${ready}`);
    expect(screen.queryByText('Reward ready')).toBeNull();
    await answer();
    expect(screen.getByText('Reward ready')).toBeOnTheScreen();
  });

  it('the communities show no count of who goes, and no Going', async () => {
    await open('/communities');
    expect(screen.getByTestId('later-this-week')).toBeOnTheScreen();
    expect(screen.queryByText(/^\d+ going$|^\d+ of \d+$/)).toBeNull();
    await answer();
    expect(screen.getAllByText(/^\d+ going$|^\d+ of \d+$/).length).toBeGreaterThan(0);
  });

  it('the leaderboard shows its board at once', async () => {
    await open('/leaderboard');
    expect(screen.queryByTestId('outline')).toBeNull();
    expect(screen.getByTestId('leaderboard-people')).toBeOnTheScreen();
  });
});

describe('with nothing kept', () => {
  beforeEach(() => setConnection('slowFirst'));

  it.each(['/home', '/communities', '/leaderboard', '/wallet', `/explore/cafe/grove-coffee`])(
    '%s is a grey outline that says it is loading, then the screen',
    async (url) => {
      await open(url);
      // Nothing yet for a quick answer; then its own outline.
      expect(screen.queryByTestId(/^outline-/)).toBeNull();
      await act(async () => jest.advanceTimersByTimeAsync(OUTLINE_AFTER_MS));
      expect(screen.getAllByTestId(/^outline-/).length).toBeGreaterThan(0);
      const outline = screen.getByTestId('outline');
      expect(outline.props.accessibilityLabel).toMatch(/^Loading/);
      expect(outline.props.accessibilityState).toEqual({ busy: true });
      await answer();
      expect(screen.queryByTestId('outline')).toBeNull();
    },
  );
});
