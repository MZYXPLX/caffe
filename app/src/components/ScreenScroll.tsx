// The scroll container of a whole screen. Its content starts under the phone's clock and slides up
// behind it, so a strip of bg stands there: the two never read over each other.
import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useRef,
  type ComponentRef,
  type RefObject,
} from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ScrollView,
  type ScrollViewProps,
} from 'react-native';
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../theme';
import { useFieldInView } from './fieldInView';

export type ScreenScrollProps = Omit<ScrollViewProps, 'style' | 'horizontal' | 'onScroll'> & {
  /**
   * How far down the page a picture at its top reaches, on a page that opens with one behind the
   * clock. The picture is never cut: the strip comes up only behind what follows it.
   */
  headerHeight?: number;
  /** Told how far it has scrolled, on the phone's own thread. */
  offset?: SharedValue<number>;
  /** It stands on what is behind it, not on bg: the full page of a café as it comes. */
  clear?: boolean;
};

/**
 * A page that got shorter goes back to its end. Android does that only while the page shows: a tab
 * that got shorter behind another screen came back empty, scrolled past its last line.
 */
function useNotPastTheEnd(
  scroll: RefObject<ComponentRef<typeof ScrollView> | null>,
  y: SharedValue<number>,
  own: Pick<ScrollViewProps, 'onLayout' | 'onContentSizeChange'>,
  onResized: () => void,
) {
  const room = useRef(0);
  return {
    onLayout: (event: LayoutChangeEvent) => {
      room.current = event.nativeEvent.layout.height;
      own.onLayout?.(event);
      onResized();
    },
    onContentSizeChange: (width: number, height: number) => {
      own.onContentSizeChange?.(width, height);
      if (Platform.OS !== 'android' || !room.current) return;
      const end = Math.max(0, height - room.current);
      if (y.value > end) scroll.current?.scrollTo({ y: end, animated: false });
    },
  };
}

/**
 * A full screen that scrolls, on bg. Use it in place of ScrollView wherever the content is padded
 * by the top inset. A list under a bar that stays put does not need it.
 */
export const ScreenScroll = forwardRef<ComponentRef<typeof ScrollView>, ScreenScrollProps>(
  function ScreenScroll({ headerHeight = 0, offset, clear = false, children, ...rest }, ref) {
    const y = useSharedValue(0);
    const scroll = useRef<ComponentRef<typeof ScrollView> | null>(null);
    const hold = useCallback((page: ComponentRef<typeof ScrollView> | null) => {
      scroll.current = page;
    }, []);
    useImperativeHandle(ref, () => scroll.current!);
    const inView = useFieldInView(scroll);
    const kept = useNotPastTheEnd(scroll, y, rest, inView);
    const onScroll = useAnimatedScrollHandler((event) => {
      y.set(event.contentOffset.y);
      offset?.set(event.contentOffset.y);
    });
    return (
      <View style={[styles.screen, clear ? styles.clear : null]}>
        <Animated.ScrollView
          ref={hold}
          {...rest}
          {...kept}
          onScroll={onScroll}
          scrollEventThrottle={16}
        >
          {children}
        </Animated.ScrollView>
        <ClockStrip y={y} headerHeight={headerHeight} />
      </View>
    );
  },
);

/**
 * As tall as the top inset, so it covers a notch or a Dynamic Island too. It rises into place with
 * the page: its top edge is where the page's own content begins, so at the top of a page the
 * street or the picture behind the clock shows in full, and there is no edge to see.
 */
function ClockStrip({ y, headerHeight }: { y: SharedValue<number>; headerHeight: number }) {
  const { top } = useSafeAreaInsets();
  const from = Math.max(top, headerHeight);
  const rise = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(y.value, [from - top, from], [top, 0], 'clamp') }],
  }));
  // Under the "Sample data" band there is no clock to cover: the band stands behind it.
  if (top <= 0) return null;
  return (
    <View pointerEvents="none" style={[styles.clock, { height: top }]} testID="clock-strip">
      <Animated.View style={[styles.strip, rise]} testID="clock-strip-fill" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  clear: {
    backgroundColor: 'transparent',
  },
  clock: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  strip: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
  },
});
