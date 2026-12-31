// The café sheet: a short peek over the map, about 40% of the screen, with the map still in view
// above it (8.1 to 8.4, 8.16, 8.26, 8.27). It follows the finger between peek and the full café page
// on the sheet spring: past 40% of the way, or a flick, it goes on to the full page; swiping down
// from peek puts it away. A tap on the name or the handle opens the full page too, at every text
// size. Hut, sheet and page are one surface (canvas Motion, "Bottom sheet"). Checked in here, it asks
// about friends (9.5), says what the yes did (9.6), and after that has its line under the name (9.7 to 9.9).
// "Start a hangout" opens in its place (21.27).
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Clock } from 'lucide-react-native';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { MapCafe, Place } from '../../data';
import { hasCard, hoursLine, hoursStatus } from '../../lib/cafe';
import { isSeen, type AtCafe } from '../../lib/beingHere';
import { haptics } from '../../lib/haptics';
import { fadeTo, springConfig, stretch } from '../../lib/motion';
import { useShortPhone } from '../../lib/useShortPhone';
import {
  borderWidth,
  colors,
  explore,
  radii,
  sheet,
  sheetShadow,
  space,
  tapTarget,
} from '../../theme';
import { FLICK_SPEED, rubberBand, SHEET_GO_ON } from '../../theme/motion';
import { Heading } from '../ui';
import { useLargeText } from '../ui/textScale';
import type { BeingHere } from '../checkIn/useBeingHere';
import { sheetIsUp, stopStarting, useStarting } from '../../lib/startingHangout';
import { useStartForm } from '../hangouts/now/useStartForm';
import { AskAnswers, AskFriends, FriendsSeeYou, HereLine } from './BeingHere';
import {
  AskForCard,
  asksForLocation,
  CafeButtons,
  CafeChip,
  CardHere,
  DetailLine,
  LocationLine,
  RatingLine,
} from './parts';
import { cafePath } from './cafePath';
import { useCafeActions } from './useCafeActions';

export type CafeSheetProps = {
  cafe: MapCafe;
  /** Minutes after midnight, now. */
  now: number;
  /** Where the customer is; null with location off. */
  position: Place | null;
  /** Who is at this café. */
  at: AtCafe;
  here: BeingHere;
  /** Preview only: as if the yes to friends had just been tapped (9.6). */
  justSaidYes?: boolean;
  /** At normal text the sheet is this tall; larger text grows it up to `maxHeight`. */
  peekHeight: number;
  maxHeight: number;
  /** The most it may take while a hangout is started on it (21.27, 21.45), and how tall that would be whole. */
  startMaxHeight?: number;
  onStartHeight?: (height: number) => void;
  /** How tall the café's sheet would be with everything on it in view. */
  onWhole?: (height: number) => void;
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
  /** The map turns location on. The buttons work by themselves (useCafeActions). */
  onTurnOnLocation: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
};

export type CafeSheetHandle = {
  /** Puts the sheet away, as swiping it down does. */
  dismiss: () => void;
};

/** A drag this far down from peek, or a flick down, puts the sheet away. */
const CLOSE_DRAG = 80;

/** Whichever check-in is on. */
const ANY = 'any';

/** The name is 36 tall: a tap on it counts over 48. */
const NAME_SLOP = { top: 6, bottom: 6 };

export const CafeSheet = forwardRef<CafeSheetHandle, CafeSheetProps>(function CafeSheet(
  {
    cafe,
    now,
    position,
    at,
    here,
    justSaidYes = false,
    peekHeight,
    maxHeight,
    startMaxHeight = maxHeight,
    onStartHeight,
    onWhole,
    mapHeight,
    rise = 'peek',
    reduceMotion,
    onOpen,
    onClose,
    onTurnOnLocation,
    onLayout,
  },
  ref,
) {
  const [height, setHeight] = useState(Math.min(peekHeight, maxHeight));
  const { id } = cafe;
  /**
   * "Start a hangout" is open in the café's place, until theirs is on. It goes no further up: there is no
   * page of it.
   */
  const asked = useStarting(id);
  const opening = at.mine?.hangout ? null : asked;
  const starting = opening !== null;
  // How far the sheet travels from peek to the full page, and to below the screen.
  const full = starting
    ? 0
    : -Math.max(0, mapHeight - explore.sheetGap - height - sheet.fullTopGap);
  const away = height + explore.sheetGap + space[5];

  const y = useSharedValue(reduceMotion ? 0 : away);
  const seen = useSharedValue(reduceMotion ? 0 : 1);
  const grab = useSharedValue(0);
  const ends = useSharedValue({ full, away });
  const opened = useRef(false);
  const router = useRouter();
  const buttons = useCafeActions(cafe, true);
  // Back from their hangout is the map with its box (21.29), so the sheet goes.
  const actions = {
    ...buttons,
    onOpenHangout: () => {
      onClose();
      buttons.onOpenHangout();
    },
  };
  const form = useStartForm({ n: asked, cafe, at, here, position, onClose });
  useEffect(() => sheetIsUp(id), [id]);
  // Android back leads to the café again, not away from it.
  useEffect(() => {
    if (!starting) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      stopStarting(id);
      return true;
    });
    return () => back.remove();
  }, [starting, id]);

  useEffect(() => {
    ends.set({ full, away });
  }, [full, away, ends]);

  /** The check-in friends may see since this sheet came up: it says what that did (9.6), once. */
  const [allowed, setAllowed] = useState<string | null>(justSaidYes ? ANY : null);
  const asking = at.mine?.share === null && !at.mine.hangout;
  const justSeen = isSeen(at) && !at.mine?.hangout && (allowed === ANY || at.mine!.id === allowed);
  const allow = async () => {
    setAllowed(at.mine!.id);
    if (!(await here.answer(true))) setAllowed(null);
  };

  const open = useCallback(
    (part?: 'rating') => {
      opened.current = true;
      setAllowed(null);
      // Cast: typed routes are generated by the dev server and are absent in CI.
      if (part) router.push(`${cafePath(id)}?at=${part}` as Href);
      else onOpen();
    },
    [onOpen, router, id],
  );

  const toFull = useCallback(
    (velocity = 0, part?: 'rating') => {
      cancelAnimation(y);
      if (reduceMotion) {
        y.set(ends.value.full);
        open(part);
        return;
      }
      y.set(
        withSpring(ends.value.full, springConfig('sheet', velocity), (done) => {
          if (done) scheduleOnRN(open, part);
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

  const [buttonsTall, setButtonsTall] = useState(0);
  useEffect(() => {
    if (starting || sizes.content === 0 || buttonsTall === 0) return;
    onWhole?.(Math.ceil(AROUND + sizes.content + buttonsTall));
  }, [starting, sizes.content, buttonsTall, onWhole]);

  // The start of a hangout is as tall as what is in it, whatever room there is: the map makes that room.
  const [startParts, setStartParts] = useState({ details: 0, foot: 0 });
  const measureStart = (part: 'details' | 'foot') => (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.height;
    setStartParts((was) => (was[part] === next ? was : { ...was, [part]: next }));
  };
  useEffect(() => {
    const { details, foot } = startParts;
    if (starting && details > 0 && foot > 0) onStartHeight?.(Math.ceil(AROUND + details + foot));
  }, [starting, startParts, onStartHeight]);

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
        const fromPeek = top === 0 || grab.value > top / 2;
        if (at >= 0 && fromPeek && (event.translationY > CLOSE_DRAG || v > FLICK_SPEED)) {
          scheduleOnRN(away, v);
          return;
        }
        const flick = Math.abs(v) > FLICK_SPEED;
        const share = top === 0 ? 0 : at / top;
        const up =
          top !== 0 && (flick ? v < 0 : fromPeek ? share > SHEET_GO_ON : share > 1 - SHEET_GO_ON);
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

  // With the largest text the sheet keeps to what fits without hiding the café: the name, the rating,
  // the card and one button. The rest is one tap away, on the page (8.27).
  const large = useLargeText();
  // There, on a short phone, the line that turns location on is one of the details, not one more over the button.
  const crowded = useShortPhone() && large;
  const status = hoursStatus(cafe, now);
  const openLabel = `Open the full page for ${cafe.name}`;

  return (
    <>
      <GestureDetector gesture={pan}>
        <Animated.View
          testID="cafe-sheet"
          onLayout={(event) => {
            const measured = event.nativeEvent.layout.height;
            setHeight((before) => (Math.abs(before - measured) < 1 ? before : measured));
            onLayout?.(event);
          }}
          style={[styles.sheet, { maxHeight: starting ? startMaxHeight : maxHeight }, move]}
        >
          <Animated.View
            pointerEvents="none"
            style={[styles.skirt, { bottom: -mapHeight }, skirt]}
          />
          <GestureDetector gesture={handlePan}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={starting ? `Back to ${cafe.name}` : openLabel}
              onPress={() => (starting ? stopStarting(id) : toFull())}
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
            testID="cafe-sheet-details"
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
            {starting ? null : (
              <View style={styles.nameRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={openLabel}
                  onPress={() => toFull()}
                  hitSlop={NAME_SLOP}
                  style={styles.name}
                  testID="cafe-sheet-name"
                >
                  <Heading level="cafeName">{cafe.name}</Heading>
                </Pressable>
                {large || asking || justSeen ? null : <CafeChip cafe={cafe} now={now} />}
              </View>
            )}

            {starting ? (
              <View
                style={styles.details}
                onLayout={measureStart('details')}
                testID="start-details"
              >
                {form.details}
              </View>
            ) : asking ? (
              <AskFriends cafe={cafe} />
            ) : justSeen ? (
              <FriendsSeeYou at={at} here={here} />
            ) : (
              <>
                <HereLine at={at} here={here} onLetSee={() => void allow()} />

                <RatingLine cafe={cafe} short={large} onPress={() => toFull(0, 'rating')} />

                {large ? null : (
                  <DetailLine
                    icon={Clock}
                    iconColor={status === 'closingSoon' ? 'caution' : 'white'}
                    weight={status === 'closingSoon' ? 'semibold' : 'regular'}
                    text={hoursLine(cafe, now)}
                    testID="cafe-hours"
                  />
                )}

                {hasCard(cafe) ? (
                  <CardHere cafe={cafe} onCard={actions.onCard} />
                ) : (
                  <AskForCard cafe={cafe} actions={actions} />
                )}

                {crowded && asksForLocation(position, at.mine !== null) ? (
                  <LocationLine onTurnOn={onTurnOnLocation} />
                ) : null}
              </>
            )}
          </ScrollView>

          {/* Where the details scroll, a thin line over the buttons says that they go on under it. */}
          <View
            style={scrolls ? styles.line : null}
            onLayout={(event) =>
              setButtonsTall(event.nativeEvent.layout.height - (scrolls ? GAP : 0))
            }
            testID="cafe-sheet-foot"
          >
            {starting ? (
              <View onLayout={measureStart('foot')} testID="start-foot">
                {form.foot}
              </View>
            ) : asking ? (
              <AskAnswers cafe={cafe} here={here} onAllow={() => void allow()} />
            ) : (
              <CafeButtons
                cafe={cafe}
                position={position}
                actions={actions}
                here={here}
                onCheckIn={() => void here.checkIn(cafe)}
                onTurnOnLocation={onTurnOnLocation}
                one={large}
                asks={!crowded}
                only={justSeen ? 'start' : undefined}
              />
            )}
          </View>
        </Animated.View>
      </GestureDetector>
      {actions.sheets}
      {form.sheets}
      {here.sheets}
    </>
  );
});

const PADDING_TOP = 10;
const GAP = 10;
/** What the sheet has around its details and its buttons: its handle, and the room between them. */
const AROUND = PADDING_TOP + sheet.handleAreaHeight + GAP + GAP + space[4];

export const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: space[4],
    right: space[4],
    bottom: explore.sheetGap,
    paddingTop: PADDING_TOP,
    paddingHorizontal: space[5],
    paddingBottom: space[4],
    gap: GAP,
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
  // In the room between the details and the buttons, from side to side: the sheet is no taller for it.
  line: {
    marginTop: -GAP,
    paddingTop: GAP - borderWidth.hairline,
    marginHorizontal: -space[5],
    paddingHorizontal: space[5],
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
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
});
