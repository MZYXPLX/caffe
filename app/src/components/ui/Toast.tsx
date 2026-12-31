import type { LucideIcon } from 'lucide-react-native';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { easing, timeTo } from '../../lib/motion';
import { borderWidth, colors, duration, radii, space, type ColorToken } from '../../theme';
import { Arrive } from './Arrive';
import { Icon } from './Icon';
import { Text } from './Text';

/** How long a toast stays (board 3.1). */
export const TOAST_MS = 4000;

/** 16 above the tab bar (board 3.1). Pages place the toast; this is the gap to keep. */
export const TOAST_GAP = space[4];

export type ToastTone = 'pink' | 'cyan' | 'white' | 'danger';

export type ToastProps = {
  message: string;
  /** The colour of what happened: pink for punches and rewards, cyan for XP, danger for errors. */
  tone?: ToastTone;
  icon: LucideIcon;
  /** Called after TOAST_MS. Leave it out to keep the toast (the gallery does). */
  onDone?: () => void;
  testID?: string;
};

/**
 * A short line after something happened. Surface fill with a 1px border in its tone, radius 16.
 * Read out at once: an error as an alert, anything else as a status.
 */
export function Toast({ message, tone = 'white', icon, onDone, testID }: ToastProps) {
  // It fades out over the last moment of its time (canvas Motion, "Toast").
  const left = useSharedValue(1);
  useEffect(() => {
    if (!onDone) return;
    const fade = setTimeout(
      () => left.set(timeTo(0, duration.fast, easing.in)),
      TOAST_MS - duration.fast,
    );
    const timer = setTimeout(onDone, TOAST_MS);
    return () => {
      clearTimeout(fade);
      clearTimeout(timer);
    };
  }, [onDone, left]);
  const leaving = useAnimatedStyle(() => ({ opacity: left.value }));

  const colour: ColorToken = tone;
  return (
    <Arrive>
      <Animated.View
        testID={testID}
        accessible
        accessibilityRole={tone === 'danger' ? 'alert' : 'text'}
        accessibilityLiveRegion={tone === 'danger' ? 'assertive' : 'polite'}
        accessibilityLabel={message}
        style={[styles.toast, { borderColor: colors[colour] }, leaving]}
      >
        <Icon icon={icon} size="inline" color={colour} />
        <Text variant="small" weight="semibold" style={styles.text}>
          {message}
        </Text>
      </Animated.View>
    </Arrive>
  );
}

const styles = StyleSheet.create({
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: 14,
    paddingHorizontal: space[4],
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderRadius: radii.inner,
  },
  text: {
    flex: 1,
  },
});
