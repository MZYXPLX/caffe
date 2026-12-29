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
import { currentWorld } from '../src/data/sim';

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
};

const noTabs = () => expect(screen.queryByTestId('tab-bar')).toBeNull();
const settle = () => act(async () => {});

describe('Wallet in the app', () => {
  it('opens a card over the list, with no tab bar, and goes back to it', async () => {
    const view = await renderRouter(app, { initialUrl: '/wallet' });
    await settle();
    await fireEvent.press(screen.getByRole('button', { name: /^Grove Coffee, Gulberg III,/ }));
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
    await fireEvent.press(screen.getByRole('button', { name: /^Lantern, Gulberg III and/ }));
    await settle();
    expect(view.getPathname()).toBe('/wallet/lantern/reward');
    expect(screen.getByText('1 reward ready')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Redeem free drink' }));
    await settle();
    expect(view.getPathname()).toBe('/redeem');
    const reward = currentWorld()!.loyalty.rewards.find((r) => r.brandId === 'lantern')!.id;
    expect(view.getSearchParams()).toMatchObject({ cafe: 'lantern', reward });
    expect(screen.getByText('Redeem at any Lantern café')).toBeOnTheScreen();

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

  it('opens Google Maps from the card, and stays on the card', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const view = await renderRouter(app, { initialUrl: '/wallet/grove-coffee' });
    await settle();
    await fireEvent.press(screen.getByTestId('card-route'));
    await settle();
    expect(openURL).toHaveBeenCalledWith(expect.stringContaining('travelmode=walking'));
    expect(view.getPathname()).toBe('/wallet/grove-coffee');
    noTabs();
  });
});
