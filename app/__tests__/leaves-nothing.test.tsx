// Signing out leaves nothing of the last person on this phone's screens, in the real router with the app's own tabs.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { router, Stack, useNavigationContainerRef, type Href } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import * as TabsLayout from '../src/app/(tabs)/_layout';
import Explore from '../src/app/(tabs)/explore';
import * as ExploreLayout from '../src/app/(tabs)/explore/_layout';
import CafeList from '../src/app/(tabs)/explore/list';
import { AuthProvider } from '../src/lib/auth';
import { openCafeOnMap } from '../src/lib/openCafeOnMap';
import { keepPicked, pickedPhoto } from '../src/lib/pickPhoto';
import { startAt, useStarting } from '../src/lib/startingHangout';
import { afterVerify, useVerifyGate } from '../src/lib/verify/gate';
import { playAsCustomer, simSignOut } from '../src/data/sim';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.setTimeout(60_000);

let container: ReturnType<typeof useNavigationContainerRef>;
const mockThen = jest.fn();
function Kept() {
  const gate = useVerifyGate();
  const starting = useStarting('lantern');
  return (
    <>
      <Text>{`Starting ${starting === null ? 'nothing' : 'a hangout'}`}</Text>
      <Text onPress={() => gate.open(mockThen)}>Join</Text>
    </>
  );
}
const Pages = () => <Stack screenOptions={{ headerShown: false }} />;
const app = {
  _layout: function Root() {
    container = useNavigationContainerRef();
    return (
      <AuthProvider>
        <Pages />
      </AuthProvider>
    );
  },
  '(tabs)/_layout': TabsLayout,
  '(tabs)/home': () => <Text>Home screen</Text>,
  '(tabs)/explore/_layout': ExploreLayout,
  '(tabs)/explore/index': Explore,
  '(tabs)/explore/list': CafeList,
  '(tabs)/communities/_layout': Pages,
  '(tabs)/communities/index': () => <Text>All communities</Text>,
  '(tabs)/communities/[id]': () => <Text>One community</Text>,
  verify: () => <Text>Verify</Text>,
  deleted: Kept,
};

type Node = { name: string; state?: { routes: Node[] } };
const open = (
  routes = (container.getRootState() as unknown as { routes: Node[] }).routes,
): string[] => routes.flatMap((r) => (r.state ? open(r.state.routes) : [r.name]));
const settle = () => act(async () => {});
const go = async (move: () => void) => {
  await act(async () => move());
  await settle();
};
const map = async () => {
  if (screen.queryByTestId('scroll-map')) return;
  await fireEvent(screen.getByTestId('map-area'), 'layout', {
    nativeEvent: { layout: { width: 390, height: 560 } },
  });
  await settle();
};
const start = async () => {
  await openBoard('5.1 Explore, the map');
  await renderRouter(app, { initialUrl: '/explore' });
  await settle();
};

test('the sheet, the filter, the search and the pages of the other tabs go with the person', async () => {
  await start();
  await go(() => router.navigate('/communities' as Href));
  await go(() => router.push('/communities/night-shift' as Href));
  await go(() => router.navigate('/explore' as Href));
  await map();
  await fireEvent.press(screen.getByRole('button', { name: /^My cards/ }));
  expect(screen.getByRole('button', { name: /^My cards/, selected: true })).toBeTruthy();
  await go(() => openCafeOnMap(router, 'lantern'));
  await map();
  expect(screen.getByTestId('cafe-sheet')).toBeTruthy();
  expect(open()).toContain('[id]');

  await go(() => void simSignOut());
  await map();
  expect(screen.queryByTestId('cafe-sheet')).toBeNull();
  expect(screen.getByTestId('explore')).toBeTruthy();
  expect(open()).not.toContain('[id]');
  expect(screen.queryByRole('button', { name: /^My cards/, selected: true })).toBeNull();
  // The app goes on as ever, from there and from a link.
  await go(() => router.navigate('/communities' as Href));
  expect(screen.getByText('All communities')).toBeTruthy();
  expect(screen.queryByText('One community')).toBeNull();
  await go(() => router.navigate('/deleted' as Href));
  await go(() => router.navigate('/explore' as Href));
  expect(screen.getByTestId('explore')).toBeTruthy();
});

test('somebody else at once, as when the phone plays another person, too', async () => {
  await start();
  await go(() => openCafeOnMap(router, 'lantern'));
  await map();
  await go(() => void playAsCustomer('hira'));
  await map();
  expect(screen.queryByTestId('cafe-sheet')).toBeNull();
});

test('a page over the tabs stays, and what was kept between screens is gone', async () => {
  await start();
  await go(() => router.push('/deleted' as Href));
  await go(() => {
    startAt('lantern');
    keepPicked({ uri: 'file:///hers.jpg', width: 10, height: 10 });
  });
  await fireEvent.press(screen.getByText('Join'));
  await settle();
  await go(() => router.back());
  expect(screen.getByText('Starting a hangout')).toBeTruthy();

  await go(() => void simSignOut());
  expect(screen.getByText('Starting nothing')).toBeTruthy();
  expect(pickedPhoto()).toBeNull();
  // The next person is verified: what the one before wanted to join is not theirs.
  afterVerify(true);
  expect(mockThen).not.toHaveBeenCalled();
});

test('the same person, or nobody before them, changes nothing', async () => {
  await start();
  await go(() => openCafeOnMap(router, 'lantern'));
  await map();
  await go(() => void simSignOut());
  await go(() => openCafeOnMap(router, 'lantern'));
  await map();
  expect(screen.getByTestId('cafe-sheet')).toBeTruthy();
  // Signing in from a café leads back to it.
  await go(() => void playAsCustomer('hira'));
  expect(screen.getByTestId('cafe-sheet')).toBeTruthy();
});
