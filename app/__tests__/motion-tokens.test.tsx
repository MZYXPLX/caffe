// The motion kit (D56, canvas Motion): the tokens, the springs Reanimated gets, reduced motion,
// the shared press on Gesture Handler, and the haptics.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { AccessibilityInfo, Platform, Text } from 'react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';

import { Button, PressableScale, pressLook } from '../src/components/ui';
import { androidEffect, haptics } from '../src/lib/haptics';
import {
  arriveTo,
  ease,
  isFlick,
  settleTo,
  springConfig,
  stretch,
  timeTo,
} from '../src/lib/motion';
import {
  curve,
  duration,
  FLICK_SPEED,
  mapMotion,
  moments,
  press,
  rubberBand,
  SHEET_GO_ON,
  springPhysics,
  springs,
} from '../src/theme';
import { drawnStyle } from '../testing/screenJson';

const reduceMotion = jest.mocked(AccessibilityInfo.isReduceMotionEnabled);

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  reduceMotion.mockResolvedValue(false);
});
afterEach(() => {
  jest.useRealTimers();
});

/** Moves the clock, its timers and the animations on. */
async function pass(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

describe('Motion tokens', () => {
  it('has the durations, curves, press, flick and stretch from CLAUDE.md', () => {
    expect(duration).toEqual({ instant: 0, fast: 120, standard: 240, slow: 400, stagger: 80 });
    expect(curve).toEqual({ out: [0.2, 0, 0, 1], inOut: [0.4, 0, 0.2, 1], in: [0.4, 0, 1, 1] });
    expect(press).toEqual({ scale: 0.97, opacity: 0.88, cancelDistance: 8 });
    expect(FLICK_SPEED).toBe(500);
    expect(rubberBand).toEqual({ sheet: 0.3, map: 0.35, mapMaxRows: 0.5 });
    expect(mapMotion).toEqual({ rowStep: 96, flickMaxCafes: 3 });
    expect(SHEET_GO_ON).toBe(0.4);
    expect(moments).toMatchObject({ punchCupMs: 240, punchStaggerMs: 80, xpCountMs: 400 });
  });

  it('has the four named springs as response and damping ratio', () => {
    expect(springs).toEqual({
      sheet: { response: 0.38, dampingRatio: 0.9 },
      camera: { response: 0.5, dampingRatio: 1 },
      page: { response: 0.36, dampingRatio: 1 },
      snap: { response: 0.26, dampingRatio: 0.92 },
    });
  });

  it('eases out fast and in slow, and keeps linear straight', () => {
    expect(ease.out(0)).toBe(0);
    expect(ease.out(1)).toBe(1);
    expect(ease.out(0.25)).toBeGreaterThan(0.5);
    expect(ease.in(0.25)).toBeLessThan(0.25);
    expect(ease.linear(0.3)).toBeCloseTo(0.3);
  });
});

describe('Springs', () => {
  // The Motion board lists stiffness and damping for a mass of 1, rounded.
  it.each([
    ['sheet', 273, 29.8],
    ['camera', 158, 25.1],
    ['page', 305, 34.9],
    ['snap', 584, 44.5],
  ] as const)('turns the %s spring into stiffness %d and damping %d', (name, k, c) => {
    const { stiffness, damping, mass } = springPhysics(springs[name]);
    expect(mass).toBe(1);
    expect(Math.round(stiffness)).toBe(k);
    expect(Math.round(damping * 10) / 10).toBe(c);
  });

  it('follows the physics: response is one undamped swing, ratio 1 is critical damping', () => {
    const { stiffness, damping, mass } = springPhysics({ response: 0.5, dampingRatio: 1 });
    expect(2 * Math.PI * Math.sqrt(mass / stiffness)).toBeCloseTo(0.5);
    expect(damping).toBeCloseTo(2 * Math.sqrt(stiffness * mass));
  });

  it('hands Reanimated the token spring, carrying the flick speed, and never cuts by itself', () => {
    const config = springConfig('sheet', -900);
    expect(config).toMatchObject({ ...springPhysics(springs.sheet), velocity: -900 });
    // The app decides about reduced motion itself (useReduceMotion): "never" lets it.
    expect(config.reduceMotion).toBe('never');
  });
});

describe('Reduced motion', () => {
  it('settles with a cut, and arrives with a 120 ms fade', () => {
    expect(settleTo(96, 'camera', true)).toBe(96);
    expect(typeof settleTo(96, 'camera', false, 800)).toBe('object');
    // A fade is a timing of 120 ms; the spring is not.
    const fade = arriveTo(1, 'page', true) as unknown as { toValue: number };
    const fadeTiming = timeTo(1, duration.fast) as unknown as { toValue: number };
    expect(JSON.stringify(fade)).toBe(JSON.stringify(fadeTiming));
  });
});

describe('Flick and stretch', () => {
  it('counts as a flick only past 500 points a second, either way', () => {
    expect(isFlick(500)).toBe(false);
    expect(isFlick(501)).toBe(true);
    expect(isFlick(-700)).toBe(true);
  });

  it('stretches a share of the finger, up to a limit either way', () => {
    expect(stretch(100, rubberBand.sheet)).toBeCloseTo(30);
    expect(stretch(-100, rubberBand.map, 48)).toBeCloseTo(-35);
    expect(stretch(400, rubberBand.map, 48)).toBe(48);
    expect(stretch(-400, rubberBand.map, 48)).toBe(-48);
  });
});

describe('Haptics', () => {
  const os = Platform.OS;
  afterEach(() => {
    Platform.OS = os;
  });

  it('plays light, medium, success and warning as iOS impacts and notices', () => {
    Platform.OS = 'ios';
    haptics.light();
    haptics.medium();
    expect(Haptics.impactAsync).toHaveBeenNthCalledWith(1, Haptics.ImpactFeedbackStyle.Light);
    expect(Haptics.impactAsync).toHaveBeenNthCalledWith(2, Haptics.ImpactFeedbackStyle.Medium);
    haptics.success();
    haptics.warning();
    expect(Haptics.notificationAsync).toHaveBeenNthCalledWith(
      1,
      Haptics.NotificationFeedbackType.Success,
    );
    expect(Haptics.notificationAsync).toHaveBeenNthCalledWith(
      2,
      Haptics.NotificationFeedbackType.Warning,
    );
    expect(Haptics.performAndroidHapticsAsync).not.toHaveBeenCalled();
  });

  it('asks Android for system feedback, which follows the phone’s touch feedback setting', () => {
    Platform.OS = 'android';
    haptics.success();
    expect(Haptics.performAndroidHapticsAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it('maps each haptic to an Android effect, with older phones falling back', () => {
    expect(androidEffect('light', 34)).toBe(Haptics.AndroidHaptics.Context_Click);
    expect(androidEffect('medium', 34)).toBe(Haptics.AndroidHaptics.Long_Press);
    expect(androidEffect('success', 30)).toBe(Haptics.AndroidHaptics.Confirm);
    expect(androidEffect('warning', 30)).toBe(Haptics.AndroidHaptics.Reject);
    expect(androidEffect('success', 29)).toBe(Haptics.AndroidHaptics.Virtual_Key);
    expect(androidEffect('warning', 29)).toBe(Haptics.AndroidHaptics.Long_Press);
  });

  it('never shows an error when the phone has no haptics', async () => {
    jest.mocked(Haptics.impactAsync).mockRejectedValueOnce(new Error('no motor'));
    Platform.OS = 'ios';
    expect(() => haptics.light()).not.toThrow();
    await pass(0);
  });
});

describe('The shared press', () => {
  const look = () => {
    const style = drawnStyle(screen.getByTestId('target')) as {
      opacity: number;
      transform: { scale: number }[];
    };
    return { scale: style.transform[0]!.scale, opacity: style.opacity };
  };
  const touch = (x: number, y: number) => ({ nativeEvent: { pageX: x, pageY: y } });

  async function openTarget(onPress = jest.fn()) {
    await render(
      <PressableScale testID="target" accessibilityRole="button" onPress={onPress}>
        <Text>Go</Text>
      </PressableScale>,
    );
    await pass(0);
    return onPress;
  }

  it('draws 97% and 88% opacity when pressed, and only the opacity with less motion', () => {
    expect(pressLook(0, true)).toEqual({ opacity: 1, transform: [{ scale: 1 }] });
    expect(pressLook(1, true)).toEqual({ opacity: 0.88, transform: [{ scale: 0.97 }] });
    expect(pressLook(1, false)).toEqual({ opacity: 0.88, transform: [{ scale: 1 }] });
  });

  it('goes to the pressed look on the first frame of a touch, and back in 120 ms', async () => {
    await openTarget();
    expect(look()).toEqual({ scale: 1, opacity: 1 });
    const tap = createGestureController('target-press');
    tap.begin();
    // One frame.
    await pass(16);
    expect(look()).toEqual({ scale: 0.97, opacity: 0.88 });
    tap.end();
    await pass(60);
    expect(look().opacity).toBeGreaterThan(0.88);
    expect(look().opacity).toBeLessThan(1);
    await pass(80);
    expect(look()).toEqual({ scale: 1, opacity: 1 });
  });

  it('comes back when the finger moves 8 points: the tap fails and the press does nothing', async () => {
    const onPress = await openTarget();
    const target = screen.getByTestId('target');
    const tap = createGestureController('target-press');
    tap.begin();
    await fireEvent(target, 'touchStart', touch(100, 100));
    await fireEvent(target, 'pressIn');
    await fireEvent(target, 'touchMove', touch(104, 104));
    await pass(16);
    // 5.7 points: still pressed.
    expect(look()).toEqual({ scale: 0.97, opacity: 0.88 });
    // Gesture Handler fails the tap at 8 points; the press under it is cancelled too.
    tap.fail();
    await fireEvent(target, 'touchMove', touch(100, 108));
    await pass(140);
    expect(look()).toEqual({ scale: 1, opacity: 1 });
    await fireEvent(target, 'pressOut');
    await fireEvent.press(target);
    expect(onPress).not.toHaveBeenCalled();
    // The next press works again, by touch or by screen reader.
    await fireEvent(target, 'touchEnd');
    await pass(0);
    await fireEvent.press(target);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('changes only the opacity when the phone asks for less motion', async () => {
    reduceMotion.mockResolvedValue(true);
    await openTarget();
    createGestureController('target-press').begin();
    await pass(16);
    expect(look()).toEqual({ scale: 1, opacity: 0.88 });
  });

  it('is what the shared button presses with, keeping the canvas fill', async () => {
    await render(<Button label="Go" testID="target" previewState="pressed" />);
    await pass(16);
    expect(look()).toEqual({ scale: 0.97, opacity: 0.88 });
  });
});
