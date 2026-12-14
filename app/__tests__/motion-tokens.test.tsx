// The motion tokens (D56, canvas Motion), the spring conversion, and the shared press.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Animated, StyleSheet, Text } from 'react-native';

import { Button, PressableScale } from '../src/components/ui';
import { haptics } from '../src/lib/haptics';
import { easing, springTo } from '../src/lib/motion';
import {
  curve,
  duration,
  FLICK_SPEED,
  MAP_DECAY,
  moments,
  press,
  rubberBand,
  springPhysics,
  springs,
} from '../src/theme';

// The real Animated on its JavaScript driver, so the press can be watched (see motion.test.tsx).
jest.mock('react-native/Libraries/Animated/AnimatedMock', () =>
  jest.requireActual('react-native/Libraries/Animated/AnimatedImplementation'),
);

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

async function pass(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

describe('Motion tokens', () => {
  it('has the durations, curves and press from CLAUDE.md', () => {
    expect(duration).toEqual({ instant: 0, fast: 120, standard: 240, slow: 400, stagger: 80 });
    expect(curve).toEqual({ out: [0.2, 0, 0, 1], inOut: [0.4, 0, 0.2, 1], in: [0.4, 0, 1, 1] });
    expect(press).toEqual({ scale: 0.97, opacity: 0.88, cancelDistance: 8 });
    expect(FLICK_SPEED).toBe(500);
    expect(MAP_DECAY).toBe(0.997);
    expect(rubberBand).toEqual({ sheet: 0.3, street: 0.35, map: 0.55, mapMax: 64 });
    expect(moments).toMatchObject({
      routeMs: 400,
      punchCupMs: 240,
      punchStaggerMs: 80,
      xpCountMs: 400,
    });
  });

  it('has every named spring as response and damping ratio', () => {
    expect(springs).toEqual({
      sheet: { response: 0.38, dampingRatio: 0.9 },
      street: { response: 0.42, dampingRatio: 0.86 },
      camera: { response: 0.5, dampingRatio: 1 },
      page: { response: 0.36, dampingRatio: 1 },
      morph: { response: 0.6, dampingRatio: 1 },
      snap: { response: 0.26, dampingRatio: 0.92 },
    });
  });

  it('eases out fast and in slow, and keeps linear straight', () => {
    expect(easing.out(0)).toBe(0);
    expect(easing.out(1)).toBe(1);
    expect(easing.out(0.25)).toBeGreaterThan(0.5);
    expect(easing.in(0.25)).toBeLessThan(0.25);
    expect(easing.linear(0.3)).toBeCloseTo(0.3);
  });
});

describe('Spring conversion', () => {
  // The Motion board lists stiffness and damping for a mass of 1, rounded.
  it.each([
    ['sheet', 273, 29.8],
    ['street', 224, 25.7],
    ['camera', 158, 25.1],
    ['page', 305, 34.9],
    ['morph', 110, 20.9],
    ['snap', 584, 44.5],
  ] as const)('turns the %s spring into stiffness %d and damping %d', (name, k, c) => {
    const { stiffness, damping, mass } = springPhysics(springs[name]);
    expect(mass).toBe(1);
    expect(Math.round(stiffness)).toBe(k);
    expect(Math.round(damping * 10) / 10).toBe(c);
  });

  it('follows the physics: response is one undamped swing, ratio 1 is critical damping', () => {
    const { stiffness, damping, mass } = springPhysics({ response: 0.5, dampingRatio: 1 });
    // Period 2π√(m/k) equals the response.
    expect(2 * Math.PI * Math.sqrt(mass / stiffness)).toBeCloseTo(0.5);
    // Critical damping: c = 2√(km).
    expect(damping).toBeCloseTo(2 * Math.sqrt(stiffness * mass));
    // Mass scales both.
    expect(springPhysics({ response: 0.5, dampingRatio: 1 }, 2).stiffness).toBeCloseTo(
      stiffness * 2,
    );
  });

  it('hands Animated.spring the converted spring on the native driver', () => {
    const spring = jest.spyOn(Animated, 'spring');
    springTo(new Animated.Value(0), 1, 'page');
    expect(spring).toHaveBeenCalledWith(expect.anything(), {
      toValue: 1,
      ...springPhysics(springs.page),
      useNativeDriver: true,
    });
  });
});

describe('Haptics', () => {
  it('names light, medium, success and warning, all silent until the next build', () => {
    for (const kind of ['light', 'medium', 'success', 'warning'] as const) {
      expect(haptics[kind]()).toBeUndefined();
    }
  });
});

describe('The shared press', () => {
  const look = () => {
    const style = StyleSheet.flatten(screen.getByTestId('target').props.style);
    return { scale: style.transform[0].scale, opacity: style.opacity };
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

  it('goes to 97% and 88% opacity at once on press-in, and back in 120 ms', async () => {
    await openTarget();
    expect(look()).toEqual({ scale: 1, opacity: 1 });
    const target = screen.getByTestId('target');
    await fireEvent(target, 'pressIn');
    // No time passes: the first frame.
    expect(look()).toEqual({ scale: 0.97, opacity: 0.88 });
    await fireEvent(target, 'pressOut');
    await pass(60);
    expect(look().opacity).toBeGreaterThan(0.88);
    expect(look().opacity).toBeLessThan(1);
    await pass(60);
    expect(look()).toEqual({ scale: 1, opacity: 1 });
  });

  it('cancels when the finger moves 8 points: it comes back and does nothing', async () => {
    const onPress = await openTarget();
    const target = screen.getByTestId('target');
    await fireEvent(target, 'touchStart', touch(100, 100));
    await fireEvent(target, 'pressIn');
    await fireEvent(target, 'touchMove', touch(104, 104));
    // 5.7 points: still pressed.
    expect(look()).toEqual({ scale: 0.97, opacity: 0.88 });
    await fireEvent(target, 'touchMove', touch(100, 108));
    await pass(120);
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
    await fireEvent(screen.getByTestId('target'), 'pressIn');
    expect(look()).toEqual({ scale: 1, opacity: 0.88 });
  });

  it('is what the shared button presses with, keeping the canvas fill', async () => {
    await render(<Button label="Go" testID="target" previewState="pressed" />);
    await pass(0);
    expect(look()).toEqual({ scale: 0.97, opacity: 0.88 });
  });
});
