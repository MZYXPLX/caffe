import { useEffect, useState, type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

import { fadeTo, springTo } from '../../lib/motion';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { duration } from '../../theme';

/** How far a card rises as it arrives (canvas Motion, "Rows added"). */
export const ARRIVE_RISE = 8;

/**
 * A card arriving on a page (canvas Motion, "Rows added", on the page spring): it fades in and
 * rises 8 to its place, 80 ms after the card before it (`order`). When the phone asks for less
 * motion it fades in over 120 ms, all at once. On the native driver: opacity and position only.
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
  const [shown] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduceMotion === null) return;
    const arriving = reduceMotion
      ? fadeTo(shown, 1)
      : Animated.sequence([Animated.delay(order * duration.stagger), springTo(shown, 1, 'page')]);
    arriving.start();
    return () => arriving.stop();
  }, [reduceMotion, shown, order]);

  const moving = reduceMotion === false;
  // In full before the spring is half way, so the card is readable while it settles.
  const opacity = moving
    ? shown.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] })
    : shown;
  const translateY = moving
    ? shown.interpolate({ inputRange: [0, 1], outputRange: [ARRIVE_RISE, 0] })
    : 0;

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]} testID={testID}>
      {children}
    </Animated.View>
  );
}
