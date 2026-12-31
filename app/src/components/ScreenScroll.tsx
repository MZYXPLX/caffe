// The scroll container of a whole screen. Its content starts under the phone's clock and slides up
// behind it, so a strip of bg stands there: the two never read over each other.
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  type ComponentRef,
  type RefObject,
} from 'react';
import {
  Keyboard,
  Platform,
  StyleSheet,
  TextInput,
  View,
  type LayoutChangeEvent,
  type ScrollView,
  type ScrollViewProps,
} from 'react-native';
import { KeyboardEvents } from 'react-native-keyboard-controller';
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, space } from '../theme';

export type ScreenScrollProps = Omit<ScrollViewProps, 'style' | 'horizontal' | 'onScroll'> & {
  /**
   * How far down the page a picture at its top reaches, on a page that opens with one behind the
   * clock. The picture is never cut: the strip comes up only behind what follows it.
   */
  headerHeight?: number;
};

/**
 * The keyboard opens over the lower half of a page (AboveKeyboard.tsx makes the page end above it):
 * the field being written in comes back into view. Android moves it just into view by itself, right
 * against the keyboard; this gives it its room.
 */
export function useFieldInView(
  scroll: RefObject<ComponentRef<typeof ScrollView> | null>,
  y: SharedValue<number>,
) {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const bring = () => {
      const field = TextInput.State.currentlyFocusedInput();
      const page = scroll.current;
      if (!field || !page || !holds(page, field)) return;
      page.measureInWindow((_x, top, _w, height) =>
        field.measureInWindow((_fx, fieldTop, _fw, fieldHeight) => {
          const under = fieldTop + fieldHeight + space[4] - (top + height);
          // A field taller than the room there is shows its top.
          const down = Math.min(under, fieldTop - top - space[4]);
          if (down > 0) page.scrollTo({ y: y.value + down, animated: true });
        }),
      );
    };
    if (Platform.OS === 'ios') {
      const open = Keyboard.addListener('keyboardDidShow', bring);
      return () => open.remove();
    }
    // On Android the library says it, as Android says nothing in a Modal, and nothing when another
    // field is tapped while the keyboard is open. The page has its last size a moment after.
    let later: ReturnType<typeof setTimeout> | undefined;
    const open = KeyboardEvents.addListener('keyboardDidShow', () => {
      clearTimeout(later);
      later = setTimeout(bring, SETTLES_MS);
    });
    return () => {
      clearTimeout(later);
      open.remove();
    };
  }, [scroll, y]);
}

/** Three frames: the last step of the keyboard has reached the page. */
const SETTLES_MS = 50;

/** Pages behind this one hear the keyboard too, and stay where they are. */
function holds(page: object, field: object) {
  const { contains } = page as { contains?: (other: object) => boolean };
  return contains ? contains.call(page, field) : true;
}

/**
 * A page that got shorter goes back to its end. Android does that only while the page shows: a tab
 * that got shorter behind another screen came back empty, scrolled past its last line.
 */
function useNotPastTheEnd(
  scroll: RefObject<ComponentRef<typeof ScrollView> | null>,
  y: SharedValue<number>,
  own: Pick<ScrollViewProps, 'onLayout' | 'onContentSizeChange'>,
) {
  const room = useRef(0);
  return {
    onLayout: (event: LayoutChangeEvent) => {
      room.current = event.nativeEvent.layout.height;
      own.onLayout?.(event);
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
  function ScreenScroll({ headerHeight = 0, children, ...rest }, ref) {
    const y = useSharedValue(0);
    const scroll = useRef<ComponentRef<typeof ScrollView> | null>(null);
    const hold = useCallback((page: ComponentRef<typeof ScrollView> | null) => {
      scroll.current = page;
    }, []);
    useImperativeHandle(ref, () => scroll.current!);
    useFieldInView(scroll, y);
    const kept = useNotPastTheEnd(scroll, y, rest);
    const onScroll = useAnimatedScrollHandler((event) => {
      y.set(event.contentOffset.y);
    });
    return (
      <View style={styles.screen}>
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
