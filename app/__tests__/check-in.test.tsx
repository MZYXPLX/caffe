// Show my card (9.1 to 9.3, 18.5). The code window and its countdown, when the expired pass
// shows, the barista's scan landing on the card (a full card turning into a reward and the rest
// going on a new card), and the reduced-motion version.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { cancelAnimation } from 'react-native-reanimated';

import CheckInScreen from '../src/app/check-in';
import { dataSource } from '../src/data';
import { HIRA } from '../src/data/invented';
import { currentWorld, setCounter } from '../src/data/sim';
import { setConnection } from '../src/data/sim/connection';
import {
  getRewardLabel,
  rewardsText,
  useSuccessMotion,
  xpLimitLine,
} from '../src/components/checkIn/SuccessView';
import { COUNTER_DELAY_MS } from '../src/data/sim/counter';
import { getAppEnv } from '../src/lib/appEnv';
import {
  codeExpired,
  landPunches,
  msLeftInWindow,
  secondsLeftInWindow,
  windowAt,
  windowFractionLeft,
} from '../src/lib/checkIn';
import { haptics } from '../src/lib/haptics';
import { previewExpired } from '../src/lib/preview';
import { drawnStyle } from '../testing/screenJson';
import { openBoard, punchesOf } from '../testing/world';

// The Leaderboard is hidden (lib/leaderboardShown): its kept code is checked as it shows.
jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));

// Reanimated runs its JavaScript version under Jest: the fake timers step the animations.
const mockRouter = {
  back: jest.fn(),
  dismissTo: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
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
// The QR code as its text, so a test can read which code is showing.
jest.mock('../src/components/ui/QrCode', () => {
  const actual = jest.requireActual('../src/components/ui/QrCode');
  const { createElement: mockCreate } = jest.requireActual('react');
  const { Text: MockText } = jest.requireActual('react-native');
  return {
    ...actual,
    QrCode: ({ value, expired, testID }: { value: string; expired?: boolean; testID?: string }) =>
      mockCreate(MockText, { testID: testID ?? 'qr' }, `${expired ? 'dim ' : ''}${value}`),
  };
});

const reduceMotion = jest.mocked(AccessibilityInfo.isReduceMotionEnabled);

/** The start of a code window: 1 800 000 000 000 ms is a whole number of 30-second steps. */
const T0 = 1_800_000_000_000;
const W0 = windowAt(T0);
/** Twelve seconds into a window: "New code in 0:18", as board 7a draws it. */
const OPENED_AT = T0 + 12_000;

const hidden = { includeHiddenElements: true };

beforeEach(() => {
  mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
  jest.useFakeTimers({ now: OPENED_AT });
  jest.clearAllMocks();
  jest.mocked(getAppEnv).mockReturnValue('staging');
  reduceMotion.mockResolvedValue(false);
  mockParams = {};
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

/** Moves the clock, its timers and the animations on. */
async function pass(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

async function open(board = '9.1 Show my card') {
  mockParams = (await openBoard(board)).params ?? {};
  await render(<CheckInScreen />);
  await pass(0);
}

/** The app going to the background, the phone locking, or coming back. */
async function appState(state: 'active' | 'background' | 'inactive') {
  // Every part of the screen that follows the app's state hears it: the pass clock and the
  // screen brightness.
  const listeners = jest
    .mocked(AppState.addEventListener)
    .mock.calls.filter(([type]) => type === 'change')
    .map(([, listener]) => listener as (state: string) => void);
  await act(async () => {
    listeners.forEach((listener) => listener(state));
  });
}

/** The pass's code for a window of the phone's clock, as the screen asks the data layer for it. */
async function codeFor(window: number) {
  const grove = await dataSource().checkInPass('grove-coffee');
  return grove!.codeFor(window);
}

/** How far left the pink fill sits: 0 is a full bar, -292 an empty one. */
const barLeft = () =>
  (
    drawnStyle(screen.getByTestId('pass-timer-fill', hidden)).transform as { translateX: number }[]
  )[0]!.translateX;

/** The counting XP: it changes on the UI thread, so it is read from the animated props. */
const xpAdded = () => {
  const { props } = screen.getByTestId('success-xp-added', hidden);
  return (props.jestAnimatedProps?.value?.text ?? props.defaultValue) as string;
};

const shownCode = () => screen.getByTestId('pass-qr', hidden).props.children as string;
const countdown = (seconds: string) => screen.getByText(seconds, hidden);

describe('The code window', () => {
  it('counts 30-second windows from 1970, as TOTP does', () => {
    expect(windowAt(T0)).toBe(W0);
    expect(windowAt(T0 + 29_999)).toBe(W0);
    expect(windowAt(T0 + 30_000)).toBe(W0 + 1);
  });

  it('counts down whole seconds from 30 to 1, then starts again', () => {
    expect(msLeftInWindow(T0)).toBe(30_000);
    expect(secondsLeftInWindow(T0)).toBe(30);
    expect(secondsLeftInWindow(OPENED_AT)).toBe(18);
    expect(secondsLeftInWindow(T0 + 28_999)).toBe(2);
    expect(secondsLeftInWindow(T0 + 29_001)).toBe(1);
    expect(secondsLeftInWindow(T0 + 29_999)).toBe(1);
    expect(secondsLeftInWindow(T0 + 30_000)).toBe(30);
    expect(windowFractionLeft(OPENED_AT)).toBeCloseTo(0.6);
  });

  it('calls a code stale once its window has passed', () => {
    expect(codeExpired(W0, T0 + 29_999)).toBe(false);
    expect(codeExpired(W0, T0 + 30_000)).toBe(true);
    expect(codeExpired(W0, T0 + 600_000)).toBe(true);
  });

  it('keeps the code text behind the data layer, in the real pass shape', async () => {
    const code = await codeFor(W0);
    expect(code).toMatch(/^caffe1:[0-9a-f-]{36}:\d{6}$/);
    expect(await codeFor(W0 + 1)).not.toBe(code);
    expect(await codeFor(W0)).toBe(code);
  });

  it('gives a production build no pass and no scans', async () => {
    jest.mocked(getAppEnv).mockReturnValue('prod');
    expect(await dataSource().checkInPass('grove-coffee')).toBeNull();
    const onScan = jest.fn();
    dataSource().watchCheckIns('grove-coffee', onScan);
    await pass(COUNTER_DELAY_MS * 2);
    expect(onScan).not.toHaveBeenCalled();
    expect(previewExpired('expired')).toBe(false);
  });
});

describe('9.1: Show my card', () => {
  it('shows the code, a countdown in tabular figures, and how far the reward is', async () => {
    await open();
    expect(screen.getByTestId('check-in-pass')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Show this to the barista' })).toBeTruthy();
    expect(screen.getByText('Your Grove Coffee card')).toBeTruthy();
    expect(shownCode()).toBe(await codeFor(W0));
    expect(screen.getByText('New code in')).toBeTruthy();
    expect(countdown('0:18')).toHaveStyle({ fontVariant: ['tabular-nums'], color: '#FF7ABF' });
    expect(screen.getByText('2 more for your reward')).toHaveStyle({ color: '#FF7ABF' });
    expect(screen.getByText('4 of 6')).toHaveStyle({ color: '#FF7ABF' });
    // Nobody reads "check in" on it.
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/"[^"]*[Cc]heck(ed)? in[^"]*"/);
  });

  it('says how far the reward is in one line with the largest text', async () => {
    mockWindow = { ...mockWindow, width: 360, height: 780, fontScale: 2 };
    await open();
    expect(screen.getByText('2 more, 4 of 6')).toHaveStyle({ color: '#FF7ABF' });
    expect(screen.queryByText('4 of 6')).toBeNull();
  });

  it('draws a smaller café on a short phone, so that the cups stay in view', async () => {
    const room = () => screen.getByTestId('pass-ground', hidden);
    await open();
    expect(room()).toHaveStyle({ minHeight: 156 });
    await screen.unmount();
    mockWindow = { ...mockWindow, width: 360, height: 640 };
    await open();
    expect(room()).toHaveStyle({ minHeight: 156 * 0.55 });
  });

  it('runs the pink bar down linearly on the UI thread, from where the window is', async () => {
    await open();
    await pass(16);
    // 18 of 30 seconds left: the fill is 40% of the track off to the left.
    expect(barLeft()).toBeCloseTo(-117, 0);
    // Half way through the 18 seconds, half the way down: linear, it is time.
    await pass(9_000);
    expect(Math.abs(barLeft() + 204.4)).toBeLessThan(1.5);
    await pass(8_000);
    expect(Math.abs(barLeft() + 282.3)).toBeLessThan(1.5);
  });

  it('ticks each second and renews the code every 30 seconds while it is showing', async () => {
    await open();
    await pass(1_000);
    expect(countdown('0:17')).toBeTruthy();
    await pass(16_000);
    expect(countdown('0:01')).toBeTruthy();
    expect(shownCode()).toBe(await codeFor(W0));
    await pass(1_000);
    expect(countdown('0:30')).toBeTruthy();
    expect(shownCode()).toBe(await codeFor(W0 + 1));
    // The new code fades in over the old one, fast, then the old one goes.
    await pass(16);
    expect(drawnStyle(screen.getByTestId('pass-code-top', hidden)).opacity).toBeLessThan(1);
    await pass(140);
    expect(drawnStyle(screen.getByTestId('pass-code-top', hidden)).opacity).toBe(1);
    await pass(30_000);
    expect(shownCode()).toBe(await codeFor(W0 + 2));
  });

  it('goes back to where the customer came from on Close', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Close the code' }));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('says so plainly when the customer has no card at the café yet', async () => {
    mockParams = { cafe: 'juniper' };
    await render(<CheckInScreen />);
    await pass(0);
    expect(screen.getByText('Juniper')).toBeTruthy();
    expect(screen.getByText('Your first drink starts your Juniper card')).toBeTruthy();
    expect(screen.queryByText(/more for your reward/)).toBeNull();
  });

  it('works without internet, and says so (18.5)', async () => {
    await open();
    await act(async () => setConnection('offline'));
    await pass(1_000);
    expect(screen.getByText('No connection. This still works.')).toBeTruthy();
    expect(screen.queryByText('Your Grove Coffee card')).toBeNull();
    expect(shownCode()).toBe(await codeFor(W0));
    expect(screen.getByText('2 more for your reward')).toBeTruthy();
  });
});

describe('9.2: the expired code', () => {
  it('shows when the app comes back after the code window has passed', async () => {
    const warning = jest.spyOn(haptics, 'warning');
    await open();
    await appState('background');
    await pass(20_000);
    await appState('active');
    expect(screen.getByTestId('check-in-expired')).toBeTruthy();
    expect(screen.getAllByText('This code ran out', hidden)).toHaveLength(2);
    expect(countdown('0:00')).toBeTruthy();
    expect(screen.getByText('Nothing was added to your card.', hidden)).toBeTruthy();
    expect(screen.queryByText('2 more for your reward')).toBeNull();
    // The old code stays, faded: never a live code left on screen.
    expect(shownCode()).toBe(`dim ${await codeFor(W0)}`);
    expect(warning).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      'This code ran out. Nothing was added to your card.',
    );
  });

  it('shows after the phone was locked past the window (iOS goes inactive first)', async () => {
    await open();
    await appState('inactive');
    await appState('background');
    await pass(60_000);
    await appState('active');
    expect(screen.getByTestId('check-in-expired')).toBeTruthy();
  });

  it('carries on with the same code when the app comes back within the window', async () => {
    await open();
    await appState('background');
    await pass(5_000);
    await appState('active');
    expect(screen.getByTestId('check-in-pass')).toBeTruthy();
    expect(shownCode()).toBe(await codeFor(W0));
    expect(countdown('0:13')).toBeTruthy();
    await pass(1_000);
    expect(countdown('0:12')).toBeTruthy();
  });

  it('does not expire while the pass stays in front', async () => {
    await open();
    await pass(90_000);
    expect(screen.getByTestId('check-in-pass')).toBeTruthy();
    expect(shownCode()).toBe(await codeFor(W0 + 3));
  });

  it('brings back 7a with a fresh code from "Show a new code" or a tap on the code', async () => {
    await open('9.2 Show my card, the code ran out');
    expect(screen.getByTestId('check-in-expired')).toBeTruthy();
    await pass(40_000);
    await fireEvent.press(screen.getByTestId('show-new-code'));
    await pass(0);
    expect(screen.getByTestId('check-in-pass')).toBeTruthy();
    expect(shownCode()).toBe(await codeFor(windowAt(OPENED_AT + 40_000)));
    expect(countdown('0:08')).toBeTruthy();

    await appState('background');
    await pass(30_000);
    await appState('active');
    await fireEvent.press(screen.getByTestId('expired-code'));
    await pass(0);
    expect(screen.getByTestId('check-in-pass')).toBeTruthy();
  });
});

describe('checking in again', () => {
  it('waits on the pass for the next code, then shows the second check-in', async () => {
    const first = await openAt7b();
    await pass(COUNTER_DELAY_MS);
    expect(screen.getByText('1 punch added', hidden)).toBeTruthy();
    await first.unmount();

    // Straight back to the pass, on the code the barista has just scanned.
    await render(<CheckInScreen />);
    await pass(0);
    expect(shownCode()).toBe(await codeFor(W0));
    await pass(COUNTER_DELAY_MS);
    expect(screen.getByTestId('check-in-pass')).toBeTruthy();
    // The next code shows at the end of the window, and is scanned in its turn.
    await pass(T0 + 30_000 - Date.now());
    expect(shownCode()).toBe(await codeFor(W0 + 1));
    await pass(COUNTER_DELAY_MS);
    // The sixth cup.
    expect(screen.getByText('Your card is full', hidden)).toBeTruthy();
    expect(punchesOf(currentWorld()!, 'ayesha', 'grove')).toBe(0);
  });

  async function openAt7b() {
    mockParams = (await openBoard('9.3 Punch added, one drink')).params ?? {};
    const shown = await render(<CheckInScreen />);
    await pass(0);
    return shown;
  }
});

describe('7b: success', () => {
  const BOARDS = {
    punch: '9.3 Punch added, one drink',
    full: '9.4 The card is full (2 drinks)',
    newCard: '9.4 The card is full, and a new one (3 drinks)',
  };
  /** Opens the pass and lets the simulated barista scan it. */
  async function scanned(scan: keyof typeof BOARDS) {
    await open(BOARDS[scan]);
    expect(screen.getByTestId('check-in-pass')).toBeTruthy();
    await pass(COUNTER_DELAY_MS);
    // The street is drawn once the phone has laid the words out.
    await fireEvent(screen.getByTestId('success-stage', hidden), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 440 } },
    });
    await fireEvent(screen.getByTestId('success-scroll', hidden), 'contentSizeChange', 390, 844);
  }
  const count = () => screen.getByTestId('success-count', hidden).props.children as string;
  /** 240 ms before the first cup, 80 ms between starts, 240 ms per cup. */
  const landingMs = (cups: number) => 240 + 80 * (cups - 1) + 240;

  it('lands two punches that fill the card, then shows the reward and counts XP up', async () => {
    const success = jest.spyOn(haptics, 'success');
    await scanned('full');
    expect(screen.getByText('Your card is full', hidden)).toBeTruthy();
    expect(screen.getByText('1 free drink at Grove Coffee', hidden)).toBeTruthy();
    expect(screen.getByText('Get it now, or keep it for 90 days.', hidden)).toBeTruthy();
    // The card itself has started again, with the reward apart.
    expect(punchesOf(currentWorld()!, 'ayesha', 'grove')).toBe(0);

    // Before the cups land: the old count and line.
    expect(count()).toBe('4 of 6');
    expect(screen.getByText('2 more for your reward', hidden)).toBeTruthy();
    const fills = () =>
      screen.getAllByTestId('punch-fill', hidden).map((cup) => drawnStyle(cup).opacity as number);
    expect(fills()).toHaveLength(2);
    expect(fills()).toEqual([0, 0]);
    // 240 ms after the screen: the first cup starts; 80 ms later, the second.
    await pass(240 + 80 + 40);
    const [first, second] = fills();
    expect(first).toBeGreaterThan(second!);
    expect(second).toBeGreaterThan(0);
    expect(xpAdded()).toBe('+0 XP');
    expect(success).not.toHaveBeenCalled();

    await pass(landingMs(2) - 360);
    expect(fills()).toEqual([1, 1]);
    expect(count()).toBe('6 of 6');
    expect(screen.getByText('Reward ready', hidden)).toBeTruthy();
    expect(screen.getByTestId('success-pin-star', hidden)).toBeTruthy();
    expect(screen.queryByTestId('success-new-card', hidden)).toBeNull();
    expect(success).toHaveBeenCalledTimes(1);

    // XP counts up over 400 ms, in cyan, apart from the punches.
    await pass(200);
    const midway = Number(xpAdded().replace(/\D/g, ''));
    expect(midway).toBeGreaterThan(0);
    expect(midway).toBeLessThan(20);
    await pass(400);
    expect(xpAdded()).toBe('+20 XP');
    expect(screen.getByTestId('success-xp-added', hidden)).toHaveStyle({ color: '#74E4DF' });
    expect(
      screen.getByText('910 XP this season · 10 XP behind #46 on the leaderboard', hidden),
    ).toBeTruthy();
    expect(success).toHaveBeenCalledTimes(1);
  });

  it('turns a full card into a reward and puts the rest on a new card', async () => {
    await scanned('newCard');
    await pass(landingMs(2));
    await pass(500);
    expect(screen.getByText('1 free drink at Grove Coffee', hidden)).toBeTruthy();
    expect(count()).toBe('6 of 6');
    expect(screen.getByText('Reward ready', hidden)).toBeTruthy();
    expect(screen.getByText('1 punch on your new Grove card', hidden)).toBeTruthy();
    expect(xpAdded()).toBe('+30 XP');
  });

  it('says when the daily XP limit held drinks back, while every drink punched', async () => {
    mockParams = (await openBoard(BOARDS.punch)).params ?? {};
    await setCounter({ scanDrinks: 5 });
    await render(<CheckInScreen />);
    await pass(0);
    await pass(COUNTER_DELAY_MS);
    await pass(landingMs(2));
    await pass(500);
    expect(xpAdded()).toBe('+30 XP');
    expect(screen.getByTestId('success-xp-limit', hidden).props.children).toBe(
      'XP counts 3 drinks a day at each café, so 3 of your 5 drinks added XP. Every drink still punched your card.',
    );
  });

  it('shows no limit line when every drink earned XP', async () => {
    await scanned('newCard');
    await pass(landingMs(2) + 1000);
    expect(screen.queryByTestId('success-xp-limit', hidden)).toBeNull();
    expect(xpLimitLine(2, 0)).toMatch(/added no drink XP/);
  });

  it('says that the card is full, and offers the drink, only once the last cup has landed', async () => {
    await scanned('full');
    const at = (testID: string) => screen.getByTestId(testID, hidden);
    const seen = () =>
      ['full-headline', 'success-pin-star', 'full-reward', 'full-buttons'].map(
        (testID) => drawnStyle(at(testID)).opacity as number,
      );
    await pass(landingMs(2) - 20);
    expect(seen()).toEqual([0, 0, 0, 0]);
    // Not there for a finger or a screen reader either.
    expect(at('full-buttons').props.pointerEvents).toBe('none');
    expect(screen.queryByTestId('see-reward')).toBeNull();
    // The headline and the star first, then the drink and its buttons.
    await pass(20 + 16);
    await pass(120);
    const [headline, star, reward, buttons] = seen();
    expect(headline).toBeGreaterThan(0);
    expect(star).toBeCloseTo(headline!);
    expect([reward, buttons]).toEqual([0, 0]);
    await pass(500);
    expect(seen()).toEqual([1, 1, 1, 1]);
    expect(screen.getByTestId('see-reward')).toBeTruthy();
  });

  it('offers the drink also when the phone cuts the landing short', async () => {
    const success = jest.spyOn(haptics, 'success');
    let motion: ReturnType<typeof useSuccessMotion> | undefined;
    const Probe = () => {
      const now = useSuccessMotion(2, 1);
      useEffect(() => {
        motion = now;
      });
      return null;
    };
    await render(<Probe />);
    await pass(300);
    motion!.cups.forEach((cup) => cancelAnimation(cup));
    await pass(400);
    expect(motion!.landed).toBe(false);
    await pass(2000);
    expect(motion!.landed).toBe(true);
    await pass(600);
    expect(motion!.offer.value).toBe(1);
    expect(success).toHaveBeenCalledTimes(1);
  });

  it('shows how close the reward is when the card is not full', async () => {
    await scanned('punch');
    await pass(landingMs(1));
    await pass(500);
    expect(screen.getByText('1 punch added', hidden)).toBeTruthy();
    expect(count()).toBe('5 of 6');
    expect(screen.getByText('1 more for your reward', hidden)).toBeTruthy();
    expect(screen.getByText('Grove Coffee', hidden)).toBeTruthy();
    // The world's time: 5 pm when the board opened.
    expect(screen.getByText('Added by Bilal, 5 pm', hidden)).toBeTruthy();
    expect(screen.getAllByTestId('cup-now', hidden)).toHaveLength(1);
    expect(screen.getByTestId('success-pin-cup', hidden)).toBeTruthy();
    expect(screen.queryByTestId('see-reward', hidden)).toBeNull();
    await fireEvent.press(screen.getByTestId('success-done'));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('settles in from 96% on the page spring', async () => {
    await scanned('full');
    const size = () =>
      (
        drawnStyle(screen.getByTestId('check-in-success', hidden)).transform as { scale: number }[]
      )[0]!.scale;
    expect(size()).toBeCloseTo(0.96);
    // A critically damped spring: it grows without going past full size.
    await pass(120);
    const growing = size();
    expect(growing).toBeGreaterThan(0.96);
    expect(growing).toBeLessThan(1);
    await pass(1_000);
    expect(size()).toBeCloseTo(1, 2);
  });

  it('offers to share the punches, and has the card as it is once that is done (10.10)', async () => {
    await scanned('punch');
    await pass(landingMs(1));
    await fireEvent.press(screen.getByTestId('success-share'));
    const visitId = currentWorld()!.loyalty.visits.at(-1)!.id;
    expect(mockRouter.push).toHaveBeenCalledWith(`/share-punches/${visitId}`);
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    await act(async () => {
      const shares = [{ personId: HIRA.id, punches: 1 }];
      await dataSource().friends.share(visitId, shares, [], 'one');
    });
    await pass(0);
    // What was added stays true; the card is one lower, and it cannot be shared twice.
    expect(screen.getByText('1 punch added')).toBeTruthy();
    expect(screen.getByText(/^Added by Bilal, .* You shared it\.$/)).toBeTruthy();
    expect(screen.getByTestId('share-own-count')).toHaveTextContent('4 of 6');
    expect(screen.queryByTestId('success-share')).toBeNull();
    // Also when the orders cannot be read any more.
    await act(async () => void (await setConnection('offline')));
    await pass(5_000);
    expect(screen.getByTestId('share-own-count')).toHaveTextContent('4 of 6');
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('success-done'));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('says how many drinks a large order made (9.4)', async () => {
    mockParams = (await openBoard('9.4 The card is full, two rewards (9 drinks)')).params ?? {};
    await render(<CheckInScreen />);
    await pass(0);
    await pass(COUNTER_DELAY_MS);
    await pass(landingMs(2) + 500);
    expect(screen.getByText('2 free drinks at Grove Coffee', hidden)).toBeTruthy();
    expect(screen.getByText('Get them now, or keep them for 90 days.', hidden)).toBeTruthy();
    expect(screen.getByText('1 punch on your new Grove card', hidden)).toBeTruthy();
    // The one that waits on its own is not shared from here.
    expect(screen.queryByTestId('success-share', hidden)).toBeNull();
  });

  it.each([
    ['1 free drink', 1, '1 free drink', 'Get my free drink'],
    ['1 free drink', 2, '2 free drinks', 'Get my free drink'],
    ['A slice of cake', 1, 'A slice of cake', 'Get my slice of cake'],
    ['Half price on beans', 2, '2 rewards', 'Get my reward'],
  ])('takes the words of a reward from the café: %s, %s', (item, count, said, button) => {
    expect(rewardsText(item, count)).toBe(said);
    expect(getRewardLabel(item)).toBe(button);
  });

  it('leads "Get my free drink" to its code in Wallet, closing the pass', async () => {
    await scanned('full');
    // The buttons are there once the cups have landed.
    await pass(landingMs(2) + 16);
    await fireEvent.press(screen.getByText('Get my free drink'));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/wallet/grove-coffee/reward?get=1');
  });

  it('leads "Keep it for later" to Home, where the reward waits, and Close back to where they were', async () => {
    await scanned('full');
    // The buttons are there once the cups have landed.
    await pass(landingMs(2) + 16);
    await fireEvent.press(screen.getByText('Keep it for later'));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/home');
    expect(mockRouter.back).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('success-close'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('stops the countdown once scanned, so a background trip cannot expire it', async () => {
    await scanned('full');
    await appState('background');
    await pass(60_000);
    await appState('active');
    expect(screen.getByTestId('check-in-success', hidden)).toBeTruthy();
  });
});

describe('Reduced motion', () => {
  beforeEach(() => {
    reduceMotion.mockResolvedValue(true);
  });

  it('lands every cup together in one 120 ms fade, with no spring, growing or counting', async () => {
    const success = jest.spyOn(haptics, 'success');
    await open('9.4 The card is full (2 drinks)');
    await pass(COUNTER_DELAY_MS);
    const look = (testID: string) => drawnStyle(screen.getByTestId(testID, hidden));
    await pass(60);
    // No spring: the screen is full size at once, and fades in.
    expect((look('check-in-success').transform as { scale: number }[])[0]!.scale).toBe(1);
    const cups = () => screen.getAllByTestId('punch-fill', hidden).map(drawnStyle);
    // Every cup together, half way through the same fade, in place: no stagger, no growing.
    const [first, second] = cups();
    expect(first!.opacity).toBeGreaterThan(0);
    expect(first!.opacity).toBeLessThan(1);
    expect(second!.opacity).toBeCloseTo(first!.opacity as number);
    for (const cup of cups()) expect((cup.transform as { scale: number }[])[0]!.scale).toBe(1);
    // XP shows its total at once.
    expect(xpAdded()).toBe('+20 XP');
    await pass(80);
    expect(screen.getByText('6 of 6', hidden)).toBeTruthy();
    expect(screen.getByText('Reward ready', hidden)).toBeTruthy();
    expect(success).toHaveBeenCalledTimes(1);
  });

  it('still runs the pass timer: it is information', async () => {
    await open();
    await pass(9_000);
    expect(Math.abs(barLeft() + 204.4)).toBeLessThan(1.5);
    expect(countdown('0:09')).toBeTruthy();
  });
});

describe('landPunches', () => {
  it('fills the card exactly: one reward, nothing on a new card', () => {
    expect(landPunches(4, 6, 2)).toEqual({
      slots: 6,
      before: 4,
      after: 6,
      landed: 2,
      rewards: 1,
      rest: 0,
    });
  });

  it('stays on the card when it does not fill', () => {
    expect(landPunches(4, 6, 1)).toMatchObject({ after: 5, landed: 1, rewards: 0, rest: 0 });
  });

  it('puts the rest of the drinks on a new card', () => {
    expect(landPunches(4, 6, 3)).toMatchObject({ after: 6, landed: 2, rewards: 1, rest: 1 });
  });

  it('fills more than one card from a big group order', () => {
    // 4 + 15 = 19 on 6-slot cards: three rewards and one punch on the next card.
    expect(landPunches(4, 6, 15)).toMatchObject({ after: 6, landed: 2, rewards: 3, rest: 1 });
    expect(landPunches(0, 8, 16)).toMatchObject({ after: 8, landed: 8, rewards: 2, rest: 0 });
  });

  it('never starts from a full card: a full card has already become a reward', () => {
    expect(landPunches(8, 8, 1)).toMatchObject({ before: 7, after: 8, rewards: 1, rest: 0 });
  });

  it('fills the started card at its own slots and the next ones at the new number', () => {
    expect(landPunches(5, 6, 3, 8)).toMatchObject({
      slots: 6,
      landed: 1,
      rewards: 1,
      rest: 2,
      restSlots: 8,
    });
    expect(landPunches(9, 10, 14, 6)).toMatchObject({ rewards: 3, rest: 1, restSlots: 6 });
    expect(landPunches(4, 6, 1, 8)).toMatchObject({ after: 5, rewards: 0, rest: 0 });
  });
});
