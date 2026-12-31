// The Leaderboard is hidden (lib/leaderboardShown): after a scan the screen speaks of the punches, the
// card and the event, and never of XP. The server counts it all the same. With it on, check-in.test and
// event-check-in.test have the lines about it.
import { act, render, screen } from '@testing-library/react-native';

import CheckInScreen from '../src/app/check-in';
import { currentWorld } from '../src/data/sim';
import { COUNTER_DELAY_MS } from '../src/data/sim/counter';
import { colors } from '../src/theme';
import { wordsOnScreen } from '../testing/words';
import { openBoard } from '../testing/world';

const mockRouter = { back: jest.fn(), dismissTo: jest.fn(), replace: jest.fn(), push: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  Redirect: () => null,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'staging' }));
const mockPhone = { width: 360, height: 780, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));

beforeEach(() => jest.useFakeTimers({ now: 1_800_000_012_000 }));
afterEach(() => jest.useRealTimers());

const pass = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

describe.each([1, 2])('360 wide, text at %s', (fontScale) => {
  it.each([
    ['9.3 Punch added, one drink', 'check-in-success', 'success-done'],
    ['9.4 The card is full (2 drinks)', 'check-in-success', 'see-reward'],
    ['12.6 Checked in at an event, one drink', 'check-in-event', 'see-card'],
    ['12.6 Checked in at an event, no drinks', 'check-in-event', 'back-to-event'],
    ['12.6 Checked in at an event, as its co-host', 'check-in-event', 'back-to-event'],
  ])('%s', async (label, testID, wayOn) => {
    mockPhone.fontScale = fontScale;
    mockParams = (await openBoard(label)).params ?? {};
    const before = currentWorld()!.loyalty.xp.length;
    await render(<CheckInScreen />);
    await pass(0);
    await pass(COUNTER_DELAY_MS + 100);
    await pass(3000);
    expect(screen.getByTestId(testID)).toBeOnTheScreen();
    expect(screen.getByTestId(wayOn)).toBeOnTheScreen();
    expect(screen.queryAllByTestId(/xp/, { includeHiddenElements: true })).toEqual([]);
    const said = wordsOnScreen();
    expect(said.length).toBeGreaterThan(5);
    expect(said.filter((line) => /\bXP\b|season|challenge|leaderboard|board/i.test(line))).toEqual(
      [],
    );
    expect(JSON.stringify(screen.toJSON())).not.toContain(colors.cyan);
    // Counted all the same, except a co-host's place at their own event with no drink; nothing is sent.
    if (!label.includes('co-host')) {
      expect(currentWorld()!.loyalty.xp.length).toBeGreaterThan(before);
    }
    const kinds = currentWorld()!.inbox.pushes.map((push) => push.kind);
    expect(kinds.filter((kind) => kind === 'challenge' || kind === 'season')).toEqual([]);
  });
});
