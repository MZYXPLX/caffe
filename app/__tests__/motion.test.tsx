// The sign-in animations: the floating café (1a) and the welcome card (1d), and the still
// versions for "Remove animations".
import { act, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AccessibilityInfo } from 'react-native';

import SignInLandingScreen from '../src/app/sign-in/landing';
import SignInWelcomeScreen, { ENTRANCE } from '../src/app/sign-in/welcome';
import { HIRA_INVITE } from '../testing/world';
import { FLOAT_MS, FLOAT_PX, floatLift } from '../src/components/InviteArt';
import { AuthProvider } from '../src/lib/auth';
import { fakeSupabase } from '../testing/fakeSupabase';
import { drawnStyle } from '../testing/screenJson';

// Reanimated runs its JavaScript version under Jest: the fake timers step the animations.
const mockInvite = HIRA_INVITE;
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), dismissTo: jest.fn() }),
  useLocalSearchParams: () => ({ invite: mockInvite }),
  Redirect: () => null,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'staging' }));

const reduceMotion = jest.mocked(AccessibilityInfo.isReduceMotionEnabled);

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  reduceMotion.mockResolvedValue(false);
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
  drawnStyle(screen.getByTestId(testID, { includeHiddenElements: true })) as {
    opacity?: number;
    transform: { translateY: number }[];
  };
const moved = (testID: string): number => styleOf(testID).transform[0]!.translateY;

describe('1a: the floating café', () => {
  it('bobs up and down without end, on the UI thread', async () => {
    await open(<SignInLandingScreen />);
    await pass(0);
    // Half a wave in it is at the top, and a whole wave brings it back to where it started, so
    // the next one follows on.
    await pass(FLOAT_MS / 2);
    expect(moved('invite-float')).toBeCloseTo(-FLOAT_PX, 0);
    await pass(FLOAT_MS / 2);
    expect(moved('invite-float')).toBeCloseTo(0, 0);
    // Still going, waves later.
    await pass(FLOAT_MS * 5 + FLOAT_MS / 2);
    expect(moved('invite-float')).toBeCloseTo(-FLOAT_PX, 0);
  });

  it('is one smooth wave: still at both ends, highest in the middle', () => {
    expect(floatLift(0)).toBeCloseTo(0);
    expect(floatLift(0.5)).toBeCloseTo(-FLOAT_PX);
    expect(floatLift(1)).toBeCloseTo(0);
  });

  it('stays still with "Remove animations" on', async () => {
    reduceMotion.mockResolvedValue(true);
    await open(<SignInLandingScreen />);
    await pass(FLOAT_MS / 2);
    expect(moved('invite-float')).toBeCloseTo(0);
  });

  it('goes back to rest when the setting is turned on while open', async () => {
    await open(<SignInLandingScreen />);
    await pass(FLOAT_MS / 2);
    expect(moved('invite-float')).toBeLessThan(-1);
    // The phone tells every screen part that listens.
    const listeners = jest
      .mocked(AccessibilityInfo.addEventListener)
      .mock.calls.filter(([event]) => event === 'reduceMotionChanged')
      .map(([, changed]) => changed as unknown as (on: boolean) => void);
    expect(listeners.length).toBeGreaterThan(0);
    await act(async () => listeners.forEach((changed) => changed(true)));
    await pass(FLOAT_MS);
    expect(moved('invite-float')).toBeCloseTo(0);
  });
});

describe('1d: the welcome card', () => {
  it('rises in, then the punch fills, once and in under a second', async () => {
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

    // Once: drawing the screen again does not play it again.
    await view.rerender(
      <AuthProvider client={fakeSupabase().client}>
        <SignInWelcomeScreen />
      </AuthProvider>,
    );
    await pass(16);
    expect(styleOf('card-entrance').opacity).toBeCloseTo(1);
    expect(styleOf('punch-fill').opacity).toBeCloseTo(1);
  });

  it('is the still card with "Remove animations" on', async () => {
    reduceMotion.mockResolvedValue(true);
    await open(<SignInWelcomeScreen />);
    await pass(16);
    expect(styleOf('card-entrance').opacity).toBe(1);
    expect(moved('card-entrance')).toBeCloseTo(0);
    expect(styleOf('punch-fill').opacity).toBe(1);
  });
});
