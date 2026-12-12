import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import { borderWidth, colors, radii, sheet, sheetShadow, space, tapTarget } from '../../theme';

export type SheetSnap = 'peek' | 'full';

export type SheetProps = {
  children: ReactNode;
  /** Controlled position. Leave out to let the sheet keep its own. */
  snap?: SheetSnap;
  /** Starting position when uncontrolled. Default peek. */
  initialSnap?: SheetSnap;
  onSnapChange?: (snap: SheetSnap) => void;
  /** Share of the parent's height the peek shows. Default 0.4. */
  peekFraction?: number;
  /** What the handle does, read out by screen readers. */
  expandLabel?: string;
  collapseLabel?: string;
  testID?: string;
};

/** Where the sheet's top edge sits, from the top of its parent, for each snap. */
export function sheetOffsets(parentHeight: number, peekFraction: number = sheet.peekFraction) {
  const peekHeight = Math.round(parentHeight * peekFraction);
  return {
    peek: Math.max(0, parentHeight - peekHeight),
    full: sheet.fullTopGap,
  };
}

/** After a drag, the snap nearest where the finger let go, nudged by a flick. */
export function snapAfterDrag(
  top: number,
  velocityY: number,
  offsets: { peek: number; full: number },
): SheetSnap {
  if (velocityY < -0.5) return 'full';
  if (velocityY > 0.5) return 'peek';
  return Math.abs(top - offsets.full) < Math.abs(top - offsets.peek) ? 'full' : 'peek';
}

const useNativeDriver = Platform.OS !== 'web';

/**
 * Bottom sheet over the map. It fills its parent, which should be the screen or the map area:
 * the peek shows about 40% with the content behind still visible above it; swipe up, or tap
 * the handle, for full. Surface fill, radius 24, a 1px line on top and the one shadow.
 */
export function Sheet({
  children,
  snap,
  initialSnap = 'peek',
  onSnapChange,
  peekFraction = sheet.peekFraction,
  expandLabel = 'Show more',
  collapseLabel = 'Show less',
  testID,
}: SheetProps) {
  const [own, setOwn] = useState<SheetSnap>(initialSnap);
  const current = snap ?? own;
  const [height, setHeight] = useState(0);
  const offsets = useMemo(() => sheetOffsets(height, peekFraction), [height, peekFraction]);
  const [top] = useState(() => new Animated.Value(0));

  const setSnap = (next: SheetSnap) => {
    if (snap === undefined) setOwn(next);
    onSnapChange?.(next);
  };

  useEffect(() => {
    if (height === 0) return;
    Animated.timing(top, {
      toValue: offsets[current],
      duration: sheet.snapMs,
      easing: Easing.out(Easing.cubic),
      useNativeDriver,
    }).start();
  }, [current, offsets, height, top]);

  const pan = useMemo(() => {
    let dragStart = 0;
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderGrant: () => {
        top.stopAnimation((v) => {
          dragStart = v;
        });
      },
      onPanResponderMove: (_, g) => {
        const next = Math.min(offsets.peek, Math.max(offsets.full, dragStart + g.dy));
        top.setValue(next);
      },
      onPanResponderRelease: (_, g) => {
        const end = dragStart + g.dy;
        const next = snapAfterDrag(end, g.vy, offsets);
        // Re-run the snap animation even when the snap did not change.
        Animated.timing(top, {
          toValue: offsets[next],
          duration: sheet.snapMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver,
        }).start();
        if (next !== current) setSnap(next);
      },
    });
    // setSnap only reads props and setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offsets, current, top]);

  const onLayout = (e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height);
  const expanded = current === 'full';

  return (
    <View
      testID={testID ? `${testID}-area` : undefined}
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      onLayout={onLayout}
    >
      {height > 0 ? (
        <Animated.View
          testID={testID}
          // Peeking, the whole sheet drags. Open, only the top edge does, so the body can scroll.
          {...(expanded ? {} : pan.panHandlers)}
          style={[
            styles.sheet,
            { height: height - offsets.full, transform: [{ translateY: top }] },
          ]}
        >
          <View {...(expanded ? pan.panHandlers : {})} style={styles.dragEdge}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={expanded ? collapseLabel : expandLabel}
              accessibilityState={{ expanded }}
              onPress={() => setSnap(expanded ? 'peek' : 'full')}
              hitSlop={{
                top: (tapTarget.regular - sheet.handleAreaHeight) / 2,
                bottom: (tapTarget.regular - sheet.handleAreaHeight) / 2,
              }}
              style={styles.handleArea}
              testID={testID ? `${testID}-handle` : undefined}
            >
              <View style={styles.handle} />
            </Pressable>
          </View>
          <ScrollView
            scrollEnabled={expanded}
            style={styles.scroll}
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    paddingHorizontal: space[5],
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.card,
    borderTopRightRadius: radii.card,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
    boxShadow: sheetShadow,
  },
  dragEdge: {
    paddingTop: 10,
  },
  handleArea: {
    alignSelf: 'center',
    width: sheet.handleAreaWidth,
    height: sheet.handleAreaHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handle: {
    width: sheet.handleWidth,
    height: sheet.handleHeight,
    borderRadius: radii.barThin,
    backgroundColor: colors.line,
  },
  scroll: {
    flex: 1,
  },
  body: {
    gap: 10,
    paddingTop: 10,
    paddingBottom: space[4],
  },
});
