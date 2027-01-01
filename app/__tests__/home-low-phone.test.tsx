// Home on a low phone with the largest text: what comes first is in view with what a tap on it does, over the
// tabs and without a scroll. The scene gives way for it, and the words stay whole. Where a button says what to do,
// it is the button.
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
let mockStatus: 'signedIn' | 'signedOut' = 'signedIn';
jest.mock('../src/lib/auth', () => ({ useAuthIfAny: () => ({ status: mockStatus }) }));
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
const LOW = { width: 360, height: 640, scale: 2, fontScale: 2 };
let mockPhone = LOW;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(lahoreMoment(2026, 9, 29, 20, 0)) });
});
afterEach(() => {
  jest.useRealTimers();
  mockPhone = LOW;
  mockStatus = 'signedIn';
});

const tabsAt = (height: number) =>
  height - mockBars.bottom - tabBar.tabMinHeight - tabBar.paddingTop;
const TABS = tabsAt(LOW.height);
const below = (box: Box) => box.y + box.height;

/** Each thing that can come first, its board, and the last of its words. */
const FIRST = [
  ['7.36 Home, your event is tonight', 'home-first-event', 'Open my ticket'],
  ['7.36 Home, you are in', 'home-first-event', "You're in"],
  ['7.36 Home, an event you host', 'home-first-event', 'Open your event'],
  ['7.1 Home, not near a café', 'home-first-friend', /friend/],
  ['7.35 Home, an ordinary evening', 'home-first-friend', /walk/],
] as const;

async function open(label: string): Promise<Box[]> {
  await openBoard(label);
  await render(
    <View testID="page">
      <HomeScreen />
    </View>,
  );
  await act(async () => jest.advanceTimersByTimeAsync(400));
  return layOut(find(screen.toJSON() as unknown as Json, 'page')!, mockPhone);
}

it.each(FIRST)('%s', async (label, scene, last) => {
  const all = await open(label);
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

const BUTTONS = [
  ['7.1 Home, checked in at a café', 'cafe-main-action'],
  ['7.1 Home, checked in and friends do not see it', 'cafe-main-action'],
  ['7.37 Home, your own hangout is on', 'cafe-main-action'],
  ['7.38 Home, after your card is full', 'cafe-main-action'],
  ['7.39 Home, at a café without a punch card', 'cafe-main-action'],
  ['7.2 Home, somebody new', 'home-see-cafe'],
] as const;

describe.each([LOW, { ...LOW, width: 390, height: 844 }])(
  'with the largest text on a phone of $width by $height',
  (phone) => {
    it.each(BUTTONS)('shows the button without a scroll: %s', async (label, button) => {
      mockPhone = phone;
      const all = await open(label);
      const box = all.find((b) => b.node.props.testID === button)!;
      expect(below(box)).toBeLessThanOrEqual(tabsAt(phone.height));
      // Nothing is lost for it: what stood over the button stands under it.
      if (button === 'home-see-cafe')
        expect(screen.getByText('Grove Coffee is open until 6 pm.')).toBeOnTheScreen();
      else expect(all.find((b) => b.node.props.testID === 'home-here')!.y).toBeGreaterThan(box.y);
    });

    it('shows "Sign in" to somebody without an account', async () => {
      mockPhone = phone;
      mockStatus = 'signedOut';
      const all = await open('7.1 Home, nobody signed in');
      const box = all.find((b) => b.node.props.testID === 'home-sign-in')!;
      expect(below(box)).toBeLessThanOrEqual(tabsAt(phone.height));
    });
  },
);

it.each([1.15, 1.3])(
  'shows the buttons of the first day on a low phone with text at %s',
  async (fontScale) => {
    mockPhone = { ...LOW, fontScale };
    const first = await open('7.2 Home, somebody new');
    const see = first.find((b) => b.node.props.testID === 'home-see-cafe')!;
    expect(below(see)).toBeLessThanOrEqual(TABS);
    await screen.unmount();
    mockStatus = 'signedOut';
    const out = await open('7.1 Home, nobody signed in');
    const signIn = out.find((b) => b.node.props.testID === 'home-sign-in')!;
    expect(below(signIn)).toBeLessThanOrEqual(TABS);
  },
);

it.each([1, 1.3])('keeps the order of the boards with text at %s', async (fontScale) => {
  mockPhone = { ...LOW, fontScale };
  const all = await open('7.1 Home, checked in at a café');
  // Seen without a scroll, or well begun.
  expect(all.find((b) => b.node.props.testID === 'cafe-main-action')!.y).toBeLessThan(TABS - 44);
  const top = (id: string) => all.find((b) => b.node.props.testID === id)!.y;
  expect(top('home-here')).toBeLessThan(top('cafe-sheet-card'));
  expect(top('cafe-sheet-card')).toBeLessThan(top('cafe-main-action'));
});

it('gives way only there', () => {
  expect(sceneOn(640, 'out')).toBe('out');
  expect(sceneOn(844, 'out', true)).toBe('out');
  expect(sceneOn(640, 'out', true)).toBe('outLow');
  expect(sceneOn(640, 'here')).toBe('hereShort');
  expect(sceneOn(640, 'first')).toBe('firstShort');
  expect(sceneOn(844, 'here', true)).toBe('here');
  expect(sceneOn(640, 'wallet', true)).toBe('wallet');
  expect(sceneOn(640, 'empty', true)).toBe('emptyShort');
});
