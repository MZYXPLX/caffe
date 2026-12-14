// The motion tokens (theme/motion.ts) as React Native `Animated` needs them. Until gesture and
// animation packages arrive with the next build, everything runs on `Animated` with the native
// driver, and animates only transform and opacity.
import { Animated, Easing, type EasingFunction } from 'react-native';

import { curve, duration, springPhysics, springs, type Curve, type SpringName } from '../theme';

const bezier = ([x1, y1, x2, y2]: Curve) => Easing.bezier(x1, y1, x2, y2);

/** The easing curves as functions. */
export const easing: Record<keyof typeof curve | 'linear', EasingFunction> = {
  out: bezier(curve.out),
  inOut: bezier(curve.inOut),
  in: bezier(curve.in),
  linear: Easing.linear,
};

/** `Animated.spring` settings for a named spring, on the native driver. */
export function springTo(
  value: Animated.Value,
  toValue: number,
  name: SpringName,
): Animated.CompositeAnimation {
  return Animated.spring(value, {
    toValue,
    ...springPhysics(springs[name]),
    useNativeDriver: true,
  });
}

/** A timed change on the native driver. */
export function timeTo(
  value: Animated.Value,
  toValue: number,
  ms: number,
  ease: EasingFunction = easing.out,
  delay = 0,
): Animated.CompositeAnimation {
  return Animated.timing(value, {
    toValue,
    duration: ms,
    easing: ease,
    delay,
    useNativeDriver: true,
  });
}

/** The reduced-motion change: a 120 ms fade, or a cut. */
export function fadeTo(value: Animated.Value, toValue: number): Animated.CompositeAnimation {
  return timeTo(value, toValue, duration.fast, easing.out);
}
