// S1 step 6: check-in (canvas 7a to 7c). The code window and its countdown, when the expired pass
// shows, the barista's scan landing on the card (a full card turning into a reward and the rest
// going on a new card), and the reduced-motion version.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Animated, AppState, Easing, StyleSheet } from 'react-native';

import CheckInScreen from '../src/app/check-in';
import { dataSource } from '../src/data';
import { INVENTED_SCAN_DELAY_MS } from '../src/data/invented/checkIn';
import { getAppEnv } from '../src/lib/appEnv';
import {
  codeExpired,
  landPunches,
  msLeftInWindow,
  secondsLeftInWindow,
  windowAt,
  windowFractionLeft,
} from '../src/lib/checkIn';
import { clock } from '../src/lib/dates';
import { haptics } from '../src/lib/haptics';
import { previewCheckIn } from '../src/lib/preview';

// Under Jest, React Native swaps Animated for a stand-in that jumps to the end, and has a native
// driver that never moves anything. These tests are about the movement, so they run the real
// Animated on its JavaScript driver. The components still ask for the native driver.
jest.mock('react-native/Libraries/Animated/AnimatedMock', () =>
  jest.requireActual('react-native/Libraries/Animated/AnimatedImplementation'),
);
const mockRouter = {
  back: jest.fn(),
  dismissTo: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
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
const { default: nativeAnimated } = jest.requireActual<{
  default: { shouldUseNativeDriver: (config: unknown) => boolean };
}>('../node_modules/react-native/src/private/animated/NativeAnimatedHelper');

/** The start of a code window: 1 800 000 000 000 ms is a whole number of 30-second steps. */
const T0 = 1_800_000_000_000;
const W0 = windowAt(T0);
/** Twelve seconds into a window: "New code in 0:18", as board 7a draws it. */
const OPENED_AT = T0 + 12_000;

const hidden = { includeHiddenElements: true };

beforeEach(() => {
  jest.useFakeTimers({ now: OPENED_AT });
  jest.clearAllMocks();
  jest.mocked(getAppEnv).mockReturnValue('staging');
  reduceMotion.mockResolvedValue(false);
  jest.spyOn(nativeAnimated, 'shouldUseNativeDriver').mockReturnValue(false);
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

async function open(preview?: string) {
  mockParams = { cafe: 'grove-coffee', ...(preview ? { preview } : {}) };
  await render(<CheckInScreen />);
  await pass(0);
}

/** The app going to the background, the phone locking, or coming back. */
async function appState(state: 'active' | 'background' | 'inactive') {
  const calls = jest.mocked(AppState.addEventListener).mock.calls;
  const [, listener] = calls.filter(([type]) => type === 'change').at(-1)!;
  await act(async () => {
    (listener as (state: string) => void)(state);
  });
}

/** The invented pass's code for a window, as the screen asks the data layer for it. */
async function codeFor(window: number) {
  const grove = await dataSource().checkInPass('grove-coffee');
  return grove!.codeFor(window);
}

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
    dataSource().watchCheckIns('grove-coffee', 'full', onScan)();
    await pass(INVENTED_SCAN_DELAY_MS * 2);
    expect(onScan).not.toHaveBeenCalled();
    expect(previewCheckIn('expired')).toEqual({ scenario: 'none', expired: false });
  });
});

describe('7a: the pass', () => {
  it('shows the code, a countdown in tabular figures, and what a drink adds', async () => {
    await open();
    expect(screen.getByTestId('check-in-pass')).toBeTruthy();
    expect(screen.getByText('Check in at Grove Coffee')).toBeTruthy();
    expect(screen.getByText('Show this to the barista')).toBeTruthy();
    expect(shownCode()).toBe(await codeFor(W0));
    expect(screen.getByText('New code in')).toBeTruthy();
    expect(countdown('0:18')).toHaveStyle({ fontVariant: ['tabular-nums'] });
    expect(screen.getByText('Ayesha Rana')).toBeTruthy();
    expect(screen.getByText('Grove card 4 of 6')).toHaveStyle({ color: '#FF7ABF' });
    expect(
      screen.getByText(
        'Each drink adds 1 punch to your Grove card and 10 XP to your season on the leaderboard.',
      ),
    ).toBeTruthy();
    // Not until a brightness package makes it true.
    expect(screen.queryByText(/brightness/)).toBeNull();
  });

  it('runs the pink bar down linearly on the native driver, from where the window is', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    await open();
    expect(timing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        toValue: 0,
        duration: 18_000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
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
    const fading = StyleSheet.flatten(screen.getByTestId('pass-code-top', hidden).props.style);
    expect(fading.opacity).toBeLessThan(1);
    await pass(120);
    expect(StyleSheet.flatten(screen.getByTestId('pass-code-top').props.style).opacity).toBe(1);
    await pass(30_000);
    expect(shownCode()).toBe(await codeFor(W0 + 2));
  });

  it('goes back to where the customer came from on Done and Close', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('pass-done'));
    await fireEvent.press(screen.getByTestId('pass-close'));
    expect(mockRouter.back).toHaveBeenCalledTimes(2);
  });

  it('says so plainly when the customer has no card at the café yet', async () => {
    mockParams = { cafe: 'juniper' };
    await render(<CheckInScreen />);
    await pass(0);
    expect(screen.getByText('No Juniper card yet')).toBeTruthy();
    expect(screen.getByText(/Your first drink starts a Juniper card/)).toBeTruthy();
  });
});

describe('7c: the expired code', () => {
  it('shows when the app comes back after the code window has passed', async () => {
    const warning = jest.spyOn(haptics, 'warning');
    await open();
    await appState('background');
    await pass(20_000);
    await appState('active');
    expect(screen.getByTestId('check-in-expired')).toBeTruthy();
    expect(screen.getByText('This code has expired.', hidden)).toBeTruthy();
    expect(screen.getByText('Expired')).toHaveStyle({ color: '#FF8F8F' });
    expect(countdown('0:00')).toBeTruthy();
    expect(screen.getByText(/Nothing was added to your card/)).toBeTruthy();
    // The old code stays, faded: never a live code left on screen.
    expect(shownCode()).toBe(`dim ${await codeFor(W0)}`);
    expect(warning).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      'This code has expired. Nothing was added to your card.',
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
    await open('expired');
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

describe('7b: success', () => {
  /** Opens the pass and lets the invented barista scan it. */
  async function scanned(scenario: 'punch' | 'full' | 'newCard') {
    await open(scenario);
    expect(screen.getByTestId('check-in-pass')).toBeTruthy();
    await pass(INVENTED_SCAN_DELAY_MS);
  }
  const count = () => screen.getByTestId('success-count', hidden).props.children as string;
  const xpAdded = () => screen.getByTestId('success-xp-added', hidden).props.children as string;
  /** 240 ms before the first cup, 80 ms between starts, 240 ms per cup. */
  const landingMs = (cups: number) => 240 + 80 * (cups - 1) + 240;

  it('lands two punches that fill the card, then shows the reward and counts XP up', async () => {
    const success = jest.spyOn(haptics, 'success');
    const stagger = jest.spyOn(Animated, 'stagger');
    const timing = jest.spyOn(Animated, 'timing');
    await scanned('full');
    expect(screen.getByText('2 punches added at Grove Coffee', hidden)).toBeTruthy();
    const at = clock(new Date(OPENED_AT + INVENTED_SCAN_DELAY_MS));
    expect(screen.getByText(`Confirmed by Bilal at the counter · ${at}`, hidden)).toBeTruthy();

    // Before the cups land: the old count and line.
    expect(count()).toBe('4 of 6 punches');
    expect(screen.getByText('2 more for your reward', hidden)).toBeTruthy();
    expect(stagger).toHaveBeenCalledWith(80, expect.any(Array));
    expect(timing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 1, duration: 240, useNativeDriver: true }),
    );
    expect(screen.getAllByTestId('punch-fill', hidden)).toHaveLength(2);
    expect(xpAdded()).toBe('+0 XP');
    expect(success).not.toHaveBeenCalled();

    await pass(landingMs(2));
    expect(count()).toBe('6 of 6 punches');
    expect(screen.getByText('Reward ready', hidden)).toBeTruthy();
    expect(screen.getAllByText('Now', hidden)).toHaveLength(2);
    expect(screen.getByText('1 standard drink', hidden)).toBeTruthy();
    expect(screen.getByText(/for a full card/, hidden)).toBeTruthy();
    expect(screen.queryByTestId('success-new-card', hidden)).toBeNull();
    expect(success).toHaveBeenCalledTimes(1);

    // XP counts up over 400 ms, in lime, apart from the punches.
    await pass(200);
    const midway = Number(xpAdded().replace(/\D/g, ''));
    expect(midway).toBeGreaterThan(0);
    expect(midway).toBeLessThan(20);
    await pass(400);
    expect(xpAdded()).toBe('+20 XP');
    expect(screen.getByTestId('success-xp-added', hidden)).toHaveStyle({ color: '#DAF77F' });
    expect(
      screen.getByText('910 XP this season · 10 XP behind #46 on the leaderboard', hidden),
    ).toBeTruthy();
    expect(success).toHaveBeenCalledTimes(1);
  });

  it('turns a full card into a reward and puts the rest on a new card', async () => {
    await scanned('newCard');
    await pass(landingMs(2));
    await pass(500);
    expect(screen.getByText('3 punches added at Grove Coffee', hidden)).toBeTruthy();
    expect(count()).toBe('6 of 6 punches');
    expect(screen.getByText('Reward ready', hidden)).toBeTruthy();
    expect(screen.getByText('1 punch on your new Grove card', hidden)).toBeTruthy();
    expect(screen.getByText('+30 XP', hidden)).toBeTruthy();
  });

  it('shows how close the reward is when the card is not full', async () => {
    await scanned('punch');
    await pass(landingMs(1));
    await pass(500);
    expect(screen.getByText('1 punch added at Grove Coffee', hidden)).toBeTruthy();
    expect(count()).toBe('5 of 6 punches');
    expect(screen.getByText('1 more for your reward', hidden)).toBeTruthy();
    expect(screen.queryByTestId('success-reward', hidden)).toBeNull();
    expect(screen.queryByText('See my reward', hidden)).toBeNull();
    await fireEvent.press(screen.getByTestId('success-done'));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('settles in from 96% on the page spring', async () => {
    const spring = jest.spyOn(Animated, 'spring');
    await scanned('full');
    expect(spring).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 1, useNativeDriver: true }),
    );
    const size = () =>
      StyleSheet.flatten(screen.getByTestId('check-in-success', hidden).props.style).transform[0]
        .scale;
    expect(size()).toBeCloseTo(0.96);
    await pass(1_000);
    expect(size()).toBeCloseTo(1, 2);
  });

  it('leads "See my reward" to the reward in Wallet, closing the pass', async () => {
    await scanned('full');
    await fireEvent.press(screen.getByTestId('see-reward'));
    // The wallet after this scan: Grove's card full, its reward ready (canvas 8c).
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/wallet/grove-coffee/reward?preview=filled');
    await fireEvent.press(screen.getByTestId('success-done'));
    expect(mockRouter.back).toHaveBeenCalled();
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
    const stagger = jest.spyOn(Animated, 'stagger');
    const spring = jest.spyOn(Animated, 'spring');
    const timing = jest.spyOn(Animated, 'timing');
    await open('full');
    await pass(INVENTED_SCAN_DELAY_MS);
    expect(stagger).not.toHaveBeenCalled();
    expect(spring).not.toHaveBeenCalled();
    // The success screen only fades: each of its changes is the fast fade.
    const successFades = timing.mock.calls.filter(([, config]) => config.toValue === 1);
    expect(successFades.length).toBeGreaterThan(0);
    successFades.forEach(([, config]) => expect(config.duration).toBe(120));
    // Cups fade in place: no growing.
    for (const cup of screen.getAllByTestId('punch-fill', hidden)) {
      expect(StyleSheet.flatten(cup.props.style).transform[0].scale).toBe(1);
    }
    // XP shows its total at once.
    expect(screen.getByText('+20 XP', hidden)).toBeTruthy();
    await pass(120);
    expect(screen.getByText('6 of 6 punches', hidden)).toBeTruthy();
    expect(screen.getByText('Reward ready', hidden)).toBeTruthy();
    expect(success).toHaveBeenCalledTimes(1);
  });

  it('still runs the pass timer: it is information', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    await open();
    expect(timing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ duration: 18_000, easing: Easing.linear }),
    );
    await pass(1_000);
    expect(countdown('0:17')).toBeTruthy();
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
});
