import type { LucideIcon } from 'lucide-react-native';
import { ChevronLeft } from 'lucide-react-native';
import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fadeTo } from '../../lib/motion';
import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { useFieldInView } from '../fieldInView';
import { Icon, StaffBand, Text } from '../ui';
import { focusRingStyle, useFocusRing } from '../ui/focus';
import { PinnedActions, useOverflow, useSaidInView } from './PinnedActions';

export type CounterPageProps = {
  /** Shows the staff band with this café. Left out where the phone is not a counter (18, 20b). */
  cafeName?: string;
  /** The top bar under the band: a 56 square Back, and the title. */
  title?: string;
  onBack?: () => void;
  /** Every touch on the screen, for the idle lock. */
  onActivity?: () => void;
  children: ReactNode;
  /** Kept at the bottom of the screen, and scrolled to when there is no room. */
  footer?: ReactNode;
  /** Keeps the footer in reach whatever the text size: only what is above it scrolls. */
  pinned?: boolean;
  /** Something was just said at the end of what scrolls: it is brought into view. */
  saying?: boolean;
  /** Where on the page that ends, when something stands under it. */
  saidEnds?: number;
  /** Room above the content. */
  top?: number;
  testID?: string;
};

/**
 * A counter phone screen (canvas 18 to 20): the band, a top bar, the content, and its actions at
 * the bottom. What does not fit scrolls, so the largest font never clips. A new screen fades in over
 * 120 ms and nothing moves: staff mode is plainer (D56), and a fade is also its reduced motion.
 */
export function CounterPage({
  cafeName,
  title,
  onBack,
  onActivity,
  children,
  footer,
  pinned = false,
  saying = false,
  saidEnds,
  top = space[4],
  testID,
}: CounterPageProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(fadeTo(1));
  }, [shown]);
  const look = useAnimatedStyle(() => ({ opacity: shown.value }));

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { room, needs, over, measure } = useOverflow();
  useSaidInView(scroll, saying, { room, needs, ends: saidEnds });
  const inView = useFieldInView(scroll);

  return (
    <View style={styles.screen} onTouchStart={onActivity} testID={testID}>
      {cafeName === undefined ? (
        <View style={{ height: insets.top }} />
      ) : (
        <StaffBand cafeName={cafeName} testID="counter-band" />
      )}
      <Animated.View style={[styles.screen, look]}>
        {title ? (
          <View style={styles.topBar}>
            {onBack ? <BackButton onPress={onBack} /> : null}
            <Text
              variant="topBar"
              weight="semibold"
              accessibilityRole="header"
              style={styles.title}
            >
              {title}
            </Text>
          </View>
        ) : null}
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          {...measure}
          onLayout={(event) => {
            measure.onLayout(event);
            inView();
          }}
          contentContainerStyle={[
            styles.content,
            {
              paddingTop: top,
              paddingHorizontal: screenGutter(width),
              paddingBottom: pinned ? space[4] : insets.bottom + space[6],
            },
          ]}
        >
          {children}
          {pinned ? null : (
            <>
              <View style={styles.spacer} />
              {footer ? <View style={styles.footer}>{footer}</View> : null}
            </>
          )}
        </ScrollView>
        {pinned && footer ? (
          <PinnedActions testID="counter-actions" over={over} style={styles.footer}>
            {footer}
          </PinnedActions>
        ) : null}
      </Animated.View>
    </View>
  );
}

function BackButton({ onPress }: { onPress: () => void }) {
  const { focused, focusHandlers } = useFocusRing();
  return (
    <Pressable
      testID="counter-back"
      accessibilityRole="button"
      accessibilityLabel="Back"
      onPress={onPress}
      {...focusHandlers}
      style={[styles.back, focused ? focusRingStyle() : null]}
    >
      <Icon icon={ChevronLeft} />
    </Pressable>
  );
}

/**
 * The 72 tile over a counter or staff screen's headline (canvas 18, 20a, 20b, 21). A problem's
 * tile takes its tone on the edge too.
 */
export function IconTile({
  icon,
  tone = 'text',
}: {
  icon: LucideIcon;
  tone?: 'text' | 'textMuted' | 'caution' | 'danger';
}) {
  const edge = tone === 'caution' || tone === 'danger' ? tone : 'line';
  return (
    <View style={[styles.tile, { borderColor: colors[edge] }]}>
      <Icon icon={icon} size="tile" color={tone} />
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  topBar: {
    minHeight: tapTarget.staff,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    paddingLeft: space[2],
    paddingRight: space[5],
  },
  title: {
    flex: 1,
  },
  back: {
    width: tapTarget.staff,
    height: tapTarget.staff,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
  },
  content: {
    flexGrow: 1,
    gap: space[5],
  },
  spacer: {
    flex: 1,
  },
  footer: {
    gap: 10,
  },
  tile: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    backgroundColor: colors.surface,
  },
});
