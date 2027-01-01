// A banner over the top of the screen: a push that arrives while the app is open, and in dev and
// staging the simulated world's messages. Whoever draws it takes it away again.
import { useEffect, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { easing, fadeTo, springConfig, timeTo, underFinger } from '../lib/motion';
import { useReduceMotion } from '../lib/useReduceMotion';
import { borderWidth, colors, duration, radii, screenGutter, space } from '../theme';
import { FLICK_SPEED, rubberBand } from '../theme/motion';
import { Text } from './ui';

export type BannerProps = {
  /** A line over the title: who it is from. */
  from?: string;
  title?: string | null;
  text: string;
  hint: string;
  /** Cuts a long title at two lines and the text at three, so a large text size leaves the screen. */
  short?: boolean;
  onPress: () => void;
  testID?: string;
};

export function BannerCard({ from, title, text, hint, short, onPress, testID }: BannerProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLiveRegion="polite"
      accessibilityLabel={[from, title, text].filter(Boolean).join('. ')}
      accessibilityHint={hint}
      onPress={onPress}
      style={styles.card}
    >
      {from ? (
        <Text variant="label" color="textMuted">
          {from}
        </Text>
      ) : null}
      {title ? (
        <Text weight="semibold" numberOfLines={short ? 2 : undefined}>
          {title}
        </Text>
      ) : null}
      <Text variant="small" numberOfLines={short ? 3 : undefined}>
        {text}
      </Text>
    </Pressable>
  );
}

/** Before it has been measured: more than a banner is tall, so nothing of it shows as it starts. */
const TALL = 260;
/** Pushed up this far, it goes. */
const PUSHED = 24;

/**
 * The banner in its place: it slides down from above the screen and leaves the way it came, `stays` ms later
 * or when it is pushed up. A finger on it holds it. With less motion it fades (canvas Motion, "In-app
 * banner"). Give it a `key` of its own for each message, so that the next one slides in too.
 */
export function TopBanner({
  stays,
  onGone,
  ...props
}: BannerProps & {
  /** From the moment it comes until it is gone. */
  stays: number;
  onGone: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const still = useReduceMotion();
  const top = insets.top + space[2];

  const y = useSharedValue(-TALL - top);
  const seen = useSharedValue(1);
  const grab = useSharedValue(0);
  /** How far up it is out of sight, and whether to fade in place of moving. */
  const now = useSharedValue({ away: -TALL - top, still: false });
  const height = useRef(TALL);
  useEffect(() => {
    if (still === null) return;
    now.set({ away: -height.current - top, still });
    requestAnimationFrame(() => requestAnimationFrame(() => console.warn(`BANNER up ${Date.now()}`)));
    if (!still) y.set(withSpring(0, springConfig('sheet')));
    else {
      seen.set(0);
      y.set(0);
      seen.set(fadeTo(1));
    }
  }, [still, top, now, y, seen]);

  const gone = useRef(onGone);
  useEffect(() => {
    gone.current = onGone;
  });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Tapped, it is taken away while the finger is still going up: nothing of it may come later. */
  const here = useRef(false);
  const { hold, wait, config } = useMemo(() => {
    const done = () => {
      console.warn(`BANNER gone ${Date.now()}`);
      gone.current();
    };
    const leave = () => {
      'worklet';
      const { away, still: fades } = now.value;
      const ms = fades ? duration.fast : duration.standard;
      if (!fades) y.set(timeTo(away, ms, easing.in));
      seen.set(
        timeTo(0, ms, easing.in, 0, (finished) => {
          // Its own mark: `leave` also runs from the timer, and there nothing else makes this a worklet.
          'worklet';
          if (finished) scheduleOnRN(done);
        }),
      );
    };
    const letIn = () => clearTimeout(timer.current);
    const goOn = () => {
      clearTimeout(timer.current);
      if (!here.current) return;
      timer.current = setTimeout(leave, stays - duration.standard);
    };
    return {
      hold: letIn,
      wait: goOn,
      config: {
        testID: 'banner-pan',
        activeOffsetY: [-8, 8] as [number, number],
        failOffsetX: [-20, 20] as [number, number],
        onBegin: () => {
          'worklet';
          scheduleOnRN(letIn);
        },
        onActivate: () => {
          'worklet';
          grab.set(y.value);
        },
        onUpdate: (event: { translationY: number }) => {
          'worklet';
          const drag = { from: grab.value, moved: event.translationY };
          y.set(
            underFinger(drag, { low: -Infinity, high: 0 }, now.value.still ? 0 : rubberBand.sheet),
          );
        },
        onDeactivate: (event: { velocityY: number }) => {
          'worklet';
          if (y.value < -PUSHED || event.velocityY < -FLICK_SPEED) leave();
          else y.set(now.value.still ? 0 : withSpring(0, springConfig('sheet', event.velocityY)));
        },
        onFinalize: () => {
          'worklet';
          // On its way out it goes by itself.
          if (seen.value === 1) scheduleOnRN(goOn);
        },
      },
    };
  }, [stays, now, y, seen, grab]);
  useEffect(() => {
    here.current = true;
    wait();
    return () => {
      here.current = false;
      hold();
    };
  }, [wait, hold]);
  const pan = usePanGesture(config);
  const look = useAnimatedStyle(() => ({
    opacity: seen.value,
    transform: [{ translateY: y.value }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        pointerEvents="box-none"
        onLayout={(event) => {
          height.current = event.nativeEvent.layout.height;
          now.set({ away: -height.current - top, still: still ?? false });
        }}
        style={[styles.place, { top, left: gutter, right: gutter }, look]}
      >
        <BannerCard {...props} />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    zIndex: 10,
    elevation: 10,
  },
  card: {
    gap: space[1],
    minHeight: 48,
    paddingVertical: space[3],
    paddingHorizontal: space[4],
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.inner,
  },
});
