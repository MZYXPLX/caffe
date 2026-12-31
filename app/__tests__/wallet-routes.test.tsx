// S1 step 7: Wallet in the real router, a page with no tab. A card opens its page over it, with the
// list kept under it; a reward opens its page, and its code opens over the whole screen. The café
// page's punch card crosses between the tabs; a card's Route opens Google Maps.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Linking, Text } from 'react-native';

import TabsLayout from '../src/app/(tabs)/_layout';
import Communities from '../src/app/(tabs)/communities';
import Explore from '../src/app/(tabs)/explore';
import ExploreLayout from '../src/app/(tabs)/explore/_layout';
import CafePage from '../src/app/(tabs)/explore/cafe/[id]';
import Hangouts from '../src/app/(tabs)/hangouts';
import Leaderboard from '../src/app/(tabs)/leaderboard';
import Reward from '../src/app/(tabs)/wallet/[cafe]/reward';
import Card from '../src/app/(tabs)/wallet/[cafe]/index';
import WalletLayout from '../src/app/(tabs)/wallet/_layout';
import Wallet from '../src/app/(tabs)/wallet/index';
import Redeem from '../src/app/redeem';
import { currentWorld, setLocation } from '../src/data/sim';
import { setConnection } from '../src/data/sim/connection';
import { updateWorld } from '../src/data/sim/store';
import { DAY_MS } from '../src/data/sim/time';
import type { SimReward } from '../src/data/sim/types';

// A dev build, so the wallet and Explore have their invented cards and cafés.
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));

const app = {
  _layout: () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/home': () => <Text>Home screen</Text>,
  '(tabs)/explore/_layout': ExploreLayout,
  '(tabs)/explore/index': Explore,
  '(tabs)/explore/cafe/[id]': CafePage,
  '(tabs)/communities': Communities,
  '(tabs)/hangouts': Hangouts,
  '(tabs)/wallet/_layout': WalletLayout,
  '(tabs)/wallet/index': Wallet,
  '(tabs)/wallet/[cafe]/index': Card,
  '(tabs)/wallet/[cafe]/reward': Reward,
  '(tabs)/leaderboard': Leaderboard,
  redeem: Redeem,
  'check-in': () => <Text>The code</Text>,
};

const noTabs = () => expect(screen.queryByTestId('tab-bar')).toBeNull();
const settle = () => act(async () => {});

describe('Wallet in the app', () => {
  it('opens a card over the list, with no tab bar, and goes back to it', async () => {
    const view = await renderRouter(app, { initialUrl: '/wallet' });
    await settle();
    await fireEvent.press(screen.getByRole('button', { name: /^Grove Coffee, 4 of 6/ }));
    await settle();
    expect(view.getPathname()).toBe('/wallet/grove-coffee');
    expect(screen.getByText('Grove Coffee card')).toBeOnTheScreen();
    noTabs();

    await fireEvent.press(screen.getByTestId('back-to-wallet'));
    await settle();
    expect(view.getPathname()).toBe('/wallet');
    expect(screen.queryByText('Grove Coffee card')).toBeNull();
  });

  it('opens a reward, then its code, and keeps the reward from "Not now"', async () => {
    const view = await renderRouter(app, { initialUrl: '/wallet' });
    await settle();
    await fireEvent.press(screen.getByRole('button', { name: /^1 free drink at Lantern, / }));
    await settle();
    expect(view.getPathname()).toBe('/wallet/lantern/reward');
    expect(screen.getByText('Reward ready')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Get my free drink' }));
    await settle();
    expect(view.getPathname()).toBe('/redeem');
    const reward = currentWorld()!.loyalty.rewards.find((r) => r.brandId === 'lantern')!.id;
    expect(view.getSearchParams()).toMatchObject({ cafe: 'lantern', reward });
    expect(screen.getByText('1 free drink at Lantern')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('keep-reward'));
    await settle();
    expect(view.getPathname()).toBe('/wallet/lantern/reward');
  });

  it('opens the card from the punch card on the café page', async () => {
    const view = await renderRouter(app, { initialUrl: '/explore/cafe/grove-coffee' });
    await settle();
    await fireEvent.press(
      screen.getByRole('button', { name: /^Your Grove punch card, .* Opens the card$/ }),
    );
    await settle();
    expect(view.getPathname()).toBe('/wallet/grove-coffee');
    expect(screen.getByText('Grove Coffee card')).toBeOnTheScreen();
    noTabs();
  });

  // 10.3 and 10.7. Home has no button for the code but while you are checked in (7.1), so without this
  // one its card leads somebody who stands in the café to a walk there.
  it('has the code on the card at the café, and the way there further off', async () => {
    const view = await renderRouter(app, { initialUrl: '/wallet/grove-coffee' });
    await settle();
    expect(screen.getByRole('button', { name: 'Show my card' })).toBeOnTheScreen();
    expect(screen.queryByTestId('card-route')).toBeNull();
    await act(async () => setLocation({ kind: 'away' }));
    await settle();
    expect(screen.getByTestId('card-route')).toBeOnTheScreen();
    expect(screen.queryByTestId('card-check-in')).toBeNull();
    await act(async () => setLocation({ kind: 'cafe', cafeId: 'grove-coffee' }));
    await settle();
    await fireEvent.press(screen.getByTestId('card-check-in'));
    await settle();
    expect(view.getPathname()).toBe('/check-in');
    expect(view.getSearchParams()).toMatchObject({ cafe: 'grove-coffee' });
  });

  it('opens Google Maps from the card, and stays on the card', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await setLocation({ kind: 'away' });
    const view = await renderRouter(app, { initialUrl: '/wallet/grove-coffee' });
    await settle();
    await fireEvent.press(screen.getByTestId('card-route'));
    await settle();
    expect(openURL).toHaveBeenCalledWith(expect.stringContaining('travelmode=walking'));
    expect(view.getPathname()).toBe('/wallet/grove-coffee');
    noTabs();
  });
});

describe('A reward that was tapped, by its id', () => {
  const at = (days: number) =>
    new Date(Date.now() + (currentWorld()?.clock.offsetMs ?? 0) + days * DAY_MS).toISOString();
  /** Ayesha's reward at Lantern as it is, with a second one beside it. */
  const second = (some: Partial<SimReward>) => {
    updateWorld(({ loyalty }) => {
      const first = loyalty.rewards.find((r) => r.brandId === 'lantern' && r.id !== 'second')!;
      const others = loyalty.rewards.filter((r) => r.id !== 'second');
      return {
        loyalty: { ...loyalty, rewards: [...others, { ...first, id: 'second', ...some }] },
      };
    });
  };
  const open = async (reward?: string) => {
    const view = await renderRouter(app, {
      initialUrl: `/wallet/lantern/reward${reward ? `?reward=${reward}` : ''}`,
    });
    await settle();
    return view;
  };

  it('hears that its code was scanned once the internet is back, with the code still up', async () => {
    const redeems = (redeem: boolean) =>
      updateWorld(({ settings }) => ({
        settings: { ...settings, counter: { ...settings.counter, redeem } },
      }));
    const wait = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
    await (await open()).unmount();
    redeems(false);
    second({ item: '1 slice of cake' });
    const view = await open('second');
    await fireEvent.press(screen.getByTestId('redeem'));
    await settle();
    expect(screen.getByTestId('redeem-card')).toBeOnTheScreen();
    await act(async () => setConnection('offline'));
    redeems(true);
    await wait(3000);
    expect(screen.getByTestId('redeem-card')).toBeOnTheScreen();
    await act(async () => setConnection('online'));
    await wait(3000);
    expect(screen.queryByTestId('redeem-card')).toBeNull();
    expect(screen.getByTestId('reward-used')).toBeOnTheScreen();
    await view.unmount();
  });

  it('shows the one that was tapped, and the one that ends first where none is named', async () => {
    await (await open()).unmount();
    second({ item: '1 slice of cake', expiresAt: at(80) });
    const view = await open('second');
    expect(screen.getByText('1 slice of cake\nat Lantern')).toBeOnTheScreen();
    await view.unmount();
    // A notice from before they said which.
    await open();
    expect(screen.getByText('1 free drink\nat Lantern')).toBeOnTheScreen();
  });

  it.each([
    ['was used', { redeemedAt: at(-3) }, /^Used \d+ [A-Z][a-z]{2}, \d/],
    ['has ended', { expiresAt: at(-1) }, 'Its 90 days are over'],
    ['was taken back', { voidedAt: at(-1) }, 'It is not on your card any more'],
  ])('says plainly that it %s, and shows no other in its place', async (_, some, words) => {
    await (await open()).unmount();
    second({ item: '1 slice of cake', ...some });
    const view = await open('second');
    expect(screen.getByTestId('reward-gone')).toHaveTextContent(words);
    expect(screen.queryByTestId('redeem')).toBeNull();
    await fireEvent.press(screen.getByTestId('reward-used-done'));
    await settle();
    expect(view.getPathname()).not.toContain('/reward');
  });
});
