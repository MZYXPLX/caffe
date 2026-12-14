// The sign-in animations: the floating café (1a) and the welcome card (1d), and the still
// versions for "Remove animations".
import { act, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';

import SignInLandingScreen from '../src/app/sign-in/landing';
import SignInWelcomeScreen, { ENTRANCE } from '../src/app/sign-in/welcome';
import { FLOAT_MS, FLOAT_PX } from '../src/components/InviteArt';
import { AuthProvider } from '../src/lib/auth';
import { fakeSupabase } from '../testing/fakeSupabase';

// Under Jest, React Native swaps Animated for a stand-in that jumps to the end, and has a native
// driver that never moves anything. These tests are about the movement, so they run the real
// Animated on its JavaScript driver. The components still ask for the native driver.
jest.mock('react-native/Libraries/Animated/AnimatedMock', () =>
  jest.requireActual('react-native/Libraries/Animated/AnimatedImplementation'),
);
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), dismissTo: jest.fn() }),
  useLocalSearchParams: () => ({ invite: 'grove' }),
  Redirect: () => null,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'staging' }));

const reduceMotion = jest.mocked(AccessibilityInfo.isReduceMotionEnabled);
const { default: nativeAnimated } = jest.requireActual<{
  default: { shouldUseNativeDriver: (config: unknown) => boolean };
}>('../node_modules/react-native/src/private/animated/NativeAnimatedHelper');

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  reduceMotion.mockResolvedValue(false);
  jest.spyOn(nativeAnimated, 'shouldUseNativeDriver').mockReturnValue(false);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const open = (screenElement: ReactElement) =>
  render(<AuthProvider client={fakeSupabase().client}>{screenElement}</AuthProvider>);

/** Moves the clock, its timers and the animations on. */
async function pass(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

const styleOf = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID, { includeHiddenElements: true }).props.style);
const moved = (testID: string): number => styleOf(testID).transform[0].translateY;

describe('1a: the floating café', () => {
  it('bobs up and down without end, on the native driver', async () => {
    const loop = jest.spyOn(Animated, 'loop');
    const timing = jest.spyOn(Animated, 'timing');
    await open(<SignInLandingScreen />);
    await pass(0);
    // One argument means no iteration limit.
    expect(loop).toHaveBeenCalledTimes(1);
    expect(loop).toHaveBeenCalledWith(expect.anything());
    expect(timing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ duration: FLOAT_MS, useNativeDriver: true }),
    );
    // Half a wave in it is at the top, and a whole wave brings it back to where it started, so
    // the next one follows on. The native side does the repeating, which Jest does not have.
    await pass(FLOAT_MS / 2);
    expect(moved('invite-float')).toBeCloseTo(-FLOAT_PX, 0);
    await pass(FLOAT_MS / 2);
    expect(moved('invite-float')).toBeCloseTo(0, 0);
  });

  it('stays still with "Remove animations" on', async () => {
    reduceMotion.mockResolvedValue(true);
    const loop = jest.spyOn(Animated, 'loop');
    await open(<SignInLandingScreen />);
    await pass(FLOAT_MS / 2);
    expect(loop).not.toHaveBeenCalled();
    expect(moved('invite-float')).toBeCloseTo(0);
  });

  it('goes back to rest when the setting is turned on while open', async () => {
    await open(<SignInLandingScreen />);
    await pass(FLOAT_MS / 2);
    expect(moved('invite-float')).toBeLessThan(-1);
    const [event, changed] = jest.mocked(AccessibilityInfo.addEventListener).mock.calls.at(-1)!;
    expect(event).toBe('reduceMotionChanged');
    await act(async () => (changed as unknown as (on: boolean) => void)(true));
    await pass(FLOAT_MS);
    expect(moved('invite-float')).toBeCloseTo(0);
  });
});

describe('1d: the welcome card', () => {
  it('rises in, then the punch fills, once and in under a second', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    const view = await open(<SignInWelcomeScreen />);
    await pass(0);
    expect(styleOf('card-entrance').opacity).toBe(0);
    expect(styleOf('punch-fill').opacity).toBe(0);

    expect(ENTRANCE.delay + ENTRANCE.card + ENTRANCE.punch).toBeLessThan(1000);
    // The card is in before the punch starts.
    await pass(ENTRANCE.delay + ENTRANCE.card + 20);
    expect(styleOf('card-entrance').opacity).toBeCloseTo(1);
    expect(moved('card-entrance')).toBeCloseTo(0);
    await pass(ENTRANCE.punch + 50);
    expect(styleOf('punch-fill').opacity).toBeCloseTo(1);

    for (const [, config] of timing.mock.calls) expect(config.useNativeDriver).toBe(true);
    const played = timing.mock.calls.length;
    await view.rerender(
      <AuthProvider client={fakeSupabase().client}>
        <SignInWelcomeScreen />
      </AuthProvider>,
    );
    await pass(1000);
    expect(timing.mock.calls.length).toBe(played);
    expect(styleOf('card-entrance').opacity).toBeCloseTo(1);
  });

  it('is the still card with "Remove animations" on', async () => {
    reduceMotion.mockResolvedValue(true);
    const timing = jest.spyOn(Animated, 'timing');
    await open(<SignInWelcomeScreen />);
    await pass(0);
    expect(styleOf('card-entrance').opacity).toBe(1);
    expect(moved('card-entrance')).toBeCloseTo(0);
    expect(styleOf('punch-fill').opacity).toBe(1);
    expect(timing).not.toHaveBeenCalled();
  });
});
