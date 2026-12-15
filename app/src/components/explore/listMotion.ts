// How rows in the ranked list and search come and go (canvas Motion, "Filter", "Rows added" and
// "Rows removed"), as Reanimated layout animations on the UI thread: opacity and position only.
// A filter fades the cafés it leaves out (fast, in), then the rest close up on the camera spring;
// rows that come back fade in and rise 8 (standard, out). Less motion: 120 ms fades, no movement.
import {
  LinearTransition,
  ReduceMotion,
  type EntryExitAnimationFunction,
} from 'react-native-reanimated';

import { easing, fadeTo, springConfig, timeTo } from '../../lib/motion';
import { duration } from '../../theme';
import { ARRIVE_RISE } from '../ui';

/** A row arriving: it fades in and rises 8 to its place, or only fades with less motion. */
export function rowEntering(reduced: boolean): EntryExitAnimationFunction {
  return () => {
    'worklet';
    if (reduced) {
      return { initialValues: { opacity: 0 }, animations: { opacity: fadeTo(1) } };
    }
    return {
      initialValues: { opacity: 0, transform: [{ translateY: ARRIVE_RISE }] },
      animations: {
        opacity: timeTo(1, duration.standard, easing.out),
        transform: [{ translateY: timeTo(0, duration.standard, easing.out) }],
      },
    };
  };
}

/** A row a filter leaves out fades away: fast, in; or 120 ms with less motion. */
export function rowExiting(reduced: boolean): EntryExitAnimationFunction {
  return () => {
    'worklet';
    return {
      initialValues: { opacity: 1 },
      animations: { opacity: reduced ? fadeTo(0) : timeTo(0, duration.fast, easing.in) },
    };
  };
}

/** The rows that stay close up after the others fade: the camera spring; a cut with less motion. */
export function rowLayout(reduced: boolean): LinearTransition | undefined {
  if (reduced) return undefined;
  const { stiffness, damping, mass } = springConfig('camera');
  return LinearTransition.springify()
    .stiffness(stiffness)
    .damping(damping)
    .mass(mass)
    .delay(duration.fast)
    .reduceMotion(ReduceMotion.Never);
}
