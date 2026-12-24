// An iPhone's swipe from the left edge does what the back arrow does, also where the navigator has no
// swipe of its own: a page a tab opens with nothing under it. Tests run as an iPhone.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack, useRouter, type Href } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';

import TabsLayout from '../src/app/(tabs)/_layout';
import WalletLayout from '../src/app/(tabs)/wallet/_layout';
import Card from '../src/app/(tabs)/wallet/[cafe]/index';
import Wallet from '../src/app/(tabs)/wallet/index';
import { gateRootScreen } from '../src/components/FirstVersionGate';
import { useSwipeStep } from '../src/components/SwipeBack';

// A dev build, so the wallet has its invented cards.
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));

function Home() {
  const router = useRouter();
  return (
    <>
      <Text>Home screen</Text>
      <Text onPress={() => router.push('/wallet/grove-coffee' as Href)}>A card</Text>
      <Text onPress={() => router.push('/steps' as Href)}>Steps</Text>
    </>
  );
}

let mockStep: Parameters<typeof useSwipeStep>[0] = null;
function Steps() {
  useSwipeStep(mockStep);
  return <Text>Steps screen</Text>;
}

const app = {
  _layout: () => <Stack screenLayout={gateRootScreen} screenOptions={{ headerShown: false }} />,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': Home,
  '(tabs)/explore': () => <Text>Explore screen</Text>,
  '(tabs)/communities': () => <Text>Communities screen</Text>,
  '(tabs)/hangouts': () => <Text>Hangouts screen</Text>,
  '(tabs)/leaderboard/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/leaderboard/index': () => <Text>Leaderboard screen</Text>,
  '(tabs)/wallet/_layout': WalletLayout,
  '(tabs)/wallet/index': Wallet,
  '(tabs)/wallet/[cafe]/index': Card,
  steps: Steps,
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

/** Long enough for a page to slide away, or back into its place. */
const settle = () => act(async () => jest.advanceTimersByTimeAsync(1500));
async function swipe(page: string, translationX: number, velocityX = 0) {
  const pan = createGestureController(`swipe-back ${page}`);
  await act(async () => {
    pan.begin({ translationX: 0, velocityX: 0 });
    pan.activate({ translationX: 0, velocityX: 0 });
    pan.update({ translationX, velocityX });
    pan.end({ translationX, velocityX });
  });
  await settle();
}

it('leaves Wallet for the screen its ticket was on, after a long swipe or a flick', async () => {
  const view = await renderRouter(app, { initialUrl: '/wallet?from=/leaderboard' });
  await settle();
  await swipe('index', 60);
  expect(view.getPathname()).toBe('/wallet');
  await swipe('index', 400);
  expect(view.getPathname()).toBe('/leaderboard');
});

it('leaves a card opened from Home for Home', async () => {
  const view = await renderRouter(app, { initialUrl: '/' });
  await settle();
  await fireEvent.press(screen.getByText('A card'));
  await settle();
  expect(view.getPathname()).toBe('/wallet/grove-coffee');
  await swipe('[cafe]/index', 60, 900);
  expect(view.getPathname()).toBe('/');
});

it('goes one step back inside a page, not out of it', async () => {
  const back = jest.fn();
  mockStep = back;
  const view = await renderRouter(app, { initialUrl: '/steps' });
  await settle();
  await swipe('steps', 400);
  expect(back).toHaveBeenCalledTimes(1);
  expect(view.getPathname()).toBe('/steps');
});

it('stays on a page that must not be left', async () => {
  mockStep = 'none';
  const view = await renderRouter(app, { initialUrl: '/' });
  await settle();
  await fireEvent.press(screen.getByText('Steps'));
  await settle();
  await swipe('steps', 400);
  expect(view.getPathname()).toBe('/steps');
});
