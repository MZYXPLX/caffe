import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { arriveTo } from '../../lib/motion';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { duration } from '../../theme';

/** How far a card rises as it arrives (canvas Motion, "Rows added"). */
export const ARRIVE_RISE = 8;

/**
 * A card arriving on a page (canvas Motion, "Rows added", on the page spring): it fades in and
 * rises 8 to its place, 80 ms after the card before it (`order`). When the phone asks for less
 * motion it fades in over 120 ms, all at once. On the UI thread: opacity and position only.
 */
export function Arrive({
  order = 0,
  style,
  children,
  testID,
}: {
  order?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  testID?: string;
}) {
  const reduceMotion = useReduceMotion();
  const shown = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion === null) return;
    shown.set(arriveTo(1, 'page', reduceMotion, order * duration.stagger));
  }, [reduceMotion, shown, order]);

  const moving = reduceMotion === false;
  const look = useAnimatedStyle(() => ({
    // In full before the spring is half way, so the card is readable while it settles.
    opacity: moving ? interpolate(shown.value, [0, 0.5, 1], [0, 1, 1]) : shown.value,
    transform: [{ translateY: moving ? interpolate(shown.value, [0, 1], [ARRIVE_RISE, 0]) : 0 }],
  }));

  return (
    <Animated.View style={[style, look]} testID={testID}>
      {children}
    </Animated.View>
  );
}
