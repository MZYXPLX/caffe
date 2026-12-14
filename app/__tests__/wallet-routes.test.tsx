// S1 step 7: Wallet in the real router. A card opens its page inside the Wallet tab, with the
// list kept under it; a reward opens its page, and its code opens over the whole screen. The café
// page's "Open my card" and a card's "Route to Grove" cross between the tabs.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import TabsLayout from '../src/app/(tabs)/_layout';
import Communities from '../src/app/(tabs)/communities';
import Explore from '../src/app/(tabs)/explore';
import ExploreLayout from '../src/app/(tabs)/explore/_layout';
import CafePage from '../src/app/(tabs)/explore/cafe/[id]';
import Leaderboard from '../src/app/(tabs)/leaderboard';
import Reward from '../src/app/(tabs)/wallet/[cafe]/reward';
import Card from '../src/app/(tabs)/wallet/[cafe]/index';
import WalletLayout from '../src/app/(tabs)/wallet/_layout';
import Wallet from '../src/app/(tabs)/wallet/index';
import Redeem from '../src/app/redeem';

// A dev build, so the wallet and Explore have their invented cards and cafés.
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));

const app = {
  _layout: () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': () => <Text>Home screen</Text>,
  '(tabs)/explore/_layout': ExploreLayout,
  '(tabs)/explore/index': Explore,
  '(tabs)/explore/cafe/[id]': CafePage,
  '(tabs)/communities': Communities,
  '(tabs)/wallet/_layout': WalletLayout,
  '(tabs)/wallet/index': Wallet,
  '(tabs)/wallet/[cafe]/index': Card,
  '(tabs)/wallet/[cafe]/reward': Reward,
  '(tabs)/leaderboard': Leaderboard,
  redeem: Redeem,
};

const tab = (name: string) => screen.getByRole('tab', { name });
const settle = () => act(async () => {});

describe('Wallet in the app', () => {
  it('opens a card inside the Wallet tab and goes back to the list', async () => {
    const view = await renderRouter(app, { initialUrl: '/wallet' });
    await settle();
    await fireEvent.press(screen.getByRole('button', { name: /^Grove Coffee, Gulberg III,/ }));
    await settle();
    expect(view.getPathname()).toBe('/wallet/grove-coffee');
    expect(screen.getByText('Grove Coffee card')).toBeOnTheScreen();
    expect(tab('Wallet')).toBeSelected();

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
    expect(view.getSearchParams()).toMatchObject({ cafe: 'lantern', reward: 'lantern-4-reward-1' });
    expect(screen.getByText('Redeem at any Lantern café')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('keep-reward'));
    await settle();
    expect(view.getPathname()).toBe('/wallet/lantern/reward');
  });

  it('opens the card from the café page’s "Open my card", in the Wallet tab', async () => {
    const view = await renderRouter(app, { initialUrl: '/explore/cafe/grove-coffee' });
    await settle();
    await fireEvent.press(screen.getByRole('button', { name: 'Open my card' }));
    await settle();
    expect(view.getPathname()).toBe('/wallet/grove-coffee');
    expect(screen.getByText('Grove Coffee card')).toBeOnTheScreen();
    expect(tab('Wallet')).toBeSelected();
  });

  it('routes to the café on Explore from the card', async () => {
    const view = await renderRouter(app, { initialUrl: '/wallet/grove-coffee' });
    await settle();
    await fireEvent.press(screen.getByTestId('card-route'));
    await settle();
    expect(view.getPathname()).toBe('/explore');
    expect(tab('Explore')).toBeSelected();
    await fireEvent(screen.getByTestId('map-area'), 'layout', {
      nativeEvent: { layout: { width: 360, height: 560 } },
    });
    await settle();
    expect(screen.getByTestId('route-card')).toBeOnTheScreen();
  });
});
