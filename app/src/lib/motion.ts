// The motion kit: the tokens (theme/motion.ts) as Reanimated animations, so every movement runs
// on the UI thread and can be caught mid-way. Only position, scale and opacity animate.
//
// Each animation here is a worklet: it can be started from a gesture on the UI thread or from
// React. The app decides about reduced motion itself (useReduceMotion), so these never cut on
// their own; `settleTo` and `arriveTo` take the setting and give the reduced version.
import {
  Easing,
  ReduceMotion,
  withDelay,
  withSpring,
  withTiming,
  type AnimationCallback,
  type EasingFunction,
  type EasingFunctionFactory,
} from 'react-native-reanimated';

import { curve, duration, FLICK_SPEED, springPhysics, springs, type SpringName } from '../theme';

/** The easing curves, for `withTiming`. */
export const easing: Record<keyof typeof curve | 'linear', EasingFunction | EasingFunctionFactory> =
  {
    out: Easing.bezier(...curve.out),
    inOut: Easing.bezier(...curve.inOut),
    in: Easing.bezier(...curve.in),
    linear: Easing.linear,
  };

/** The easing curves as plain functions of progress, 0 to 1. */
export const ease: Record<keyof typeof curve | 'linear', (t: number) => number> = {
  out: Easing.bezierFn(...curve.out),
  inOut: Easing.bezierFn(...curve.inOut),
  in: Easing.bezierFn(...curve.in),
  linear: (t: number) => {
    'worklet';
    return t;
  },
};

/** What `withSpring` takes for a named spring, starting at a speed in points a second. */
export function springConfig(name: SpringName, velocity = 0) {
  'worklet';
  return { ...springPhysics(springs[name]), velocity, reduceMotion: ReduceMotion.Never };
}

/** Of the spring's whole energy: about three thousandths of the way, a point or so. */
const ARRIVED = 1e-5;

/**
 * The same for a spring that something waits for: the page that comes once the sheet has arrived, or the
 * map's card once it has gone. A spring counts as done only when the last hundredth of a point is gone, a
 * quarter of a second after the eye has seen it arrive. This one is done within a point of its place.
 */
export function handOverSpring(name: SpringName, velocity = 0) {
  'worklet';
  return { ...springConfig(name, velocity), energyThreshold: ARRIVED };
}

/** A named spring to `to`, carrying the speed the finger left it with. */
export function springTo(to: number, name: SpringName, velocity = 0) {
  'worklet';
  return withSpring(to, springConfig(name, velocity));
}

/**
 * A timed change, ease out unless said otherwise, after an optional delay. `onDone` is a worklet
 * told whether the change finished or was interrupted.
 */
export function timeTo<T extends number | number[]>(
  to: T,
  ms: number,
  curveFn: EasingFunction | EasingFunctionFactory = easing.out,
  delay = 0,
  onDone?: AnimationCallback,
) {
  'worklet';
  const timing = withTiming(
    to,
    { duration: ms, easing: curveFn, reduceMotion: ReduceMotion.Never },
    onDone,
  );
  return delay > 0 ? withDelay(delay, timing, ReduceMotion.Never) : timing;
}

/** The reduced-motion change, and every fade: 120 ms, ease out. */
export function fadeTo<T extends number | number[]>(to: T) {
  'worklet';
  return timeTo(to, duration.fast, easing.out);
}

/**
 * Something moving to where it settles: on its spring, or a cut when the phone asks for less
 * motion (canvas Motion, "Reduced motion": no spring and no momentum).
 */
export function settleTo(to: number, name: SpringName, reduced: boolean, velocity = 0) {
  'worklet';
  return reduced ? to : springTo(to, name, velocity);
}

/** Something arriving: on its spring, or a 120 ms fade when the phone asks for less motion. */
export function arriveTo(to: number, name: SpringName, reduced: boolean, delay = 0) {
  'worklet';
  if (reduced) return fadeTo(to);
  const spring = springTo(to, name);
  return delay > 0 ? withDelay(delay, spring, ReduceMotion.Never) : spring;
}

/**
 * How far something moves when dragged `over` past its end: a share of the finger, at most `max`
 * either way (canvas Motion, "rubber band").
 */
export function stretch(over: number, share: number, max = Infinity): number {
  'worklet';
  const moved = over * share;
  return Math.max(-max, Math.min(max, moved));
}

/**
 * Where a surface is under the finger: one to one between its two ends, and past them a share of the way.
 * Caught outside them, still on its way in or out, it goes on from there and does not jump.
 */
export function underFinger(
  { from, moved }: { from: number; moved: number },
  { low, high }: { low: number; high: number },
  share: number,
): number {
  'worklet';
  const at = from + moved;
  const top = Math.min(low, from);
  const bottom = Math.max(high, from);
  if (at < top) return top - stretch(top - at, share);
  if (at > bottom) return bottom + stretch(at - bottom, share);
  return at;
}

/** Whether a release was a flick: faster than 500 points a second, either way. */
export function isFlick(velocity: number): boolean {
  'worklet';
  return Math.abs(velocity) > FLICK_SPEED;
}
