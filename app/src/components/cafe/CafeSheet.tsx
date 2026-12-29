// The café sheet: a short peek over the map, about 40% of the screen, with the map still in view
// above it (canvas 4a to 4d and 4f). It follows the finger between peek and the full café page
// on the sheet spring: past 40% of the way, or a flick, it goes on to the full page; swiping down
// from peek puts it away. Hut, sheet and page are one surface (canvas Motion, "Bottom sheet").
import { useFocusEffect } from 'expo-router';
import { Clock, Star } from 'lucide-react-native';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { MapCafe, MapEvent, Place } from '../../data';
import { knownPunches } from '../../lib/map/cafes';
import {
  hasCard,
  hoursLine,
  hoursStatus,
  isHere,
  mainAction,
  ratingText,
  walkText,
  type MainAction,
} from '../../lib/cafe';
import { haptics } from '../../lib/haptics';
import { fadeTo, springConfig, stretch } from '../../lib/motion';
import { colors, explore, radii, sheet, sheetShadow, space, tapTarget } from '../../theme';
import { FLICK_SPEED, rubberBand, SHEET_GO_ON } from '../../theme/motion';
import { Heading, InnerBox, MiniPunchRow, Text } from '../ui';
import { useLargeText } from '../ui/textScale';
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
  /** The map's height: the full page is the sheet's top reaching the top of the map. */
  mapHeight: number;
  /** Rise to peek, or straight on to the full page (a swipe up on the card). */
  rise?: 'peek' | 'full';
  /** Null until the phone has said; then cuts and fades only when true. */
  reduceMotion: boolean;
  /** The sheet reached the full page: open the café's page. */
  onOpen: () => void;
  /** The sheet went away. */
  onClose: () => void;
  onAction: (action: MainAction) => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  /** Events at this café: one on for checking in opens "Check in" while it is closed (D73). */
  events?: readonly MapEvent[];
};

export type CafeSheetHandle = {
  /** Puts the sheet away, as swiping it down does. */
  dismiss: () => void;
};

/** A drag this far down from peek, or a flick down, puts the sheet away. */
const CLOSE_DRAG = 80;

const HOURS_COLOR = { open: 'text', closingSoon: 'caution', closed: 'textMuted' } as const;

export const CafeSheet = forwardRef<CafeSheetHandle, CafeSheetProps>(function CafeSheet(
  {
    cafe,
    now,
    position,
    peekHeight,
    maxHeight,
    mapHeight,
    rise = 'peek',
    reduceMotion,
    onOpen,
    onClose,
    onAction,
    onLayout,
    events,
  },
  ref,
) {
  const [height, setHeight] = useState(Math.min(peekHeight, maxHeight));
  // How far the sheet travels from peek to the full page, and to below the screen.
  const full = -Math.max(0, mapHeight - explore.sheetGap - height - sheet.fullTopGap);
  const away = height + explore.sheetGap + space[5];

  const y = useSharedValue(reduceMotion ? 0 : away);
  const seen = useSharedValue(reduceMotion ? 0 : 1);
  const grab = useSharedValue(0);
  const ends = useSharedValue({ full, away });
  const opened = useRef(false);

  useEffect(() => {
    ends.set({ full, away });
  }, [full, away, ends]);

  const open = useCallback(() => {
    opened.current = true;
    onOpen();
  }, [onOpen]);

  const toFull = useCallback(
    (velocity = 0) => {
      cancelAnimation(y);
      if (reduceMotion) {
        y.set(ends.value.full);
        open();
        return;
      }
      y.set(
        withSpring(ends.value.full, springConfig('sheet', velocity), (done) => {
          if (done) scheduleOnRN(open);
        }),
      );
    },
    [reduceMotion, y, ends, open],
  );

  const dismiss = useCallback(
    (velocity = 0) => {
      cancelAnimation(y);
      if (reduceMotion) {
        onClose();
        return;
      }
      y.set(
        withSpring(ends.value.away, springConfig('sheet', velocity), (done) => {
          if (done) scheduleOnRN(onClose);
        }),
      );
    },
    [reduceMotion, y, ends, onClose],
  );
  useImperativeHandle(ref, () => ({ dismiss: () => dismiss() }), [dismiss]);

  // It rises once, as it opens: to peek, or straight on to the full page.
  useEffect(() => {
    if (rise === 'full') {
      toFull();
      return;
    }
    haptics.light();
    if (reduceMotion) seen.set(fadeTo(1));
    else y.set(withSpring(0, springConfig('sheet')));
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back from the full page: the sheet comes down to peek again.
  useFocusEffect(
    useCallback(() => {
      if (!opened.current) return;
      opened.current = false;
      y.set(reduceMotion ? 0 : withSpring(0, springConfig('sheet')));
    }, [reduceMotion, y]),
  );

  // Large text can make the details taller than the sheet: then, and only then, they scroll, and
  // the sheet moves from its handle alone so the two drags never fight.
  const [sizes, setSizes] = useState({ view: 0, content: 0 });
  const scrolls = sizes.content > sizes.view + 1;

  // The drag's configs are made once (Gesture Handler re-sends a config whenever it changes), so
  // what they call on the JavaScript side goes through refs, and less motion through a shared value.
  const reduced = useSharedValue(reduceMotion);
  const jobs = useRef({ dismiss, toFull });
  useEffect(() => {
    reduced.set(reduceMotion);
    jobs.current = { dismiss, toFull };
  });
  const drag = useMemo(() => {
    const away = (velocity: number) => jobs.current.dismiss(velocity);
    const onward = (velocity: number) => jobs.current.toFull(velocity);
    return {
      activeOffsetY: [-8, 8] as [number, number],
      onBegin: () => {
        'worklet';
        cancelAnimation(y);
        grab.set(y.value);
      },
      onUpdate: (event: { translationY: number }) => {
        'worklet';
        const raw = grab.value + event.translationY;
        const top = ends.value.full;
        // Past the full page or below peek it moves at 30% of the finger (no stretch with less
        // motion).
        if (raw < top) y.set(reduced.value ? top : top - stretch(top - raw, rubberBand.sheet));
        else if (raw > 0) y.set(reduced.value ? 0 : stretch(raw, rubberBand.sheet));
        else y.set(raw);
      },
      onDeactivate: (event: { translationY: number; velocityY: number }) => {
        'worklet';
        const v = event.velocityY;
        const at = y.value;
        const top = ends.value.full;
        const fromPeek = grab.value > top / 2;
        if (at >= 0 && fromPeek && (event.translationY > CLOSE_DRAG || v > FLICK_SPEED)) {
          scheduleOnRN(away, v);
          return;
        }
        const flick = Math.abs(v) > FLICK_SPEED;
        const share = top === 0 ? 0 : at / top;
        const up = flick ? v < 0 : fromPeek ? share > SHEET_GO_ON : share > 1 - SHEET_GO_ON;
        if (up) {
          scheduleOnRN(onward, v);
          return;
        }
        y.set(reduced.value ? 0 : withSpring(0, springConfig('sheet', v)));
      },
    };
  }, [y, grab, ends, reduced]);
  const sheetConfig = useMemo(
    () => ({ ...drag, testID: 'cafe-sheet-pan', enabled: !scrolls }),
    [drag, scrolls],
  );
  const handleConfig = useMemo(
    () => ({ ...drag, testID: 'cafe-sheet-handle-pan', enabled: scrolls }),
    [drag, scrolls],
  );
  const pan = usePanGesture(sheetConfig);
  const handlePan = usePanGesture(handleConfig);

  const move = useAnimatedStyle(() => ({
    opacity: seen.value,
    transform: [{ translateY: y.value }],
  }));
  // Pulled up off its peek, the sheet's surface carries on below it, with no gap over the tab bar.
  const skirt = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [-space[2], 0], [1, 0], 'clamp'),
  }));

  const action = mainAction(position, cafe, now, events);
  const here = isHere(position, cafe);
  // With large text only the button stays put: the line above it would leave the name no room.
  const large = useLargeText();
  const status = hoursStatus(cafe, now);
  const rating = [ratingText(cafe), here ? null : walkText(cafe.walkMinutes)]
    .filter(Boolean)
    .join(' · ');
  const openLabel = `Open the full page for ${cafe.name}`;

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        testID="cafe-sheet"
        onLayout={(event) => {
          const measured = event.nativeEvent.layout.height;
          setHeight((before) => (Math.abs(before - measured) < 1 ? before : measured));
          onLayout?.(event);
        }}
        style={[styles.sheet, { minHeight: Math.min(peekHeight, maxHeight), maxHeight }, move]}
      >
        <Animated.View pointerEvents="none" style={[styles.skirt, { bottom: -mapHeight }, skirt]} />
        <GestureDetector gesture={handlePan}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={openLabel}
            onPress={() => toFull()}
            hitSlop={{
              top: (tapTarget.regular - sheet.handleAreaHeight) / 2,
              bottom: (tapTarget.regular - sheet.handleAreaHeight) / 2,
            }}
            style={styles.handleArea}
            testID="cafe-sheet-handle"
          >
            <View style={styles.handle} />
          </Pressable>
        </GestureDetector>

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
              onPress={() => toFull()}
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

          {hasCard(cafe) ? (
            <InnerBox style={styles.card}>
              {cafe.punches === null ? (
                // Board 8.1: what the café's card gives, in pink.
                <Text variant="small" color="pink">
                  {`Your first drink here starts ${[8, 11].includes(cafe.slots) ? 'an' : 'a'} ${cafe.slots}-punch card`}
                </Text>
              ) : (
                <>
                  <Text variant="small">Your card</Text>
                  <MiniPunchRow
                    punches={knownPunches(cafe)}
                    slots={cafe.slots}
                    testID="cafe-sheet-card"
                  />
                </>
              )}
            </InnerBox>
          ) : null}
          {here && large ? <HereLine name={cafe.name} /> : null}
        </ScrollView>

        <View style={styles.bottom}>
          {here && !large ? <HereLine name={cafe.name} /> : null}
          <MainActionButton action={action} cafe={cafe} onPress={onAction} />
        </View>
      </Animated.View>
    </GestureDetector>
  );
});

export const styles = StyleSheet.create({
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
  skirt: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: radii.card,
    backgroundColor: colors.surface,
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
