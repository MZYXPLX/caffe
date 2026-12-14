// The café sheet: a short peek over the map, about 40% of the screen, with the map still in view
// above it (canvas 4a to 4d and 4f). Swipe it up, or tap the handle or the name, for the full
// café page; swipe it down to put it away.
import { Clock, Star } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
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

import type { MapCafe, Place } from '../../data';
import {
  afterSheetDrag,
  hoursLine,
  hoursStatus,
  isHere,
  mainAction,
  ratingText,
  walkText,
  type MainAction,
} from '../../lib/cafe';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { colors, explore, radii, sheet, sheetShadow, space, tapTarget } from '../../theme';
import { Heading, InnerBox, MiniPunchRow, Text } from '../ui';
import { CafeChips, DetailLine, HereLine, MainActionButton } from './parts';

export type CafeSheetProps = {
  cafe: MapCafe;
  /** Minutes after midnight, now. */
  now: number;
  /** Where the customer is; null with location off. */
  position: Place | null;
  /** At normal text the sheet is this tall; larger text grows it up to `maxHeight`. */
  peekHeight: number;
  maxHeight: number;
  onOpen: () => void;
  onClose: () => void;
  onAction: (action: MainAction) => void;
  onLayout?: (event: LayoutChangeEvent) => void;
};

const useNativeDriver = Platform.OS !== 'web';
/** How far the sheet follows a finger up before the page opens. */
const LIFT = 24;

const HOURS_COLOR = { open: 'text', closingSoon: 'caution', closed: 'textMuted' } as const;

/** Back to rest, as a sheet snaps (canvas motion: 280 ms, ease out). */
function settle(drag: Animated.Value) {
  Animated.timing(drag, {
    toValue: 0,
    duration: sheet.snapMs,
    easing: Easing.out(Easing.cubic),
    useNativeDriver,
  }).start();
}

export function CafeSheet({
  cafe,
  now,
  position,
  peekHeight,
  maxHeight,
  onOpen,
  onClose,
  onAction,
  onLayout,
}: CafeSheetProps) {
  const reduceMotion = useReduceMotion();
  const [drag] = useState(() => new Animated.Value(reduceMotion === false ? LIFT : 0));

  // It rises in once, as it opens.
  useEffect(() => settle(drag), [drag]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderGrant: () => drag.stopAnimation(),
        // Down follows the finger; up only a little, as the page takes over from there.
        onPanResponderMove: (_, g) => drag.setValue(g.dy > 0 ? g.dy : Math.max(-LIFT, g.dy / 2)),
        onPanResponderRelease: (_, g) => {
          const next = afterSheetDrag(g.dy, g.vy);
          if (next === 'open') onOpen();
          if (next === 'close') onClose();
          else settle(drag);
        },
        onPanResponderTerminate: () => settle(drag),
      }),
    [drag, onOpen, onClose],
  );

  // Large text can make the details taller than the sheet: then, and only then, they scroll.
  const [sizes, setSizes] = useState({ view: 0, content: 0 });
  const scrolls = sizes.content > sizes.view + 1;

  const action = mainAction(position, cafe, now);
  const here = isHere(position, cafe);
  const status = hoursStatus(cafe, now);
  const rating = [ratingText(cafe), here ? null : walkText(cafe.walkMinutes)]
    .filter(Boolean)
    .join(' · ');
  const openLabel = `Open the full page for ${cafe.name}`;

  return (
    <Animated.View
      testID="cafe-sheet"
      onLayout={onLayout}
      {...pan.panHandlers}
      style={[
        styles.sheet,
        { minHeight: Math.min(peekHeight, maxHeight), maxHeight },
        { transform: [{ translateY: drag }] },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={openLabel}
        onPress={onOpen}
        hitSlop={{
          top: (tapTarget.regular - sheet.handleAreaHeight) / 2,
          bottom: (tapTarget.regular - sheet.handleAreaHeight) / 2,
        }}
        style={styles.handleArea}
        testID="cafe-sheet-handle"
      >
        <View style={styles.handle} />
      </Pressable>

      <ScrollView
        scrollEnabled={scrolls}
        showsVerticalScrollIndicator={scrolls}
        bounces={false}
        contentContainerStyle={styles.details}
        onLayout={(e) => {
          const view = e.nativeEvent.layout.height;
          setSizes((s) => (s.view === view ? s : { ...s, view }));
        }}
        onContentSizeChange={(_, content) =>
          setSizes((s) => (s.content === content ? s : { ...s, content }))
        }
      >
        <View style={styles.nameRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={openLabel}
            onPress={onOpen}
            style={styles.name}
          >
            <Heading level="cafeName">{cafe.name}</Heading>
          </Pressable>
          <CafeChips cafe={cafe} now={now} />
        </View>

        <View style={styles.lines}>
          <DetailLine icon={Star} text={rating} testID="cafe-rating" />
          <DetailLine
            icon={Clock}
            color={HOURS_COLOR[status]}
            text={hoursLine(cafe, now)}
            testID="cafe-hours"
          />
        </View>

        <InnerBox style={styles.card}>
          {cafe.punches === null ? (
            <Text variant="small">{`No card here yet · ${cafe.slots}-punch card`}</Text>
          ) : (
            <>
              <Text variant="small">Your card</Text>
              <MiniPunchRow punches={cafe.punches} slots={cafe.slots} testID="cafe-sheet-card" />
            </>
          )}
        </InnerBox>
      </ScrollView>

      <View style={styles.bottom}>
        {here ? <HereLine name={cafe.name} /> : null}
        <MainActionButton action={action} cafe={cafe} onPress={onAction} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: space[4],
    right: space[4],
    bottom: explore.sheetGap,
    paddingTop: 10,
    paddingHorizontal: space[5],
    paddingBottom: space[4],
    gap: 10,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    boxShadow: sheetShadow,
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
  details: {
    gap: 10,
  },
  nameRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[2],
    rowGap: space[1],
  },
  name: {
    flexShrink: 1,
  },
  lines: {
    gap: 6,
  },
  card: {
    paddingVertical: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
    rowGap: space[1],
  },
  bottom: {
    gap: 10,
  },
});
