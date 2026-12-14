import { useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { easing, timeTo } from '../../lib/motion';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { duration, press } from '../../theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type State = { pressed: boolean };

export type PressableScaleProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle> | ((state: State) => StyleProp<ViewStyle>);
  children?: ReactNode | ((state: State) => ReactNode);
  /** Gallery only: hold the pressed look without a finger on it. */
  showPressed?: boolean;
};

const distance = (a: { x: number; y: number }, event: GestureResponderEvent) =>
  Math.hypot(event.nativeEvent.pageX - a.x, event.nativeEvent.pageY - a.y);

/**
 * The shared press (canvas Motion, "Press"): on the first frame of a touch the target goes to
 * 97% and 88% opacity, and on release it comes back in 120 ms, ease out. Moving 8 points cancels
 * the press: it comes back and does nothing. When the phone asks for less motion, only the
 * opacity changes. On the native driver: scale and opacity only.
 */
export function PressableScale({
  style,
  children,
  showPressed = false,
  disabled,
  onPress,
  onPressIn,
  onPressOut,
  onTouchStart,
  onTouchMove,
  onTouchEnd,
  onTouchCancel,
  ...rest
}: PressableScaleProps) {
  const reduceMotion = useReduceMotion();
  const [held] = useState(() => new Animated.Value(showPressed ? 1 : 0));
  const [touching, setTouching] = useState(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const holding = useRef(false);
  const cancelled = useRef(false);

  const letGo = () => {
    holding.current = false;
    setTouching(false);
    timeTo(held, 0, duration.fast, easing.out).start();
  };
  // A touch that became a drag must not block the next press, by touch or screen reader.
  const settle = () => {
    origin.current = null;
    setTimeout(() => {
      cancelled.current = false;
    }, 0);
  };

  const pressed = !disabled && (touching || showPressed);
  const scale = held.interpolate({
    inputRange: [0, 1],
    // Until the phone has said whether it wants less motion, keep still: opacity only.
    outputRange: [1, reduceMotion === false ? press.scale : 1],
  });
  const opacity = held.interpolate({ inputRange: [0, 1], outputRange: [1, press.opacity] });

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onTouchStart={(event: GestureResponderEvent) => {
        origin.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
        cancelled.current = false;
        onTouchStart?.(event);
      }}
      onTouchMove={(event: GestureResponderEvent) => {
        const from = origin.current;
        if (from && holding.current && distance(from, event) >= press.cancelDistance) {
          cancelled.current = true;
          letGo();
        }
        onTouchMove?.(event);
      }}
      onTouchEnd={(event: GestureResponderEvent) => {
        settle();
        onTouchEnd?.(event);
      }}
      onTouchCancel={(event: GestureResponderEvent) => {
        settle();
        onTouchCancel?.(event);
      }}
      onPressIn={(event) => {
        if (!cancelled.current) {
          holding.current = true;
          held.stopAnimation();
          held.setValue(1);
          setTouching(true);
        }
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        if (holding.current) letGo();
        onPressOut?.(event);
      }}
      onPress={(event) => {
        if (!cancelled.current) onPress?.(event);
      }}
      style={[
        typeof style === 'function' ? style({ pressed }) : style,
        { opacity, transform: [{ scale }] },
      ]}
    >
      {typeof children === 'function' ? children({ pressed }) : children}
    </AnimatedPressable>
  );
}
