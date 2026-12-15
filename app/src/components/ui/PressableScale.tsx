import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { GestureDetector, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { easing, timeTo } from '../../lib/motion';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { duration, press } from '../../theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** A finger held this long still shows the press. The tap gesture gives up after it. */
const HOLD_LIMIT_MS = 60_000;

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
 * The look of a press, 0 (resting) to 1 (pressed): scale 1 to 0.97 and opacity 1 to 0.88. When
 * the phone asks for less motion, only the opacity changes.
 */
export function pressLook(held: number, scales: boolean) {
  'worklet';
  return {
    opacity: 1 - (1 - press.opacity) * held,
    transform: [{ scale: scales ? 1 - (1 - press.scale) * held : 1 }],
  };
}

/**
 * The shared press (canvas Motion, "Press"). The look runs on the UI thread from a Gesture Handler
 * tap: on the first frame of a touch the target goes to 97% and 88% opacity, and on release it
 * comes back in 120 ms, ease out. Moving 8 points cancels the press: it comes back and does
 * nothing. The tap never takes the touch, so the React Native press under it still decides what
 * happens, and screen readers press it as any button. Scale and opacity only.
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
  testID,
  ...rest
}: PressableScaleProps) {
  const reduceMotion = useReduceMotion();
  const held = useSharedValue(showPressed ? 1 : 0);
  const [touching, setTouching] = useState(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const holding = useRef(false);
  const cancelled = useRef(false);

  useEffect(() => {
    held.set(showPressed ? 1 : 0);
  }, [held, showPressed]);

  // Made only when it changes: Gesture Handler re-sends a new config to the phone each time.
  const tapConfig = useMemo(
    () => ({
      testID: testID ? `${testID}-press` : undefined,
      enabled: !disabled,
      maxDistance: press.cancelDistance,
      maxDuration: HOLD_LIMIT_MS,
      // Look only: the press below keeps the touch, on Android and iOS alike.
      cancelsJSResponder: false,
      cancelsTouchesInView: false,
      onBegin: () => {
        'worklet';
        held.set(1);
      },
      onFinalize: () => {
        'worklet';
        held.set(timeTo(0, duration.fast, easing.out));
      },
    }),
    [testID, disabled, held],
  );
  const tap = useTapGesture(tapConfig);

  // Until the phone has said whether it wants less motion, keep still: opacity only.
  const scales = reduceMotion === false;
  const look = useAnimatedStyle(() => pressLook(held.value, scales));

  const letGo = () => {
    holding.current = false;
    setTouching(false);
  };
  // A touch that became a drag must not block the next press, by touch or screen reader.
  const settle = () => {
    origin.current = null;
    setTimeout(() => {
      cancelled.current = false;
    }, 0);
  };

  const pressed = !disabled && (touching || showPressed);

  return (
    <GestureDetector gesture={tap}>
      <AnimatedPressable
        {...rest}
        testID={testID}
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
        style={[typeof style === 'function' ? style({ pressed }) : style, look]}
      >
        {typeof children === 'function' ? children({ pressed }) : children}
      </AnimatedPressable>
    </GestureDetector>
  );
}
