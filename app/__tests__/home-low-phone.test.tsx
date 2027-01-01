// Home on a low phone with the largest text: what comes first is in view with what a tap on it does, over the
// tabs and without a scroll. The scene gives way for it, and the words stay whole.
import { act, render, screen } from '@testing-library/react-native';
import { View } from 'react-native';

import HomeScreen from '../src/app/(tabs)/home';
import { sceneAt, sceneOn } from '../src/components/home/HomeScene';
import { lahoreMoment } from '../src/lib/lahore';
import { space, tabBar } from '../src/theme';
import { find, layOut, type Box, type Json } from '../testing/layout';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/supabase', () => ({
  checkServer: jest.fn().mockResolvedValue('reachable'),
}));
jest.mock('../src/lib/auth', () => ({ useAuthIfAny: () => null }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ navigate: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));
/** The phone's own bars, as an Android phone of this size has them. */
const mockBars = { top: 24, bottom: 24, left: 0, right: 0 };
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context/jest/mock').default,
  useSafeAreaInsets: () => mockBars,
}));
const mockPhone = { width: 360, height: 640, scale: 2, fontScale: 2 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(lahoreMoment(2026, 9, 29, 20, 0)) });
});
afterEach(() => jest.useRealTimers());

const TABS = mockPhone.height - mockBars.bottom - tabBar.tabMinHeight - tabBar.paddingTop;
const below = (box: Box) => box.y + box.height;

/** Each thing that can come first, its board, and the last of its words. */
const FIRST = [
  ['7.36 Home, your event is tonight', 'home-first-event', 'Open my ticket'],
  ['7.36 Home, you are in', 'home-first-event', "You're in"],
  ['7.36 Home, an event you host', 'home-first-event', 'Open your event'],
  ['7.1 Home, not near a café', 'home-first-friend', /friend/],
  ['7.35 Home, an ordinary evening', 'home-first-friend', /walk/],
] as const;

it.each(FIRST)('%s', async (label, scene, last) => {
  await openBoard(label);
  await render(
    <View testID="page">
      <HomeScreen />
    </View>,
  );
  await act(async () => jest.advanceTimersByTimeAsync(400));
  const all = layOut(find(screen.toJSON() as unknown as Json, 'page')!, mockPhone);
  const box = all.find((b) => b.node.props.testID === scene)!;
  const texts = all
    .filter((b) => b.node.type === 'Text' && b.y >= box.y && below(b) <= below(box) + 1)
    .filter((b) => JSON.stringify(b.node.children).length > 4);
  const words = texts.at(-1)!;
  expect(JSON.stringify(words.node.children)).toMatch(last);
  expect(below(words)).toBeLessThanOrEqual(TABS);
  // The café stands between the top of the scene and the words.
  const at = sceneAt(360, sceneOn(640, 'out', true));
  expect(at.icon.top).toBeGreaterThan(at.mark.top);
  expect(at.mark.foot).toBeLessThan(at.mark.pole);
  expect(at.words).toBeGreaterThanOrEqual(at.icon.top + (at.icon.width * 118) / 112 - space[1]);
});

it('gives way only there', () => {
  expect(sceneOn(640, 'out')).toBe('out');
  expect(sceneOn(844, 'out', true)).toBe('out');
  expect(sceneOn(640, 'out', true)).toBe('outLow');
});
