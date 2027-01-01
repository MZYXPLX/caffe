// A punch card at a café with an event on: the scan at the counter says nothing of the event. And D73: within
// 150 m the code works even while the café shows as closed.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import CheckInScreen from '../src/app/check-in';
import { currentWorld } from '../src/data/sim';
import { COUNTER_DELAY_MS } from '../src/data/sim/counter';
import { exploreOf, type View } from '../src/data/sim/read';
import { seedWorld } from '../src/data/sim/seed';
import { POSITION, spotAt } from '../src/data/invented';
import { getAppEnv } from '../src/lib/appEnv';
import { cafeButtons, hoursStatus, isHere } from '../src/lib/cafe';
import { lahoreMoment } from '../src/lib/lahore';
import { drawnStyle } from '../testing/screenJson';
import { BOARD_START, openBoard, punchesOf } from '../testing/world';

const mockRouter = {
  back: jest.fn(),
  dismissTo: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
const mockPhone = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  Redirect: ({ href }: { href: string }) => {
    mockRouter.replace(href);
    return null;
  },
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));

const reduceMotion = jest.mocked(AccessibilityInfo.isReduceMotionEnabled);
const hidden = { includeHiddenElements: true };

beforeEach(() => {
  jest.useFakeTimers({ now: 1_800_000_000_000 });
  jest.clearAllMocks();
  jest.mocked(getAppEnv).mockReturnValue('staging');
  reduceMotion.mockResolvedValue(false);
  mockParams = {};
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function pass(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

/** Opens the board's pass, lets the barista scan it, and lets the punches land and XP count. */
async function scanned(board: string) {
  mockParams = (await openBoard(board)).params ?? {};
  await render(<CheckInScreen />);
  await pass(0);
  expect(screen.getByTestId('check-in-pass')).toBeTruthy();
  await pass(COUNTER_DELAY_MS);
  await pass(3000);
}

describe('the punch card while an event is on', () => {
  it('is the ordinary one, with nothing of the event: that is the ticket and the host', async () => {
    await scanned('9.3 No double punch, the ticket was not scanned');
    expect(screen.getByTestId('check-in-success')).toBeTruthy();
    expect(screen.queryByText(/Margin Notes|event|\bXP\b/i, hidden)).toBeNull();
    await fireEvent.press(screen.getByTestId('success-done'));
    expect(JSON.stringify(mockRouter.dismissTo.mock.calls)).not.toContain('communities/event');
  });

  it('fills the card with the doubled punches: the cups land, then the headline, then the drink and its buttons', async () => {
    mockParams = (await openBoard('9.4 A double punch fills the card (5 drinks)')).params ?? {};
    const punches = () => punchesOf(currentWorld()!, 'ayesha', 'juniper');
    const before = punches()!;
    await render(<CheckInScreen />);
    await pass(0);
    await pass(COUNTER_DELAY_MS);
    // 5 drinks, of which 3 count double: 8 punches, and what is over goes on a new card.
    expect(punches()).toBe(before);
    expect(screen.getByText('Your card is full', hidden)).toBeTruthy();
    expect(screen.getByText('1 free drink at Juniper', hidden)).toBeTruthy();
    const seen = () =>
      ['full-headline', 'full-reward', 'full-buttons'].map(
        (testID) => drawnStyle(screen.getByTestId(testID, hidden)).opacity as number,
      );
    // 240 ms before the first cup, 80 ms between two, 240 ms for each.
    const landing = 240 + 80 * (8 - before - 1) + 240;
    await pass(landing - 20);
    expect(seen()).toEqual([0, 0, 0]);
    await pass(20 + 16);
    await pass(120);
    expect(seen()[0]).toBeGreaterThan(0);
    expect(seen().slice(1)).toEqual([0, 0]);
    await pass(500);
    expect(seen()).toEqual([1, 1, 1]);
  });
});

describe('D73: the code at an event past the café hours', () => {
  /** The world at a time on the board day (Juniper closes 10 pm; the read is 9 to 11). */
  const at = (hour: number, minute = 0, place = spotAt('juniper')) => {
    const now = lahoreMoment(2026, 11, 15, hour, minute);
    const view: View = { world: seedWorld(BOARD_START, 0), now, position: place };
    return exploreOf(view).cafes.find((c) => c.id === 'juniper')!;
  };

  it('shows the card while Juniper is closed and the event is on, and after it', () => {
    const juniper = at(22, 15);
    expect(hoursStatus(juniper, 22 * 60 + 15)).toBe('closed');
    expect(cafeButtons(spotAt('juniper'), juniper)[0]).toBe('showCard');
    expect(cafeButtons(spotAt('juniper'), at(23, 30))[0]).toBe('showCard');
  });

  it('still routes from further than 150 m, event or not', () => {
    expect(isHere(POSITION, at(22, 15))).toBe(false);
    expect(cafeButtons(POSITION, at(22, 15))[0]).toBe('route');
  });
});
