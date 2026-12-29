// The Explore map that scrolls up (D57, canvas 3a to 3f and C1a to C1c): one fixed isometric
// view, one café per row, the nearest at the front. A swipe down moves up the map exactly one
// café, on the same spring as a tap on a café further away; the ends stretch. Everything
// moves from shared values on the UI thread, and is never redrawn while the map moves (canvas
// Motion, "Limits for mid-range phones").
//
// Three rules keep it in step on a phone. All the rows stand in one world layer, and only that
// layer moves with the map, in the same frame as the streets and from the same value: a row's own
// layers change only as it fades or as a filter closes the rows up, so a frame of movement is one
// change, not three for every café. Nothing renders in React while the map moves: the screen hears
// of the café in focus once the map is at rest, since a render mid-move holds up the layers.
// The pan's config is made once: Gesture Handler sends a new config to the phone and rebuilds its
// UI-thread handler whenever the object changes. And the rows are memoised, with each café an
// image drawn once and kept (map/CafeIconCanvas), so a focus change redraws no café.
import { ArrowDown } from 'lucide-react-native';
import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Ellipse } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import type { Tone } from '../../lib/map/cafes';
import {
  columnAt,
  columnBetween,
  columns,
  dragTo,
  HINT_GONE,
  isWrongWay,
  pastEnd,
  ROW,
  rowGround,
  rowStrength,
  labelStrength,
  markStrength,
  swipeTo,
} from '../../lib/map/scroll';
import { easing, fadeTo, springConfig, timeTo } from '../../lib/motion';
import { borderWidth, colors, explore, mixColor, radii, space, type ColorToken } from '../../theme';
import { duration, moments } from '../../theme/motion';
import { CommunityMark, Icon, Text } from '../ui';
import { cafeIconHeight, ICON_VIEW, type Addition, type CafeLook } from '../../lib/cafeIcon';
import { CafeIconCanvasLoader } from './CafeIconCanvasLoader';
import { BAND, streetWindow } from '../../lib/map/streets';
import { MapStreets, StreetBands } from './MapStreets';

/** A community's event floating over its host café (Events on). */
export type MapMark = {
  eventId: string;
  communityId: string;
  name: string;
  /** "Margin Notes at Juniper, tonight". */
  spoken: string;
  brightness: 'today' | 'thisWeek';
};

/** One café's row, in the order of the map, front first. */
export type MapRow = {
  id: string;
  /** Outlined, when another café is in focus: "Juniper · 7 min". */
  label: string;
  /** Filled, in focus: the name only (or "Name · Closed"). */
  focusLabel: string;
  /** The café's building and paint (D65). */
  look: CafeLook;
  tone: Tone;
  closed: boolean;
  rewardReady: boolean;
  /** What is going on, drawn into the scene: at most two (4.3 to 4.5). */
  additions: readonly Addition[];
  /** A pink café that also counts for a challenge: a cyan diamond on its label. */
  diamond: boolean;
  /** "Grove Coffee, your card, 4 min walk, open until 6 pm". */
  spoken: string;
  /** At most two marks; the rest are `more`. */
  marks: MapMark[];
  more: number;
  /** A filter keeps it on the map. */
  shown: boolean;
};

export type ScrollMapHandle = {
  /** Brings the café at this place in the shown order to the front. */
  goTo: (place: number) => void;
};

export type ScrollMapProps = {
  rows: MapRow[];
  width: number;
  height: number;
  /** Where the front row's ground stands, from the top of the map. */
  front: number;
  /** The café in front to begin with. */
  startId: string | null;
  reduceMotion: boolean;
  /** The café in focus changed, or there is none. */
  onFocus: (id: string | null) => void;
  /** The café in focus was tapped. */
  onOpen: (id: string) => void;
  onMark: (eventId: string) => void;
  onMore: (cafeId: string) => void;
};

/** A row's box: its ground stands this far down it, with room for the label and marks above. */
const GROUND = 160;
const BOX_HEIGHT = 210;
/** The label's top, the stem and the marks, above the ground (canvas Explore). */
const LABEL_TOP = 104;
const STEM = 12;
const MARK = 32;
const MARK_GAP = 4;
/** The tap area on a hut: never under 48, here 104 by 128 (map guide, "Huts"). */
const HIT = { width: 104, height: 128, top: 100 };
/** The dashed ring under the café in focus, from the hut's own drawing (Hut board). */
const RING = { width: 94, height: 46, rx: 45.4, ry: 21.4, dash: '3.4 3.4', stroke: 1.4 };
/** The marks' top stands this far above the row's ground, over the label and its stem. */
const MARKS_ABOVE = LABEL_TOP + STEM + MARK;
/** Marks closer than this to the top of the map move beside the label, over this many px. */
const MARKS_ROOM = 4;
const BESIDE_OVER = 24;
/**
 * On a phone the streets move in a world layer of their own by the same transform as the cafés'
 * (see StreetBands). On the web each canvas is a WebGL context and a browser keeps 16, so the
 * streets stay one canvas, moved inside it; the web draws it in the same frame as the cafés.
 */
const STREETS_IN_WORLD = Platform.OS !== 'web';

/** Rows a screen reader can reach above the front one: what is on screen. */
const ROWS_IN_VIEW = 6;

/**
 * A city can have a hundred cafés and a phone shows six or seven. Sixty of them made the map three
 * times as slow to open, so a long map holds only the ones around the front. Moving a café costs
 * nearly nothing and bringing one in does, so they change in steps of this many places, once the
 * map is at rest and far off the screen; and a map of up to WHOLE cafés is all there from the start.
 */
const STEP = 4;
const WHOLE = 16;

/** What is on the map: the cafés, by row, and the places it can move over while it holds them. */
type Around = { cafes: ReadonlySet<number>; from: number; to: number };

/** The cafés around a step: enough for the map to move a step back, and two on. */
function around(pattern: string, step: number, height: number): Around {
  const count = pattern.replace(/0/g, '').length;
  const from = count <= WHOLE ? -1 : (step - 1) * STEP - 1;
  const to = count <= WHOLE ? count : (step + 2) * STEP;
  const cafes = new Set<number>();
  let place = 0;
  for (let k = 0; k < pattern.length; k++) {
    if (pattern[k] !== '1') continue;
    if (place >= from && place <= to + Math.ceil(height / ROW)) cafes.add(k);
    place++;
  }
  return { cafes, from, to };
}

/** No café and no "none": what the map says next is news. */
const UNTOLD = -3;

/**
 * The café in focus once a filter has changed what is on the map, -1 for none: the same one while
 * it stays, or else the one that closes up into its place (the last, if the map is now shorter).
 */
function focusAfter(before: string, pattern: string, row: number): number {
  if (pattern[row] === '1') return row;
  const place = row < 0 ? 0 : before.slice(0, row).replace(/0/g, '').length;
  let found = -1;
  let passed = 0;
  for (let k = 0; k < pattern.length && passed <= place; k++) {
    if (pattern[k] !== '1') continue;
    found = k;
    passed++;
  }
  return found;
}

const both = (a: Around, b: Around | null): Around =>
  b
    ? {
        cafes: new Set([...a.cafes, ...b.cafes]),
        from: Math.min(a.from, b.from),
        to: Math.max(a.to, b.to),
      }
    : a;

/** Longer than a filter's change takes: the fade, and the camera spring to its end. */
const CLOSED_UP = 1500;

const TONE: Record<Tone, ColorToken> = { pink: 'pink', cyan: 'cyan', white: 'white' };

/** Where each shown café stands in order; a café a filter leaves out keeps its last place. */
function slotsFor(rows: MapRow[], before: readonly number[] | null): number[] {
  let place = 0;
  return rows.map((row, k) => (row.shown ? place++ : (before?.[k] ?? k)));
}

const keepsOf = (rows: MapRow[]) => rows.map((row) => (row.shown ? 1 : 0));

/** Memoised: the screen around it re-renders as the card changes; the map need not. */
export const ScrollMap = memo(
  forwardRef<ScrollMapHandle, ScrollMapProps>(function ScrollMap(
    { rows, width, height, front, startId, reduceMotion, onFocus, onOpen, onMark, onMore },
    ref,
  ) {
    const cols = useMemo(() => columns(width), [width]);
    const shownCount = rows.filter((row) => row.shown).length;
    // The café asked for, or the first one a filter keeps: the first of all may be left out.
    const asked = rows.findIndex((row) => row.id === startId && row.shown);
    const startRow =
      asked >= 0
        ? asked
        : Math.max(
            0,
            rows.findIndex((row) => row.shown),
          );
    const firstSlots = useMemo(() => slotsFor(rows, null), []); // eslint-disable-line react-hooks/exhaustive-deps

    const startPos = rows[startRow]?.shown ? firstSlots[startRow]! : 0;
    const pos = useSharedValue(startPos);
    const frontAt = useSharedValue(front);
    const slots = useSharedValue<number[]>(firstSlots);
    const keeps = useSharedValue<number[]>(keepsOf(rows));
    const shown = useSharedValue<number[]>(keepsOf(rows));
    const lit = useSharedValue<number[]>(rows.map((_, k) => (k === startRow ? 1 : 0)));
    const last = useSharedValue(Math.max(0, shownCount - 1));
    const target = useSharedValue(startPos);
    // Where the rows are to stand: a filter has them there a moment after the tap.
    const settled = useSharedValue<number[]>(firstSlots);
    // A swipe's mode: 0 not yet moved the map, 1 moved it one café, 2 stretching past an end.
    const drag = useSharedValue({ start: 0, from: 0, mode: 0, down: false });
    const hintOn = useSharedValue(0);
    const reduced = useSharedValue(reduceMotion);

    const firstFocus = rows[startRow]?.shown ? startRow : -1;
    const [focusRow, setFocusRow] = useState(firstFocus);
    // The café in focus on the UI thread, and the last one the screen was told of.
    const focusAt = useSharedValue(firstFocus);
    const told = useSharedValue(firstFocus);
    const [hint, setHint] = useState(false);

    // The latest props and focus, so the callbacks handed to the rows never change.
    const latest = useRef({ rows, focusRow, reduceMotion, onOpen, onMark, onMore });
    useEffect(() => {
      latest.current = { rows, focusRow, reduceMotion, onOpen, onMark, onMore };
    });

    useEffect(() => {
      reduced.set(reduceMotion);
    }, [reduceMotion, reduced]);

    // The front row moves up clear of the sheet, and back, on the camera spring.
    useEffect(() => {
      frontAt.set(reduceMotion ? front : withSpring(front, springConfig('camera')));
    }, [front, reduceMotion, frontAt]);

    // The café in focus is the shown one nearest the front row.
    useAnimatedReaction(
      () => {
        let best = -1;
        let gap = Infinity;
        const at = slots.value;
        const kept = keeps.value;
        for (let k = 0; k < at.length; k++) {
          const d = Math.abs((at[k] ?? 0) - pos.value);
          if (kept[k] === 1 && d < gap) {
            gap = d;
            best = k;
          }
        }
        return best;
      },
      (now, before) => {
        if (now === before) return;
        focusAt.set(now);
        const on = slots.value.map((_, k) => (k === now ? 1 : 0));
        lit.set(reduced.value ? on : timeTo(on, duration.fast, easing.out));
      },
    );

    // The screen hears of it once the map is at rest: no finger down, no settling, and the rows
    // closed up after a filter (until then the café nearest the front may be only passing by).
    useAnimatedReaction(
      () => {
        const closing = slots.value.some(
          (slot, k) => Math.abs(slot - (settled.value[k] ?? k)) > 0.001,
        );
        const moving = drag.value.down || Math.abs(pos.value - target.value) > 0.001;
        return moving || closing ? -2 : focusAt.value;
      },
      (now) => {
        if (now === -2 || now === told.value) return;
        told.set(now);
        scheduleOnRN(setFocusRow, now);
      },
    );

    // The hint leaves once the map has moved on.
    useAnimatedReaction(
      () => hintOn.value === 1 && pos.value > HINT_GONE,
      (gone) => {
        if (!gone) return;
        hintOn.set(0);
        scheduleOnRN(setHint, false);
      },
    );

    // Before the frame is painted, so the screen's card changes along with the map.
    const reported = useRef<string | null | undefined>(undefined);
    useLayoutEffect(() => {
      const id = focusRow >= 0 ? (rows[focusRow]?.id ?? null) : null;
      if (reported.current === id) return;
      reported.current = id;
      onFocus(id);
    }, [focusRow, rows, onFocus]);

    // A filter: cafés it leaves out fade, then the rest close up in the same order.
    const pattern = rows.map((row) => (row.shown ? '1' : '0')).join('');
    const lastPattern = useRef(pattern);
    // A filter changes the café in focus in the same render as the cafés, so there is never a
    // moment with none. The map says where it came to rest once it gets there.
    const [focusIn, setFocusIn] = useState(pattern);
    if (focusIn !== pattern) {
      setFocusIn(pattern);
      setFocusRow(focusAfter(focusIn, pattern, focusRow));
    }
    useEffect(() => {
      if (lastPattern.current === pattern) return;
      lastPattern.current = pattern;
      const next = slotsFor(rows, slots.value);
      const kept = keepsOf(rows);
      const focusId = focusRow >= 0 ? rows[focusRow]?.id : null;
      const stays = rows.findIndex((row) => row.id === focusId && row.shown);
      const count = kept.filter(Boolean).length;
      const to =
        stays >= 0 ? next[stays]! : Math.min(Math.max(0, count - 1), Math.round(pos.value));
      // Where it is all going first, so nothing is told of a café only passing the front.
      settled.set(next);
      target.set(to);
      keeps.set(kept);
      last.set(Math.max(0, count - 1));
      cancelAnimation(pos);
      if (reduceMotion) {
        shown.set(fadeTo(kept));
        slots.set(next);
        pos.set(to);
      } else {
        shown.set(timeTo(kept, duration.fast, easing.in));
        slots.set(withDelay(duration.fast, withSpring(next, springConfig('camera'))));
        pos.set(withDelay(duration.fast, withSpring(to, springConfig('camera'))));
      }
      // The café in focus was chosen here, not by the map, so the map says where it comes to
      // rest whatever it said before.
      told.set(UNTOLD);
    }, [pattern]); // eslint-disable-line react-hooks/exhaustive-deps

    // One move for a tap on a café further away and for a swipe, so the two look the same. A new
    // move while the map still moves carries its speed on from where it is: no jump.
    const moveTo = useCallback(
      (to: number) => {
        'worklet';
        target.set(to);
        pos.set(reduced.value ? to : withSpring(to, springConfig('camera')));
      },
      [pos, target, reduced],
    );
    const goTo = useCallback(
      (place: number) => {
        const count = latest.current.rows.filter((row) => row.shown).length;
        moveTo(Math.min(Math.max(0, place), Math.max(0, count - 1)));
      },
      [moveTo],
    );
    useImperativeHandle(ref, () => ({ goTo }), [goTo]);

    // Made once (see the top of this file). Its callbacks run on the UI thread.
    const panConfig = useMemo(
      () => ({
        testID: 'scroll-map-pan',
        activeOffsetY: [-8, 8] as [number, number],
        onBegin: () => {
          'worklet';
          // A swipe while the map still moves goes one café on from where it is heading.
          drag.set({ start: pos.value, from: target.value, mode: 0, down: true });
        },
        onUpdate: (event: { translationY: number }) => {
          'worklet';
          const d = drag.value;
          // One café per swipe, however long or fast: the rest of the swipe is ignored.
          if (d.mode === 1) return;
          const dy = event.translationY;
          const to = swipeTo(d.from, dy, last.value);
          if (to !== d.from) {
            drag.set({ ...d, mode: 1 });
            moveTo(to);
            return;
          }
          // The wrong way at an end, the map stretches with the finger to show the list ends.
          if (d.mode === 2 || pastEnd(d.from, dy, last.value)) {
            if (d.mode !== 2) {
              cancelAnimation(pos);
              drag.set({ ...d, mode: 2 });
            }
            const push = last.value === 0 ? dy : d.from <= 0 ? Math.min(0, dy) : Math.max(0, dy);
            pos.set(dragTo(d.start, push, last.value, reduced.value));
            // Swiping up at the nearest café: the map also says which way to go, if there is
            // a café that way.
            if (hintOn.value === 0 && last.value > 0 && isWrongWay(d.start, dy)) {
              hintOn.set(1);
              scheduleOnRN(setHint, true);
            }
          }
        },
        onFinalize: () => {
          'worklet';
          const d = drag.value;
          // A stretch springs back to the end on release.
          if (d.mode === 2) moveTo(d.from);
          drag.set({ ...d, down: false });
        },
      }),
      [pos, target, drag, last, reduced, hintOn, moveTo],
    );
    const pan = usePanGesture(panConfig);

    const place = useMemo(() => slotsFor(rows, null), [rows]);
    // The step the map stands at, told once it is at rest like the café in focus. A run of quick
    // swipes that nears the end of what is there says so while it moves.
    const [step, setStep] = useState(Math.floor(startPos / STEP));
    const stepAt = useSharedValue(Math.floor(startPos / STEP));
    useAnimatedReaction(
      () => {
        const to = Math.floor(target.value / STEP);
        const moving = drag.value.down || Math.abs(pos.value - target.value) > 0.001;
        return moving && Math.abs(to - stepAt.value) < 2 ? stepAt.value : to;
      },
      (to) => {
        if (to === stepAt.value) return;
        stepAt.set(to);
        scheduleOnRN(setStep, to);
      },
    );
    // While a filter closes the cafés up, what stood on the map stays with what comes.
    const [filter, setFilter] = useState<{ pattern: string; before: Around | null }>({
      pattern,
      before: null,
    });
    if (filter.pattern !== pattern) {
      setFilter({ pattern, before: both(around(filter.pattern, step, height), filter.before) });
    }
    useEffect(() => {
      if (!filter.before) return;
      const done = setTimeout(() => setFilter((now) => ({ ...now, before: null })), CLOSED_UP);
      return () => clearTimeout(done);
    }, [filter.before]);
    const there = both(around(pattern, step, height), filter.before);
    const [near, far] = streetWindow(there.from, there.to, front, height, shownCount);
    // The world layer reaches above the map's top by every row and a screen, so each row stands
    // inside it (a touch outside its parent's box never reaches a button on Android).
    const world = (rows.length + 2) * ROW + height + BOX_HEIGHT + 2 * BAND;
    const worldMoves = useAnimatedStyle(() => ({
      transform: [{ translateY: frontAt.value + pos.value * ROW }],
    }));
    const focusSlot = focusRow >= 0 ? place[focusRow]! : -1;

    // Stable for every row: a tap on the café in focus opens it, on another brings it forward.
    const tap = useCallback(
      (k: number) => {
        const now = latest.current;
        if (k === now.focusRow) {
          now.onOpen(now.rows[k]!.id);
          return;
        }
        goTo(slotsFor(now.rows, null)[k]!);
      },
      [goTo],
    );
    const mark = useCallback((eventId: string) => latest.current.onMark(eventId), []);
    const more = useCallback((cafeId: string) => latest.current.onMore(cafeId), []);

    function goBy(by: number) {
      const to = Math.min(Math.max(0, focusSlot + by), shownCount - 1);
      goTo(to);
      const k = rows.findIndex((row, i) => row.shown && place[i] === to);
      if (k >= 0) AccessibilityInfo.announceForAccessibility(rows[k]!.spoken);
    }

    return (
      <View testID="map" style={[styles.map, { width, height }]}>
        <GestureDetector gesture={pan}>
          <View style={StyleSheet.absoluteFill}>
            <MapStreets
              width={width}
              height={height}
              cafes={shownCount}
              pos={pos}
              front={frontAt}
              bandsElsewhere={STREETS_IN_WORLD}
            />
            {STREETS_IN_WORLD ? (
              <Animated.View
                testID="map-streets-world"
                pointerEvents="none"
                style={[styles.world, { top: -world, width, height: world + height }, worldMoves]}
              >
                <StreetBands
                  width={width}
                  height={height}
                  cafes={shownCount}
                  world={world}
                  near={near}
                  far={far}
                />
              </Animated.View>
            ) : null}
            <Animated.View
              testID="map-world"
              pointerEvents="box-none"
              style={[styles.world, { top: -world, width, height: world + height }, worldMoves]}
            >
              {rows
                .map((row, k) => ({ row, k }))
                .filter(({ k }) => there.cafes.has(k))
                .reverse()
                .map(({ row, k }) => (
                  <Row
                    key={row.id}
                    row={row}
                    index={k}
                    cols={cols}
                    x={columnAt(place[k]!, cols)}
                    world={world}
                    width={width}
                    height={height}
                    pos={pos}
                    front={frontAt}
                    slots={slots}
                    shown={shown}
                    lit={lit}
                    focus={k === focusRow}
                    reachable={
                      row.shown &&
                      focusSlot >= 0 &&
                      place[k]! >= focusSlot &&
                      place[k]! <= focusSlot + ROWS_IN_VIEW
                    }
                    reduceMotion={reduceMotion}
                    onTap={tap}
                    onMark={mark}
                    onMore={more}
                  />
                ))}
            </Animated.View>
          </View>
        </GestureDetector>

        {hint ? <Hint reduceMotion={reduceMotion} /> : null}

        {shownCount > 1 ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next café, further up the map"
              onPress={() => goBy(1)}
              style={styles.unseen}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous café, nearer"
              onPress={() => goBy(-1)}
              style={styles.unseen}
            />
          </>
        ) : null}
      </View>
    );
  }),
);

type RowProps = {
  row: MapRow;
  index: number;
  cols: number[];
  x: number;
  /** How far down the world layer the map's y = 0 stands, before the layer moves. */
  world: number;
  width: number;
  height: number;
  pos: SharedValue<number>;
  front: SharedValue<number>;
  slots: SharedValue<number[]>;
  shown: SharedValue<number[]>;
  lit: SharedValue<number[]>;
  focus: boolean;
  reachable: boolean;
  reduceMotion: boolean;
  /** Called with the row's index. */
  onTap: (index: number) => void;
  onMark: (eventId: string) => void;
  /** Called with the café's id. */
  onMore: (cafeId: string) => void;
};

/** A row re-renders only when its own café, place, focus or reach changes. */
const Row = memo(function Row({
  row,
  index,
  cols,
  x,
  world,
  width,
  height,
  pos,
  front,
  slots,
  shown,
  lit,
  focus,
  reachable,
  reduceMotion,
  onTap,
  onMark,
  onMore,
}: RowProps) {
  // Where the row stands in the world layer: it changes only as a filter closes the rows up, when
  // a row slides from its old column to its new one. The world layer does the moving.
  const place = useAnimatedStyle(() => {
    const slot = slots.value[index] ?? index;
    return {
      transform: [
        { translateX: columnBetween(slot, cols) - x },
        { translateY: world - slot * ROW - GROUND },
      ],
    };
  });
  // How strongly each layer shows: a number, so a frame that leaves it as it was sends nothing.
  const layer = useAnimatedStyle(() => {
    const slot = slots.value[index] ?? index;
    const ground = rowGround(front.value, slot, pos.value);
    return { opacity: rowStrength(ground, slot, pos.value, height) * (shown.value[index] ?? 0) };
  });
  const tonight = row.marks[0]?.brightness === 'today';
  const markLayer = useAnimatedStyle(() => {
    const slot = slots.value[index] ?? index;
    const ground = rowGround(front.value, slot, pos.value);
    return {
      opacity: markStrength(ground, slot, pos.value, height, tonight) * (shown.value[index] ?? 0),
    };
  });
  // The label stays at full strength out of focus; only the building drops to half.
  const labelLayer = useAnimatedStyle(() => {
    const slot = slots.value[index] ?? index;
    const ground = rowGround(front.value, slot, pos.value);
    return { opacity: labelStrength(ground, slot, pos.value, height) * (shown.value[index] ?? 0) };
  });
  // With no room above the label, near the top of the map, the marks slide beside it (5.3), a
  // clear gap from the label as drawn.
  const [labelSize, setLabelSize] = useState<LabelSize | null>(null);
  const beside = useMemo(
    () =>
      besideShift(
        row,
        x,
        width,
        labelSize ?? { width: labelGuess(row), height: LABEL_GUESS_HEIGHT },
      ),
    [row, x, width, labelSize],
  );
  // Away from the top the marks stay put, and the same still transform sends nothing.
  const markRow = useAnimatedStyle(() => {
    const amount = besideAmount(front.value, slots.value[index] ?? index, pos.value);
    if (amount === 0) return { transform: STILL };
    return {
      transform: [
        { translateX: besideAcross(amount) * beside.dx },
        { translateY: amount * beside.dy },
      ],
    };
  });
  const stem = useAnimatedStyle(() => ({
    opacity: 1 - besideAmount(front.value, slots.value[index] ?? index, pos.value),
  }));
  const inFocus = useAnimatedStyle(() => ({ opacity: lit.value[index] ?? 0 }));
  const outOfFocus = useAnimatedStyle(() => ({ opacity: 1 - (lit.value[index] ?? 0) }));

  // A closed café's ring is grey, like its label (8.3).
  const tone = colors[row.closed ? 'textMuted' : TONE[row.tone]];

  return (
    <>
      <Animated.View
        testID={`row-${row.id}`}
        pointerEvents="box-none"
        style={[styles.row, { width }, place, layer]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.ring,
            { left: x - RING.width / 2, top: GROUND - RING.height / 2 + 3 },
            inFocus,
          ]}
        >
          <Svg width={RING.width} height={RING.height}>
            <Ellipse
              cx={RING.width / 2}
              cy={RING.height / 2}
              rx={RING.rx}
              ry={RING.ry}
              fill="none"
              stroke={tone}
              strokeWidth={RING.stroke}
              strokeDasharray={RING.dash}
            />
          </Svg>
        </Animated.View>
        <CafeLayer
          x={x}
          look={row.look}
          tone={row.tone}
          closed={row.closed}
          rewardReady={row.rewardReady}
          additions={row.additions}
        />

        <Pressable
          testID={`hut-${row.id}`}
          accessibilityRole="button"
          accessibilityLabel={row.spoken}
          accessibilityHint={focus ? 'Shows this café' : 'Brings this café to the front'}
          accessibilityState={{ selected: focus }}
          accessible={reachable}
          importantForAccessibility={reachable ? 'yes' : 'no-hide-descendants'}
          accessibilityElementsHidden={!reachable}
          pointerEvents={reachable ? 'auto' : 'none'}
          onPress={() => onTap(index)}
          style={[
            styles.hit,
            {
              left: x - HIT.width / 2,
              top: GROUND - HIT.top,
              width: HIT.width,
              height: HIT.height,
            },
          ]}
        />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.row, { width }, place, labelLayer]}>
        <Label
          row={row}
          x={x}
          width={width}
          filled={false}
          style={outOfFocus}
          onSize={setLabelSize}
        />
        <Label row={row} x={x} width={width} filled style={inFocus} />
      </Animated.View>
      {row.marks.length > 0 ? (
        // Its own layer: tonight's marks stay bright when the café is out of focus (D67).
        <Animated.View pointerEvents="box-none" style={[styles.row, { width }, place, markLayer]}>
          <Marks
            row={row}
            x={x}
            width={width}
            rowStyle={markRow}
            stemStyle={stem}
            reachable={reachable}
            reduceMotion={reduceMotion}
            onMark={onMark}
            onMore={onMore}
          />
        </Animated.View>
      ) : null}
    </>
  );
});

/** Out of focus, a label's colour is mixed this far towards the night (4.5:1 still holds). */
export const LABEL_MIX = 0.18;

type LabelSize = { width: number; height: number };

/** A label's height before it is measured: 18px text and its padding and edge. */
const LABEL_GUESS_HEIGHT = 26;

/** A label's width before it is measured: 13px text, its padding and the diamond. */
const labelGuess = (row: MapRow) => row.label.length * 7.4 + 22 + (row.diamond ? 15 : 0);

/** Where a row's marks stand across the map, centred over the café and kept on it. */
function marksPlace(row: MapRow, x: number, width: number) {
  const count = row.marks.length + (row.more > 0 ? 1 : 0);
  const rowWidth = count * MARK + (count - 1) * MARK_GAP;
  const left = Math.min(Math.max(x - rowWidth / 2, space[2]), width - space[2] - rowWidth);
  return { left, rowWidth };
}

/** The marks are all the way across by this much of the slide: dropped less than the stem. */
const BESIDE_ACROSS_BY = 0.25;

/**
 * How far across the marks are, `amount` of the way beside the label: they clear the label's end
 * before they drop to its level, so they never cover it on the way.
 */
export function besideAcross(amount: number): number {
  'worklet';
  return Math.min(1, amount / BESIDE_ACROSS_BY);
}

/** How far the marks have slid beside the label, 0 to 1, as the row nears the top of the map. */
function besideAmount(front: number, slot: number, pos: number): number {
  'worklet';
  const top = rowGround(front, slot, pos) - MARKS_ABOVE;
  return Math.min(1, Math.max(0, (MARKS_ROOM - top) / BESIDE_OVER));
}

/** The marks' transform while they stay above the label: one object, so it is never resent. */
const STILL = [{ translateX: 0 }, { translateY: 0 }];

/** The clear gap between a label and marks beside it. */
const BESIDE_GAP = 6;

/** How far the marks move to sit beside the label: to its right, or its left if no room. */
export function besideShift(row: MapRow, x: number, width: number, label: LabelSize) {
  const { left, rowWidth } = marksPlace(row, x, width);
  const wide = label.width;
  const labelLeft = Math.min(Math.max(x - wide / 2, space[2]), width - space[2] - wide);
  const rightRoom = width - space[2] - (labelLeft + wide + BESIDE_GAP);
  const leftRoom = labelLeft - BESIDE_GAP - space[2];
  // Level with the label: its middle on the label's middle.
  const level = STEM + MARK + label.height / 2 - MARK / 2;
  if (rightRoom >= rowWidth) return { dx: labelLeft + wide + BESIDE_GAP - left, dy: level };
  if (leftRoom >= rowWidth) return { dx: labelLeft - BESIDE_GAP - rowWidth - left, dy: level };
  // No room either side (large text): just under the label, against the roomier edge.
  const to = rightRoom >= leftRoom ? width - space[2] - rowWidth : space[2];
  return { dx: to - left, dy: STEM + MARK + label.height + BESIDE_GAP };
}

/** Where a café `width` px wide stands on a ground point: its box in the row. */
function cafePlace(at: { x: number; y: number }, width: number) {
  const scale = width / ICON_VIEW.width;
  return {
    left: at.x - (ICON_VIEW.ground.x - ICON_VIEW.x) * scale,
    top: at.y - ICON_VIEW.ground.y * scale,
    width,
    height: cafeIconHeight(width),
  };
}

/**
 * The café's image, in its own memoised layer: drawn when the café's look or column
 * changes, never as the map moves or the café in focus changes. The ring in focus is the row's
 * own animated layer, so it is left out here.
 */
const CafeLayer = memo(function CafeLayer({
  x,
  look,
  tone,
  closed,
  rewardReady,
  additions,
}: {
  x: number;
  look: CafeLook;
  tone: Tone;
  closed: boolean;
  rewardReady: boolean;
  additions: readonly Addition[];
}) {
  const place = cafePlace({ x, y: GROUND }, explore.hut);
  return (
    <View
      pointerEvents="none"
      style={[
        styles.hut,
        { left: place.left, top: place.top, width: place.width, height: place.height },
      ]}
    >
      <CafeIconCanvasLoader
        look={look}
        tone={tone}
        closed={closed}
        rewardReady={rewardReady}
        additions={additions}
        width={place.width}
      />
    </View>
  );
});

/**
 * A hut's label, 6px over its roof on the night fill: outlined in the hut's colour, or filled
 * with the name only while the café is in focus; grey at a closed café (canvas map labels).
 */
const Label = memo(function Label({
  row,
  x,
  width,
  filled,
  style,
  onSize,
}: {
  row: MapRow;
  x: number;
  width: number;
  filled: boolean;
  style: ReturnType<typeof useAnimatedStyle>;
  /** Told the label's size once drawn. */
  onSize?: (size: LabelSize) => void;
}) {
  const text = filled ? row.focusLabel : row.label;
  const fill = filled && !row.closed;
  const accent: ColorToken = row.closed ? 'line' : TONE[row.tone];
  const textColour: ColorToken = fill ? 'onNeon' : row.closed ? 'textMuted' : TONE[row.tone];
  // Out of focus, the label keeps full strength with its colour mixed towards the night.
  const ink = (token: ColorToken) =>
    filled ? colors[token] : mixColor(colors[token], colors.bg, LABEL_MIX);
  const guess = text.length * 7.4 + 22 + (row.diamond ? 15 : 0);
  const [measured, setMeasured] = useState<{ text: string; width: number } | null>(null);
  const wide = measured?.text === text ? measured.width : guess;
  const left = Math.min(Math.max(x - wide / 2, space[2]), width - space[2] - wide);
  return (
    <Animated.View
      // The hut's button says all of this to a screen reader.
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      onLayout={(event) => {
        const drawn = event.nativeEvent.layout.width;
        setMeasured({ text, width: drawn });
        onSize?.({ width: drawn, height: event.nativeEvent.layout.height });
      }}
      style={[
        styles.label,
        {
          left,
          top: GROUND - LABEL_TOP,
          borderColor: ink(accent),
          backgroundColor: fill ? colors[accent] : colors.bg,
        },
        style,
      ]}
    >
      {row.diamond ? (
        <View
          style={[
            styles.diamond,
            { backgroundColor: ink('cyan') },
            fill ? styles.diamondFilled : null,
          ]}
        />
      ) : null}
      <Text
        variant="label"
        weight={fill ? 'semibold' : 'regular'}
        color={textColour}
        style={filled ? undefined : { color: ink(textColour) }}
        maxFontSizeMultiplier={explore.maxLabelScale}
        numberOfLines={1}
      >
        {text}
      </Text>
    </Animated.View>
  );
});

/** Community marks on a 12px white stem over the host café: two at most, then a +N square. */
const Marks = memo(function Marks({
  row,
  x,
  width,
  rowStyle,
  stemStyle,
  reachable,
  reduceMotion,
  onMark,
  onMore,
}: {
  row: MapRow;
  x: number;
  width: number;
  /** Slides the marks beside the label near the top of the map. */
  rowStyle: ReturnType<typeof useAnimatedStyle>;
  /** Fades the stem as they do. */
  stemStyle: ReturnType<typeof useAnimatedStyle>;
  reachable: boolean;
  reduceMotion: boolean;
  onMark: (eventId: string) => void;
  onMore: (cafeId: string) => void;
}) {
  const { left } = marksPlace(row, x, width);
  const top = GROUND - MARKS_ABOVE;
  const dimStem = row.marks[0]?.brightness === 'thisWeek';
  const hidden = !reachable;
  return (
    <>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, stemStyle]}>
        <View
          style={[
            styles.stem,
            { left: x - 1, top: GROUND - LABEL_TOP - STEM, opacity: dimStem ? 0.5 : 1 },
          ]}
        />
      </Animated.View>
      <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, rowStyle]}>
        {row.marks.map((mark, k) => (
          <Rise key={mark.eventId} order={k} reduceMotion={reduceMotion}>
            <Pressable
              testID={`mark-${mark.eventId}`}
              accessibilityRole="button"
              accessibilityLabel={mark.spoken}
              accessible={!hidden}
              accessibilityElementsHidden={hidden}
              importantForAccessibility={hidden ? 'no-hide-descendants' : 'yes'}
              pointerEvents={hidden ? 'none' : 'auto'}
              hitSlop={(48 - MARK) / 2}
              onPress={() => onMark(mark.eventId)}
              style={[styles.mark, { left: left + k * (MARK + MARK_GAP), top }]}
            >
              <CommunityMark
                id={mark.communityId}
                name={mark.name}
                size="map"
                event={mark.brightness}
              />
            </Pressable>
          </Rise>
        ))}
        {row.more > 0 ? (
          <Rise order={row.marks.length} reduceMotion={reduceMotion}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${row.more} more ${row.more === 1 ? 'event' : 'events'}`}
              accessible={!hidden}
              accessibilityElementsHidden={hidden}
              importantForAccessibility={hidden ? 'no-hide-descendants' : 'yes'}
              pointerEvents={hidden ? 'none' : 'auto'}
              hitSlop={(48 - MARK) / 2}
              onPress={() => onMore(row.id)}
              style={[styles.more, { left: left + row.marks.length * (MARK + MARK_GAP), top }]}
            >
              <Text variant="label" weight="semibold" tabular maxFontSizeMultiplier={1}>
                {`+${row.more}`}
              </Text>
            </Pressable>
          </Rise>
        ) : null}
      </Animated.View>
    </>
  );
});

/** Community marks rise 8px on their stems and fade in, 80 ms apart; at once with less motion. */
function Rise({
  order,
  reduceMotion,
  children,
}: {
  order: number;
  reduceMotion: boolean;
  children: React.ReactNode;
}) {
  const shown = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (reduceMotion) return;
    shown.set(timeTo(1, duration.standard, easing.out, order * duration.stagger));
  }, [reduceMotion, order, shown]);
  const style = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: (1 - shown.value) * moments.markRise }],
  }));
  return (
    <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, style]}>
      {children}
    </Animated.View>
  );
}

/** "Swipe down for cafés further away", at the top of the map, after swiping the wrong way. */
function Hint({ reduceMotion }: { reduceMotion: boolean }) {
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(reduceMotion ? fadeTo(1) : timeTo(1, duration.standard, easing.out));
  }, [reduceMotion, shown]);
  const style = useAnimatedStyle(() => ({ opacity: shown.value }));
  return (
    <Animated.View
      testID="map-hint"
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[styles.hint, style]}
    >
      <Icon icon={ArrowDown} size="detail" />
      <Text variant="small" maxFontSizeMultiplier={explore.maxLabelScale}>
        Swipe down for cafés further away
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  map: {
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
  world: {
    position: 'absolute',
    left: 0,
  },
  row: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: BOX_HEIGHT,
  },
  ring: {
    position: 'absolute',
    width: RING.width,
    height: RING.height,
  },
  hut: {
    position: 'absolute',
  },
  hit: {
    position: 'absolute',
    borderRadius: radii.button,
  },
  label: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space[1],
    paddingHorizontal: 10,
    borderWidth: borderWidth.hairline,
    borderRadius: radii.chip,
  },
  diamond: {
    width: 7,
    height: 7,
    marginRight: space[2],
    backgroundColor: colors.cyan,
    transform: [{ rotate: '45deg' }],
  },
  diamondFilled: {
    borderWidth: borderWidth.hairline,
    borderColor: colors.onNeon,
  },
  stem: {
    position: 'absolute',
    width: 2,
    height: STEM,
    backgroundColor: colors.text,
  },
  mark: {
    position: 'absolute',
    width: MARK,
    height: MARK,
  },
  more: {
    position: 'absolute',
    width: MARK,
    height: MARK,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.chip,
    backgroundColor: colors.bg,
  },
  hint: {
    position: 'absolute',
    top: space[3],
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.button,
    backgroundColor: colors.surfaceInner,
  },
  unseen: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 1,
    height: 1,
    opacity: 0,
  },
});
