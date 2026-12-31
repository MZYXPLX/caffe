import type { LucideIcon } from 'lucide-react-native';
import { X } from 'lucide-react-native';
import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fadeTo, springTo } from '../../lib/motion';
import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { PinnedActions, useOverflow } from '../counter/PinnedActions';
import { useSpaceAbove } from '../SampleDataFrame';
import { Icon, StaffBand, Text } from '../ui';
import { focusRingStyle, useFocusRing } from '../ui/focus';

/** What every shift screen is given. */
export type StaffScreen = {
  cafeName: string;
  /** The short name its card goes by: "Grove card". The full name where there is none. */
  cardName?: string;
  /** Every touch on the screen, for the idle lock. */
  onActivity: () => void;
  /** False when the phone asks for less motion: every staff change is then a cut (D56). */
  moves: boolean;
};

export type StaffFrameProps = Omit<StaffScreen, 'moves'> & {
  /** The band's button. */
  trailing?: ReactNode;
  /** A dialog over the whole screen, band included. Hides the rest from screen readers. */
  overlay?: ReactNode;
  children: ReactNode;
};

/** A shift screen in staff mode: the burgundy band, then the screen's own content. No tab bar. */
export function StaffFrame({ cafeName, onActivity, trailing, overlay, children }: StaffFrameProps) {
  return (
    <View style={styles.screen} onTouchStart={onActivity} testID="counter">
      <View
        style={styles.screen}
        accessibilityElementsHidden={Boolean(overlay)}
        importantForAccessibility={overlay ? 'no-hide-descendants' : 'auto'}
      >
        <StaffBand cafeName={cafeName} trailing={trailing} testID="counter-band" />
        {children}
      </View>
      {overlay}
    </View>
  );
}

export type StaffPageProps = StaffScreen & {
  /** The band's close button: its words for screen readers, and what it does. */
  close: { label?: string; onPress: () => void; disabled?: boolean; testID?: string };
  overlay?: ReactNode;
  /**
   * How it arrives (canvas Motion, "Staff mode"): the scan result rises over the camera; what
   * replaces a screen after a tap fades in, fast. A cut when the phone asks for less motion.
   */
  arrive?: 'rise' | 'fade';
  /** Room above the content. */
  top?: number;
  gap?: number;
  children: ReactNode;
  /** The screen's actions, at the bottom, and scrolled to when there is no room. */
  footer: ReactNode;
  /**
   * Keeps the actions in reach whatever the text size: they stay at the bottom, and only what is
   * above them scrolls.
   */
  pinned?: boolean;
  /** Why something did not happen, over the actions. Scrolled to when it comes. */
  said?: ReactNode;
  testID?: string;
};

/** A shift screen that scrolls, so the largest font and a small phone never clip it. */
export function StaffPage({
  cafeName,
  onActivity,
  moves,
  close,
  overlay,
  arrive = 'fade',
  top = space[6],
  gap = space[5],
  children,
  footer,
  pinned = false,
  said,
  testID,
}: StaffPageProps) {
  const insets = useSafeAreaInsets();
  const spaceAbove = useSpaceAbove();
  const { width, height } = useWindowDimensions();
  // 1 is away, 0 is in place. Only the first drawing moves: a later change of the setting cannot
  // send a screen that is already being read away again.
  const away = useSharedValue(moves ? 1 : 0);
  useEffect(() => {
    if (away.get() !== 0) away.set(arrive === 'rise' ? springTo(0, 'page') : fadeTo(0));
  }, [away, arrive]);
  const look = useAnimatedStyle(() =>
    arrive === 'rise'
      ? { opacity: 1, transform: [{ translateY: away.value * height }] }
      : { opacity: 1 - away.value, transform: [{ translateY: 0 }] },
  );

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { room, needs, over, measure } = useOverflow();
  const saying = Boolean(said);
  useEffect(() => {
    if (saying) scroll.current?.scrollToEnd({ animated: false });
  }, [saying, needs, room]);

  return (
    <StaffFrame
      cafeName={cafeName}
      onActivity={onActivity}
      overlay={overlay}
      trailing={
        <BandButton
          icon={X}
          label={close.label ?? 'Close'}
          disabled={close.disabled}
          onPress={close.onPress}
          testID={close.testID ?? 'staff-close'}
        />
      }
    >
      <KeyboardAvoidingView
        style={[styles.under, arrive === 'rise' ? styles.camera : null]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={spaceAbove}
      >
        <Animated.View style={[styles.screen, look]}>
          <ScrollView
            ref={scroll}
            testID={testID}
            keyboardShouldPersistTaps="handled"
            {...measure}
            contentContainerStyle={[
              styles.content,
              {
                gap,
                paddingTop: top,
                paddingHorizontal: screenGutter(width),
                paddingBottom: pinned ? space[4] : insets.bottom + space[6],
              },
            ]}
          >
            {children}
            <View style={styles.spacer} />
            {said}
            {pinned ? null : <View style={styles.footer}>{footer}</View>}
          </ScrollView>
          {pinned ? (
            <PinnedActions testID="staff-actions" over={over} style={styles.footer}>
              {footer}
            </PinnedActions>
          ) : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </StaffFrame>
  );
}

/** An icon button at the right end of the staff band, 56 square. */
export function BandButton({
  icon,
  label,
  onPress,
  disabled = false,
  testID,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}) {
  const { focused, focusHandlers } = useFocusRing();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      {...focusHandlers}
      style={[styles.bandButton, focused ? focusRingStyle() : null]}
    >
      <Icon icon={icon} color="onAction" />
    </Pressable>
  );
}

/** Something new on a staff screen: it fades in, fast, or is simply there (canvas Motion). */
export function FadeIn({
  moves,
  style,
  children,
  testID,
}: {
  moves: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  testID?: string;
}) {
  const shown = useSharedValue(moves ? 0 : 1);
  useEffect(() => {
    if (shown.get() !== 1) shown.set(fadeTo(1));
  }, [shown]);
  const look = useAnimatedStyle(() => ({ opacity: shown.value }));
  return (
    <Animated.View style={[style, look]} accessibilityLiveRegion="polite" testID={testID}>
      {children}
    </Animated.View>
  );
}

/** A line in a bordered box: what was done in pink, why not in muted or caution. */
export function NoteBox({
  icon,
  tone,
  text,
  testID,
}: {
  icon: LucideIcon;
  tone: 'pink' | 'textMuted' | 'caution';
  text: string;
  testID?: string;
}) {
  return (
    <View
      style={[styles.note, { borderColor: colors[tone === 'textMuted' ? 'line' : tone] }]}
      accessible
      accessibilityRole={tone === 'pink' ? undefined : 'alert'}
      accessibilityLabel={text}
      testID={testID}
    >
      <Icon icon={icon} color={tone} />
      <Text weight={tone === 'pink' ? 'semibold' : 'regular'} tabular style={styles.noteText}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  under: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
  camera: {
    backgroundColor: colors.mapTile,
  },
  content: {
    flexGrow: 1,
  },
  spacer: {
    flex: 1,
  },
  footer: {
    gap: space[3],
  },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
    paddingVertical: 14,
    paddingHorizontal: space[4],
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    backgroundColor: colors.surface,
  },
  noteText: {
    flex: 1,
  },
  bandButton: {
    width: tapTarget.staff,
    height: tapTarget.staff,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
  },
});
