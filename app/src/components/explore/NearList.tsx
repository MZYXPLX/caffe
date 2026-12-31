// The list behind the line above the map (5.18 to 5.21, 21.34): what is on around here, over the map and with
// the map still in view. It moves as the café's sheet does, between a peek and the whole list: a swipe up or
// its handle shows it whole, a swipe down or a tap on the map puts it away. What is at its foot stays there.
import { MessagesSquare } from 'lucide-react-native';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { NearEvent, NearHangout, NearLine } from '../../data';
import { haptics } from '../../lib/haptics';
import { FRONT_HIGHEST_LARGE, FRONT_OVER_SHEET } from '../../lib/map/scroll';
import { fadeTo, handOverSpring, springConfig, underFinger } from '../../lib/motion';
import {
  nearEventAt,
  nearHangoutAt,
  nearHangoutMore,
  nearTitle,
  type NearAccess,
} from '../../lib/nearWords';
import {
  borderWidth,
  colors,
  explore,
  nearList as size,
  radii,
  sheet,
  sheetShadow,
  space,
  tapTarget,
  typeScale,
} from '../../theme';
import { FLICK_SPEED, rubberBand, SHEET_GO_ON } from '../../theme/motion';
import { ErrorLine } from '../ErrorLine';
import { useLittleRoom } from '../FootLine';
import { PersonCircle } from '../friends/parts';
import { Body, Button, CommunityMark, Icon, PressableScale, Text } from '../ui';
import type { TextProps } from '../ui/Text';
import { useLargeText } from '../ui/textScale';
import { MoreBar } from './MoreBar';

/** A drag this far down from its peek, or a flick down, puts it away. */
const CLOSE_DRAG = 80;

type Stop = 'peek' | 'whole';
type OnLines = TextProps['onTextLayout'];
/** Where a row stands and where the lines of its title end. */
type Lines = { from: number; height: number; title: readonly number[] };

/** Over and under the words of a row, and what shows under the last line at the peek. */
const ROW_PADDING = 6;
const UNDER_LINE = 6;

/**
 * How tall the list may be: whole, just under the top of the map; at its peek, so that the front café and
 * its name stay clear over it, and on a short map this share of it all the same.
 */
export function nearListMost(mapHeight: number): Record<Stop, number> {
  const whole = Math.max(0, mapHeight - explore.sheetGap - size.topGap);
  const clear = mapHeight - explore.sheetGap - FRONT_HIGHEST_LARGE - FRONT_OVER_SHEET;
  const peek = Math.min(mapHeight * size.peekMost, Math.max(mapHeight * size.peekLeast, clear));
  return { whole, peek: Math.min(whole, Math.round(peek)) };
}

export type NearListHandle = {
  /** Puts it away, as swiping it down does. */
  dismiss: () => void;
};

export type NearListProps = {
  line: NearLine;
  access: NearAccess;
  city: string;
  now: Date;
  mapHeight: number;
  /** The team is looking at their video: there is nothing to do but wait. */
  checking: boolean;
  /** Plan a hangout was tapped and is being looked at, and why that did not work. */
  busy: boolean;
  error: string | null;
  /** Null until the phone has said; then cuts and fades only when true. */
  reduceMotion: boolean;
  /** Preview only: pulled up from the start (5.20). */
  whole?: boolean;
  onHangout: (hangout: NearHangout) => void;
  onEvent: (event: NearEvent) => void;
  onVerify: () => void;
  onPlan: () => void;
  onClose: () => void;
  /** How much of the map it covers at its peek: the front café stands over it. */
  onPeek: (height: number) => void;
};

export const NearList = forwardRef<NearListHandle, NearListProps>(function NearList(
  {
    line,
    access,
    city,
    now,
    mapHeight,
    checking,
    busy,
    error,
    reduceMotion,
    whole: startsWhole = false,
    onHangout,
    onEvent,
    onVerify,
    onPlan,
    onClose,
    onPeek,
  },
  ref,
) {
  const large = useLargeText();
  const most = nearListMost(mapHeight);
  const { rows } = line;
  const isLocked = access === 'verify';
  const isEmpty = rows.length === 0;
  // On a short map, and with large text, what stands still would leave the rows no room: it scrolls too.
  const headStays = !large && most.whole >= size.staysFrom;
  const footStays = most.whole >= (large ? size.staysFromLarge : size.staysFrom);

  // As tall as what is in it, until that is measured by the usual height of its parts.
  const [parts, setParts] = useState<{ head?: number; body?: number; foot?: number }>({});
  const measured = (part: 'head' | 'body' | 'foot', height: number) =>
    setParts((was) => (was[part] === height ? was : { ...was, [part]: height }));
  const [lines, setLines] = useState<Record<string, Lines>>({});
  const setLine = (id: string, part: Partial<Lines>) =>
    setLines((was) => {
      const now = { ...(was[id] ?? { from: 0, height: 0, title: [] }), ...part };
      return JSON.stringify(now) === JSON.stringify(was[id]) ? was : { ...was, [id]: now };
    });
  const foot = isLocked && !isEmpty ? 0 : (parts.foot ?? size.foot);
  const natural =
    size.paddingTop +
    (parts.head ?? (isLocked ? size.headLocked : size.head)) +
    (parts.body ?? rows.length * size.row + (headStays ? 0 : size.head) + foot);
  const tall = Math.min(Math.ceil(natural), most.whole);
  // With nothing standing still at its foot the peek ends under a whole line, never through one: the last
  // that fits, of the titles and of the rows.
  const above = size.paddingTop + (parts.head ?? size.head);
  const wholeLines = footStays
    ? undefined
    : Object.values(lines)
        .filter(({ height }) => height > 0)
        .flatMap(({ from, height, title }) => [
          ...title.map((end) => from + ROW_PADDING + end + UNDER_LINE),
          from + height,
        ])
        .map((end) => Math.round(above + end))
        .filter((end) => end <= most.peek)
        .sort((a, b) => b - a)[0];
  // A few pixels more than its peek are no reason to pull it up: then it is all there from the start.
  const peek =
    tall - most.peek <= size.slack ? tall : footStays ? most.peek : (wholeLines ?? most.peek);
  /** From its peek to the whole of it. */
  const travel = tall - peek;
  const away = peek + explore.sheetGap + space[5];

  const [stop, setStop] = useState<Stop>(startsWhole ? 'whole' : 'peek');
  const isWhole = stop === 'whole' && travel > 0;
  // Then its rows scroll, and it moves from its head alone, so that the two drags never fight.
  const scrolls = isWhole && natural > most.whole;
  // Where there is this little room the rows can end right where the foot begins: a line over it then says
  // that they go on under it.
  const goesOn = useLittleRoom() && (isWhole ? scrolls : travel > 0);

  // With no foot a bar at its side says so.
  const [offset, setOffset] = useState(0);
  const shown = (isWhole ? tall : peek) - above;
  const hasMore = !footStays && parts.body !== undefined && (isWhole ? scrolls : travel > 0);

  // It keeps its place when rows go or when it goes back to its peek, and would then show a cut row over nothing.
  const scroller = useRef<ScrollViewInstance>(null);
  const scrolled = useRef(0);
  const furthest = scrolls ? Math.ceil(natural) - most.whole : 0;
  useEffect(() => {
    if (scrolled.current <= furthest) return;
    scrolled.current = furthest;
    scroller.current?.scrollTo({ y: furthest, animated: false });
  }, [furthest]);

  /** 0 at its peek, less than that further up, and more on its way out. */
  const y = useSharedValue(startsWhole ? -travel : reduceMotion ? 0 : away);
  const seen = useSharedValue(reduceMotion ? 0 : 1);
  const grab = useSharedValue(0);
  const ends = useSharedValue({ whole: -travel, away });
  useEffect(() => {
    ends.set({ whole: -travel, away });
  }, [travel, away, ends]);
  // What is in it may change while somebody looks: whole stays whole. On its way there the spring takes it.
  const travelled = useRef(travel);
  useEffect(() => {
    if (travelled.current === travel) return;
    travelled.current = travel;
    if (stop === 'whole') y.set(-travel);
  }, [stop, travel, y]);
  useEffect(() => onPeek(peek), [onPeek, peek]);

  const goTo = useCallback(
    (next: Stop, velocity = 0) => {
      setStop(next);
      cancelAnimation(y);
      const to = next === 'whole' ? ends.value.whole : 0;
      y.set(reduceMotion ? to : withSpring(to, springConfig('sheet', velocity)));
    },
    [y, ends, reduceMotion],
  );
  const dismiss = useCallback(
    (velocity = 0) => {
      cancelAnimation(y);
      if (reduceMotion) {
        onClose();
        return;
      }
      y.set(
        withSpring(ends.value.away, handOverSpring('sheet', velocity), (done) => {
          if (done) scheduleOnRN(onClose);
        }),
      );
    },
    [y, ends, reduceMotion, onClose],
  );
  useImperativeHandle(ref, () => ({ dismiss: () => dismiss() }), [dismiss]);

  // It rises once, as it opens.
  useEffect(() => {
    haptics.light();
    if (reduceMotion) seen.set(fadeTo(1));
    else if (!startsWhole) y.set(withSpring(0, springConfig('sheet')));
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The drag's configs are made once (see CafeSheet): what they call goes through a ref.
  const reduced = useSharedValue(reduceMotion);
  const jobs = useRef({ dismiss, goTo });
  useEffect(() => {
    reduced.set(reduceMotion);
    jobs.current = { dismiss, goTo };
  });
  const drag = useMemo(() => {
    const leave = (velocity: number) => jobs.current.dismiss(velocity);
    const settle = (next: Stop, velocity: number) => jobs.current.goTo(next, velocity);
    return {
      activeOffsetY: [-8, 8] as [number, number],
      // Caught once it is a drag, not at the first touch: a tap while it moves would leave it hanging.
      onActivate: () => {
        'worklet';
        cancelAnimation(y);
        grab.set(y.value);
      },
      onUpdate: (event: { translationY: number }) => {
        'worklet';
        const range = { low: ends.value.whole, high: 0 };
        const drag = { from: grab.value, moved: event.translationY };
        y.set(underFinger(drag, range, reduced.value ? 0 : rubberBand.sheet));
      },
      onDeactivate: (event: { translationY: number; velocityY: number }) => {
        'worklet';
        const v = event.velocityY;
        const at = y.value;
        const top = ends.value.whole;
        const fromPeek = top === 0 || grab.value > top / 2;
        if (at >= 0 && fromPeek && (event.translationY > CLOSE_DRAG || v > FLICK_SPEED)) {
          scheduleOnRN(leave, v);
          return;
        }
        const flick = Math.abs(v) > FLICK_SPEED;
        const share = top === 0 ? 0 : at / top;
        const up =
          top !== 0 && (flick ? v < 0 : fromPeek ? share > SHEET_GO_ON : share > 1 - SHEET_GO_ON);
        scheduleOnRN(settle, up ? 'whole' : 'peek', v);
      },
    };
  }, [y, grab, ends, reduced]);
  const panConfig = useMemo(
    () => ({ ...drag, testID: 'near-list-pan', enabled: !scrolls }),
    [drag, scrolls],
  );
  const headConfig = useMemo(
    () => ({ ...drag, testID: 'near-list-head-pan', enabled: scrolls }),
    [drag, scrolls],
  );
  const pan = usePanGesture(panConfig);
  const headPan = usePanGesture(headConfig);

  // The list is cut at its foot, and slides up behind that cut: its foot stays where it is.
  const cut = useAnimatedStyle(() => ({
    opacity: seen.value,
    transform: [{ translateY: Math.max(0, y.value) }],
  }));
  const move = useAnimatedStyle(() => ({
    transform: [{ translateY: travel + Math.min(0, y.value) }],
  }));
  const still = useAnimatedStyle(() => ({
    transform: [{ translateY: -travel - Math.min(0, y.value) }],
  }));
  const shade = useAnimatedStyle(() => ({
    opacity: seen.value,
    transform: [{ translateY: y.value }],
  }));

  const title = (
    <Text variant="code" accessibilityRole="header" testID="near-list-title">
      {nearTitle(line, access, city)}
    </Text>
  );
  const verifyOnce = <Body small>Verify once with a picture and a short video.</Body>;
  const toVerify =
    !isLocked || isEmpty ? null : checking ? (
      <View testID="near-list-checking">
        <Text variant="small" weight="semibold">
          Our team is checking your video
        </Text>
        <Text variant="small">You can join once you are verified.</Text>
      </View>
    ) : (
      <>
        {large ? null : verifyOnce}
        <Button label="Verify to join" onPress={onVerify} testID="near-list-verify" />
        {/* With large text the button comes first: it is in view as the list comes up. */}
        {large ? verifyOnce : null}
      </>
    );
  const plan =
    isLocked && !isEmpty ? null : (
      <View
        style={styles.foot}
        onLayout={(event) => measured('foot', Math.ceil(event.nativeEvent.layout.height))}
      >
        {error ? <ErrorLine text={error} testID="near-list-error" /> : null}
        <Button
          variant={isEmpty ? 'primary' : 'secondary'}
          label="Plan a hangout"
          disabled={busy}
          onPress={onPlan}
          testID="near-list-plan"
        />
      </View>
    );
  const handle =
    travel === 0
      ? { label: 'Close the list', press: () => dismiss() }
      : isWhole
        ? { label: 'Show less of the list', press: () => goTo('peek') }
        : { label: 'Show the whole list', press: () => goTo('whole') };

  return (
    <>
      <Animated.View pointerEvents="none" style={[styles.shade, { height: peek }, shade]} />
      <Animated.View pointerEvents="box-none" style={[styles.cut, { height: tall }, cut]}>
        <GestureDetector gesture={pan}>
          <Animated.View
            testID="near-list"
            onAccessibilityEscape={() => dismiss()}
            style={[styles.list, { height: tall }, move]}
          >
            {/* Pulled past the top, its surface carries on below it. */}
            <View style={styles.skirt} />
            <GestureDetector gesture={headPan}>
              <View
                collapsable={false}
                style={styles.head}
                onLayout={(event) => measured('head', Math.ceil(event.nativeEvent.layout.height))}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={handle.label}
                  onPress={handle.press}
                  hitSlop={HANDLE_SLOP}
                  style={styles.handleArea}
                  testID="near-list-handle"
                >
                  <View style={styles.handle} />
                </Pressable>
                {headStays ? title : null}
                {headStays ? toVerify : null}
              </View>
            </GestureDetector>
            <ScrollView
              ref={scroller}
              testID="near-list-rows"
              scrollEnabled={scrolls}
              showsVerticalScrollIndicator={scrolls && !hasMore}
              bounces={false}
              style={styles.scroller}
              contentContainerStyle={{ paddingBottom: plan && footStays ? foot : 0 }}
              onContentSizeChange={(_, height) => measured('body', Math.ceil(height))}
              onScroll={({ nativeEvent: { contentOffset } }) => {
                scrolled.current = contentOffset.y;
                if (hasMore) setOffset(contentOffset.y);
              }}
              scrollEventThrottle={16}
            >
              {headStays ? null : (
                <View style={styles.head}>
                  {title}
                  {toVerify}
                </View>
              )}
              {rows.map((row, i) => {
                const id = row.kind === 'event' ? row.event.id : row.hangout.id;
                const shared = {
                  now,
                  first: i === 0,
                  onLines: (event: Parameters<NonNullable<OnLines>>[0]) =>
                    setLine(id, {
                      title: event.nativeEvent.lines.map((line) => line.y + line.height),
                    }),
                };
                // Measured from outside: inside its own touch area a row stands at 0.
                return (
                  <View
                    key={`${row.kind}-${id}`}
                    onLayout={({ nativeEvent: { layout } }) =>
                      setLine(id, { from: layout.y, height: layout.height })
                    }
                    testID={`near-row-${i}`}
                  >
                    {row.kind === 'event' ? (
                      <EventRow {...shared} event={row.event} onPress={() => onEvent(row.event)} />
                    ) : (
                      <HangoutRow
                        {...shared}
                        hangout={row.hangout}
                        onPress={() => onHangout(row.hangout)}
                      />
                    )}
                  </View>
                );
              })}
              {plan ? footStays ? null : plan : <View style={styles.end} />}
            </ScrollView>
            {hasMore ? (
              <MoreBar
                room={shown}
                all={parts.body!}
                offset={isWhole ? offset : 0}
                top={above}
                testID="near-list-more"
              />
            ) : null}
            {plan && footStays ? (
              <Animated.View
                style={[styles.stays, goesOn ? styles.line : null, still]}
                testID="near-list-foot"
              >
                {plan}
              </Animated.View>
            ) : null}
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    </>
  );
});

/** A row: what it is, when and where, and what more is known. */
function Row({
  mark,
  title,
  end,
  at,
  more,
  spoken,
  hint,
  first,
  isOn = false,
  onPress,
  onLines,
  testID,
}: {
  mark: ReactNode;
  title: string;
  /** "Now" or "Women only", at the end of the title; under it with large text. */
  end?: ReactNode;
  isOn?: boolean;
  at: string;
  more: string | null;
  spoken: (string | null | false)[];
  hint: string;
  first: boolean;
  onPress: () => void;
  onLines: OnLines;
  testID: string;
}) {
  const large = useLargeText();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={spoken.filter(Boolean).join(', ')}
      accessibilityHint={hint}
      onPress={onPress}
      style={[styles.row, first ? null : styles.rule]}
      testID={testID}
    >
      {mark}
      <View style={styles.words}>
        <View style={[styles.titleRow, isOn ? styles.level : null]}>
          <Text weight="semibold" style={styles.words} onTextLayout={onLines}>
            {title}
          </Text>
          {large ? null : end}
        </View>
        {large ? end : null}
        <Text variant="small" tabular>
          {at}
        </Text>
        {more ? (
          <Text variant="small" color="textMuted" tabular>
            {more}
          </Text>
        ) : null}
      </View>
    </PressableScale>
  );
}

function HangoutRow({
  hangout,
  now,
  first,
  onPress,
  onLines,
}: {
  hangout: NearHangout;
  now: Date;
  first: boolean;
  onPress: () => void;
  onLines: OnLines;
}) {
  const { locked, starter, title, womenOnly } = hangout;
  const at = nearHangoutAt(hangout, now);
  // Not verified: the day says "Now" already, and nothing more is known.
  const isOn = hangout.now && !locked;
  const more = locked ? null : nearHangoutMore(hangout, isOn);
  return (
    <Row
      testID={`near-hangout-${hangout.id}`}
      mark={
        starter && !locked ? (
          <PersonCircle person={starter} size={size.mark} />
        ) : (
          // The same for everybody whose name is not known.
          <View style={styles.mark}>
            <Icon icon={MessagesSquare} size="detail" />
          </View>
        )
      }
      title={title}
      end={
        isOn ? (
          <View style={styles.now}>
            <NowDot />
            <Text variant="small" weight="semibold">
              Now
            </Text>
          </View>
        ) : womenOnly ? (
          <Text variant="label">Women only</Text>
        ) : null
      }
      at={at}
      more={more}
      spoken={[title, isOn && 'Now', at, womenOnly && !isOn && 'Women only', more]}
      hint={locked ? 'Verify first to see it' : 'Opens the hangout'}
      isOn={isOn}
      first={first}
      onPress={onPress}
      onLines={onLines}
    />
  );
}

/** The dot of what is on now: on its row, and on the line above the map (21.33). */
export const NowDot = () => <View style={styles.dot} testID="now-dot" />;

function EventRow({
  event,
  now,
  first,
  onPress,
  onLines,
}: {
  event: NearEvent;
  now: Date;
  first: boolean;
  onPress: () => void;
  onLines: OnLines;
}) {
  const { community, title } = event;
  const at = nearEventAt(event, now);
  const more = `Event by ${community.name}`;
  return (
    <Row
      testID={`near-event-${event.id}`}
      mark={<CommunityMark id={community.id} name={community.name} size="near" />}
      title={title}
      at={at}
      more={more}
      spoken={[title, at, more]}
      hint="Opens the event"
      first={first}
      onPress={onPress}
      onLines={onLines}
    />
  );
}

const beyond = (tapTarget.regular - sheet.handleAreaHeight) / 2;
const HANDLE_SLOP = { top: beyond, bottom: beyond };

const styles = StyleSheet.create({
  cut: {
    position: 'absolute',
    left: space[4],
    right: space[4],
    bottom: explore.sheetGap,
    overflow: 'hidden',
    borderRadius: radii.card,
  },
  shade: {
    position: 'absolute',
    left: space[4],
    right: space[4],
    bottom: explore.sheetGap,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    boxShadow: sheetShadow,
  },
  list: {
    paddingTop: size.paddingTop,
    paddingHorizontal: space[5],
    borderTopLeftRadius: radii.card,
    borderTopRightRadius: radii.card,
    backgroundColor: colors.surface,
  },
  skirt: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: radii.card,
    bottom: -explore.hut,
    backgroundColor: colors.surface,
  },
  head: {
    paddingBottom: space[2],
    gap: space[2],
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
  scroller: {
    flex: 1,
  },
  row: {
    minHeight: tapTarget.regular,
    paddingVertical: ROW_PADDING,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
  },
  rule: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  mark: {
    width: size.mark,
    height: size.mark,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: size.mark / 2,
    backgroundColor: colors.surfaceInner,
  },
  words: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space[2],
  },
  /** "Now" is as tall as the first line of the title, so the lines under it stand as in the other rows. */
  level: {
    alignItems: 'flex-start',
  },
  now: {
    minHeight: typeScale.body.lineHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.text,
  },
  foot: {
    paddingTop: space[2],
    paddingBottom: space[4],
    gap: space[2],
    backgroundColor: colors.surface,
  },
  stays: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space[5],
  },
  line: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  end: {
    height: space[4],
  },
});
