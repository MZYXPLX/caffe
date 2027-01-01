// The Explore map that scrolls up (D57, boards 5.1 to 5.17): one fixed isometric view, one café per
// row, the nearest at the front. A swipe down moves up the map exactly one café, on the same spring
// as a tap on a café further away; the ends stretch. Everything moves from shared values on the UI
// thread, and is never redrawn while the map moves (canvas Motion, "Limits for mid-range phones").
//
// Four rules keep it in step on a phone. All the rows stand in one world layer, and only that
// layer moves with the map, in the same frame as the streets and from the same value: a row's own
// layers change only as it fades or as a filter closes the rows up, so a frame of movement is one
// change, not three for every café. Nothing renders in React while the map moves: the screen hears
// of the café in focus once the map is at rest, since a render mid-move holds up the layers.
// The pan's config is made once: Gesture Handler sends a new config to the phone and rebuilds its
// UI-thread handler whenever the object changes. And the rows are memoised, with each café an
// image drawn once and kept (map/CafeIconCanvas), so a focus change redraws no café.
//
// A city has a thousand cafés and more. The map knows them all by their place in the order, which is
// one number for the café in focus, and holds a row, its words and its picture only for the cafés
// around the front. Nothing per frame, per swipe or per row grows with how many there are.
import { TRIAL } from '../../lib/trial';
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
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSpring,
  type DerivedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Ellipse, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import type { DoorPeople } from '../../lib/beingHere';
import { comes, mix } from '../../lib/cafeSurface/move';
import { BUBBLE, bubblePlace, type Span } from '../../lib/map/bubbles';
import type { Tone } from '../../lib/map/cafes';
import {
  asideAmount,
  asideShift,
  keptInside,
  nameLeft,
  besideButtons,
  CAFE_HALF,
  BUTTONS_TALL,
  BUTTONS_WIDE,
  clearOfBanner,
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
  LABEL_TOP,
  MARK,
  MARKS_ABOVE,
  marksAt,
  marksFit,
  MARKS_ROOM_SHORT,
  markStrength,
  namedAmount,
  passesButtons,
  STEM,
  stretchFrom,
  swipeTo,
} from '../../lib/map/scroll';
import { easing, fadeTo, springConfig, timeTo } from '../../lib/motion';
import { borderWidth, colors, explore, mixColor, radii, space, type ColorToken } from '../../theme';
import { cafeSurface, duration, moments } from '../../theme/motion';
import { ROOMY_HEIGHT } from '../counter/PinnedActions';
import { CommunityMark, Icon, Text } from '../ui';
import {
  cafeIconHeight,
  ICON_VIEW,
  rewardSparkleShape,
  type Addition,
  type CafeLook,
} from '../../lib/cafeIcon';
import { bubbleCount, Bubbles } from './Bubbles';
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

/** A café of the map, in the order of the map, front first. */
export type MapPlace = {
  id: string;
  /** A filter keeps it on the map. */
  shown: boolean;
};

/** What one café's row says and draws. */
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
  /** Friends who are there, and the person themselves (5.16). Said with the café. */
  people?: DoorPeople | null;
};

export type ScrollMapHandle = {
  /** Brings the café at this place in the shown order to the front. */
  goTo: (place: number) => void;
  /** The next café (1) or the previous one (-1), said aloud: a screen reader's way up the map. */
  step: (by: 1 | -1) => void;
};

/** The café's sheet and full page over the map: where the map stands under them, and its way there. */
export type MapSurface = {
  /** 0 with the box over the map, 1 with the sheet, 2 with the full page. */
  map: DerivedValue<number>;
  /** The surface's own place: while it moves the map takes no touch. */
  place: DerivedValue<number>;
  /** Where the front row's ground stands with the sheet up, from the top the map then has. */
  front: number;
  /** Where it stood as the sheet came up: the marks keep their side of the names as it gets taller (8.16). */
  marksFront: number;
  /** How far over its own top the map then reaches: a short phone gives it the header's room. */
  roof: number;
  /** The most that can be: what is drawn for it never changes, as streets drawn anew leave a gap for a moment. */
  over: number;
  /** Told where the bubbles at the café in front begin: across the map, and down from where it stands. */
  bubble: SharedValue<{ x: number; y: number } | null>;
};

export type ScrollMapProps = {
  /** Every café, those a filter leaves out too. */
  cafes: readonly MapPlace[];
  /** One café's row. Asked only for the cafés around the front; the same object until it changes. */
  rowOf: (id: string) => MapRow;
  width: number;
  height: number;
  /** Where the front row's ground stands, from the top of the map. */
  front: number;
  /** Left out where no sheet can come over it. */
  surface?: MapSurface;
  /** The café in front to begin with. */
  startId: string | null;
  reduceMotion: boolean;
  /** People were waiting for these cafés: they light up from the front to the back (18.8). */
  arriving?: boolean;
  /** How far down the map "Location is off" reaches: names under it do not show (5.9). 0: no banner. */
  banner?: number;
  /** The top of the two buttons on the map, whose names slide clear of them. -1: no buttons. */
  buttons?: number;
  /** Whether a swipe the wrong way says which way to go: not while something stands over the map. */
  hints?: boolean;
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
/** Between two marks. */
const MARK_GAP = 4;
/** Names and marks keep this far from the map's edges (5.1). */
const EDGE = space[4];
/** The tap area on a hut: never under 48, here 104 by 128 (map guide, "Huts"). */
const HIT = { width: 104, height: 128, top: 100 };
/** The dashed ring under the café in focus, from the hut's own drawing (Hut board). */
const RING = { width: 94, height: 46, rx: 45.4, ry: 21.4, dash: '3.4 3.4', stroke: 1.4 };
/**
 * On a phone the streets move in a world layer of their own by the same transform as the cafés'
 * (see StreetBands). On the web each canvas is a WebGL context and a browser keeps 16, so the
 * streets stay one canvas, moved inside it; the web draws it in the same frame as the cafés.
 */
const STREETS_IN_WORLD = Platform.OS !== 'web';

/** Rows a screen reader can reach above the front one: what is on screen. */
const ROWS_IN_VIEW = 6;

/**
 * A phone shows six or seven cafés. Sixty of them made the map three times as slow to open, so a long
 * map holds only the ones around the front. Moving a café costs nearly nothing and bringing one in
 * does, so they change in steps of this many places, once the map is at rest and far off the screen;
 * and a map of up to WHOLE cafés is all there from the start.
 */
const STEP = 4;
const WHOLE = 16;
/** This near its place, in rows, a café counts as at the front. */
const THERE = 0.02;
/**
 * A move further than this goes straight to near where it ends, and arrives from LAND cafés away: on
 * the way to the 500th there is nothing to see, and every café and street would have to be drawn.
 */
const FAR = 2 * STEP;
const LAND = 3;

/** What is on the map: the cafés, and the places it can move over while it holds them. */
type Around = { ids: readonly string[]; from: number; to: number };

/** The cafés around a step: enough for the map to move a step back, and two on. */
function around(line: readonly string[], step: number, height: number): Around {
  const count = line.length;
  const from = count <= WHOLE ? -1 : (step - 1) * STEP - 1;
  const to = count <= WHOLE ? count : (step + 2) * STEP;
  return { ids: line.slice(Math.max(0, from), to + Math.ceil(height / ROW) + 1), from, to };
}

const placesOf = (line: readonly string[]) => new Map(line.map((id, place) => [id, place]));

/** The cafés on the map in order, the one in focus, and what is drawn around it. */
type Standing = {
  cafes: readonly MapPlace[];
  /** The ones a filter keeps, front first. */
  line: readonly string[];
  places: ReadonlyMap<string, number>;
  focus: string | null;
  /** Which cafés are held: the step the front stands at. */
  step: number;
  /** Goes up each time the line changes, so late news of the old one is let go. */
  version: number;
  /** The café in focus stands so far from where it stood that the cafés change without closing up. */
  cut: boolean;
  /** What stood here before a filter or a long move, until the cafés have closed up. */
  before: Around | null;
  /** A long move to make once its end is drawn; `n` tells one from the next. */
  jump: { to: number; n: number } | null;
};

/** Whether the cafés are the same ones in the same order, whatever a filter keeps of them. */
const sameOrder = (a: readonly MapPlace[], b: readonly MapPlace[]) =>
  a === b || (a.length === b.length && a.every(({ id }, k) => id === b[k]!.id));

/**
 * The café in focus once the line has changed: the same one while it stays, or else the one that closes
 * up into its place (the last, if the map is now shorter). When it is the cafés that changed and not the
 * filter (the person walked, or the saved copy gave way to the fresh answer), a person at the front stays
 * at the front, at whichever café is now the nearest.
 */
function focusAfter(
  before: Standing,
  line: readonly string[],
  places: ReadonlyMap<string, number>,
  sameCafes: boolean,
): string | null {
  const was = before.focus === null ? 0 : (before.places.get(before.focus) ?? 0);
  if (was === 0 && !sameCafes) return line[0] ?? null;
  if (before.focus !== null && places.has(before.focus)) return before.focus;
  return line[Math.min(was, line.length - 1)] ?? null;
}

/** The street bands to draw for some stretches of the map, each band once. */
function spansOf(spans: [near: number, far: number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [near, far] of spans.sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last && near <= last[1] + 1) last[1] = Math.max(last[1], far);
    else out.push([near, far]);
  }
  return out;
}

/** No place, "still moving", and "nothing said yet": never the place of a café. */
const NONE = -1;
const MOVING = -2;
const UNTOLD = -3;
/** Where a row stands that a filter has left out: never in focus. */
const LEFT_OUT = -9;

/** After this the map has opened, and the streets outside the screen are drawn too. */
const OPENED = 1000;

/** Longer than a filter's change takes: the fade, and the camera spring to its end. */
const CLOSED_UP = 1500;

const TONE: Record<Tone, ColorToken> = { pink: 'pink', cyan: 'cyan', white: 'white' };

/** Memoised: the screen around it re-renders as the card changes; the map need not. */
export const ScrollMap = memo(
  forwardRef<ScrollMapHandle, ScrollMapProps>(function ScrollMap(
    {
      cafes,
      rowOf,
      width,
      height,
      front,
      surface,
      startId,
      reduceMotion,
      arriving = false,
      banner = 0,
      buttons = NONE,
      hints = true,
      onFocus,
      onOpen,
      onMark,
      onMore,
    },
    ref,
  ) {
    const cols = useMemo(() => columns(width), [width]);
    const line = useMemo(() => cafes.filter((cafe) => cafe.shown).map(({ id }) => id), [cafes]);
    const known = useMemo(() => new Set(cafes.map(({ id }) => id)), [cafes]);

    const [standing, setStanding] = useState<Standing>(() => {
      const places = placesOf(line);
      // The café asked for, or the first one a filter keeps: the first of all may be left out.
      const start = (startId !== null && places.get(startId)) || 0;
      return {
        cafes,
        line,
        places,
        focus: line[start] ?? null,
        step: Math.floor(start / STEP),
        version: 0,
        cut: false,
        before: null,
        jump: null,
      };
    });
    // A filter changes the café in focus in the same render as the cafés, so there is never a
    // moment with none. The map says where it came to rest once it gets there.
    let now = standing;
    if (now.line !== line) {
      if (now.line.length === line.length && now.line.every((id, k) => id === line[k])) {
        now = { ...now, cafes, line };
      } else {
        const places = placesOf(line);
        const focus = focusAfter(now, line, places, sameOrder(now.cafes, cafes));
        const place = focus === null ? 0 : places.get(focus)!;
        now = {
          cafes,
          line,
          places,
          focus,
          step: Math.floor(place / STEP),
          version: now.version + 1,
          cut: Math.abs(place - ((now.focus && now.places.get(now.focus)) || 0)) > FAR,
          before: around(now.line, now.step, height),
          jump: null,
        };
      }
      setStanding(now);
    }
    const { places, focus, step, version, cut, before, jump } = now;
    const focusPlace = focus === null ? NONE : places.get(focus)!;
    const startPlace = Math.max(0, focusPlace);

    const pos = useSharedValue(startPlace);
    // Under the box, or a list, the front row stands here; under the sheet there; and between them by the
    // surface's way. Its place is counted from the top of what shows of the map, which goes up by the roof.
    const alone = useSharedValue(0);
    const mapAt: DerivedValue<number> = surface?.map ?? alone;
    const placeAt: DerivedValue<number> = surface?.place ?? alone;
    const {
      front: sheetFront,
      marksFront,
      roof,
      over,
    } = surface ?? { front, marksFront: front, roof: 0, over: 0 };
    const boxFrontAt = useSharedValue(front);
    const sheetFrontAt = useSharedValue(sheetFront);
    const sheetMarksAt = useSharedValue(marksFront);
    const roofTo = useSharedValue(roof);
    const frontAt = useDerivedValue(() =>
      mix(boxFrontAt.value, sheetFrontAt.value, Math.min(1, mapAt.value)),
    );
    const marksFrontAt = useDerivedValue(() =>
      mix(boxFrontAt.value, sheetMarksAt.value, Math.min(1, mapAt.value)),
    );
    const roofAt = useDerivedValue(() => roofTo.value * Math.min(1, mapAt.value));
    const groundAt = useDerivedValue(() => frontAt.value - roofAt.value);
    const bannerAt = useDerivedValue(() => banner * (1 - Math.min(1, mapAt.value)));
    // On the way to the full page the names leave early.
    const named = useDerivedValue(() => 1 - comes(mapAt.value - 1, cafeSurface.toPage.namesOut));
    // On a short phone a mark touches the name of its own café: right on it, or right beside it where the
    // front row stands too high for that.
    const short = useWindowDimensions().height < ROOMY_HEIGHT;
    const beside = short && !marksFit(front, banner) ? 1 : 0;
    const besideUp = short && !marksFit(marksFront, 0) ? 1 : 0;
    const boxBesideAt = useSharedValue<number>(beside);
    const sheetBesideAt = useSharedValue<number>(besideUp);
    const besideAt = useDerivedValue(() =>
      mix(boxBesideAt.value, sheetBesideAt.value, Math.min(1, mapAt.value)),
    );
    const last = useSharedValue(line.length - 1);
    const target = useSharedValue(startPlace);
    /** The rows are closing up after a filter: the café in focus is known, whatever passes the front. */
    const closing = useSharedValue(false);
    // A swipe's mode: 0 not yet moved the map, 1 moved it one café, 2 stretching past an end.
    // `began` is where the finger came down, and `lead` how far it had gone when it became a swipe: the phone
    // counts from there, and the 12 points of a swipe count from the touch.
    const drag = useSharedValue({ start: 0, from: 0, mode: 0, down: false, began: 0, lead: 0 });
    const hintOn = useSharedValue(0);
    const reduced = useSharedValue(reduceMotion);
    const [hint, setHint] = useState(false);

    // The latest props and focus, so the callbacks handed to the rows never change.
    const latest = useRef({ now, rowOf, height, reduceMotion, onOpen, onMark, onMore });
    useEffect(() => {
      latest.current = { now, rowOf, height, reduceMotion, onOpen, onMark, onMore };
    });

    useEffect(() => {
      reduced.set(reduceMotion);
    }, [reduceMotion, reduced]);

    // A box, a list or a sheet that gets taller or shorter where it rests moves the front row, on the camera
    // spring. The way from the box to the sheet is the surface's.
    useEffect(() => {
      const to = (value: number) =>
        reduceMotion ? value : withSpring(value, springConfig('camera'));
      boxFrontAt.set(to(front));
      boxBesideAt.set(to(beside));
    }, [front, beside, reduceMotion, boxFrontAt, boxBesideAt]);
    useEffect(() => {
      const to = (value: number) =>
        reduceMotion || mapAt.value < 1 ? value : withSpring(value, springConfig('camera'));
      sheetFrontAt.set(to(sheetFront));
      sheetMarksAt.set(to(marksFront));
      sheetBesideAt.set(to(besideUp));
      roofTo.set(to(roof));
    }, [
      sheetFront,
      marksFront,
      besideUp,
      roof,
      reduceMotion,
      mapAt,
      sheetFrontAt,
      sheetMarksAt,
      sheetBesideAt,
      roofTo,
    ]);

    // The place in focus is the one nearest the front row. A row lights up when it stands there.
    const focusAt = useDerivedValue(() => {
      if (last.value < 0) return NONE;
      const at = closing.value ? target.value : Math.round(pos.value);
      return Math.min(last.value, Math.max(0, at));
    });

    // The screen hears of it once the map is there: no finger down, and less than a point or two to go.
    // The last of those takes the spring a quarter of a second more, with the card on the wrong café.
    const told = useSharedValue(focusPlace);
    const lineAt = useSharedValue(version);
    const arrived = useCallback((place: number, of: number) => {
      setStanding((s) => {
        const id = s.line[place] ?? null;
        return s.version !== of || s.focus === id ? s : { ...s, focus: id };
      });
    }, []);
    useAnimatedReaction(
      () => {
        if (drag.value.down || Math.abs(pos.value - target.value) > THERE) return MOVING;
        return last.value < 0 ? NONE : target.value;
      },
      (place) => {
        if (place === MOVING) return;
        closing.set(false);
        if (place === told.value) return;
        told.set(place);
        scheduleOnRN(arrived, place, lineAt.value);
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
      if (reported.current === focus) return;
      reported.current = focus;
      onFocus(focus);
    }, [focus, onFocus]);

    // A run of quick swipes that nears the end of what is there says so while it moves; else the
    // step is told once the map is at rest, like the café in focus.
    const stepAt = useSharedValue(step);
    const stepped = useCallback((to: number, of: number) => {
      setStanding((s) => (s.version !== of || s.step === to ? s : { ...s, step: to }));
    }, []);
    useAnimatedReaction(
      () => {
        const to = Math.floor(target.value / STEP);
        const moving = drag.value.down || Math.abs(pos.value - target.value) > 0.001;
        return moving && Math.abs(to - stepAt.value) < 2 ? stepAt.value : to;
      },
      (to) => {
        if (to === stepAt.value) return;
        stepAt.set(to);
        scheduleOnRN(stepped, to, lineAt.value);
      },
    );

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

    // A filter: cafés it leaves out fade, then the rest close up in the same order. The rows move
    // themselves; here the map goes to where the café in focus comes to stand.
    const lineDone = useRef(version);
    useEffect(() => {
      if (lineDone.current === version) return;
      lineDone.current = version;
      const to = startPlace;
      const by = Math.abs(to - pos.value);
      lineAt.set(version);
      last.set(line.length - 1);
      stepAt.set(step);
      target.set(to);
      cancelAnimation(pos);
      closing.set(by > 0.001);
      if (reduceMotion || cut) pos.set(to);
      else pos.set(withDelay(duration.fast, withSpring(to, springConfig('camera'))));
      // The café in focus was chosen here, not by the map, so the map says where it comes to
      // rest whatever it said before.
      told.set(UNTOLD);
    }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

    // A long move, once the cafés at its end are drawn: it arrives from a few cafés away.
    const jumpDone = useRef(0);
    useLayoutEffect(() => {
      if (!jump || jumpDone.current === jump.n) return;
      jumpDone.current = jump.n;
      const from = Math.sign(pos.value - jump.to) * LAND;
      stepAt.set(step);
      target.set(jump.to);
      cancelAnimation(pos);
      pos.set(jump.to + from);
      moveTo(jump.to);
    }, [jump, step, pos, stepAt, target, moveTo]);

    // While a filter closes the cafés up, what stood on the map stays with what comes.
    useEffect(() => {
      if (!before) return;
      const done = setTimeout(
        () => setStanding((s) => (s.before === before ? { ...s, before: null } : s)),
        CLOSED_UP,
      );
      return () => clearTimeout(done);
    }, [before]);

    // The map opens with the streets on screen and as far as one café's move goes, wherever the card
    // or the sheet puts the front row. The next ones come after that, or at once with a touch.
    const [opened, setOpened] = useState(false);
    useEffect(() => {
      if (opened) return;
      const done = setTimeout(() => setOpened(true), OPENED);
      return () => clearTimeout(done);
    }, [opened]);

    const goTo = useCallback(
      (place: number) => {
        setOpened(true);
        const { now: at, height: tall, reduceMotion: cut } = latest.current;
        if (at.line.length === 0) return;
        const to = Math.min(Math.max(0, place), at.line.length - 1);
        if (Math.abs(to - pos.value) <= FAR) {
          moveTo(to);
          return;
        }
        setStanding((s) => ({
          ...s,
          step: Math.floor(to / STEP),
          before: cut ? null : around(s.line, s.step, tall),
          jump: { to, n: (s.jump?.n ?? jumpDone.current) + 1 },
        }));
      },
      [moveTo, pos],
    );
    const goBy = useCallback(
      (by: 1 | -1) => {
        const { now: at, rowOf: row } = latest.current;
        // From where the map is heading: two quick steps are two cafés.
        const id = at.line[Math.min(Math.max(0, target.value + by), at.line.length - 1)];
        if (id === undefined) return;
        goTo(at.places.get(id)!);
        AccessibilityInfo.announceForAccessibility(row(id).spoken);
      },
      [goTo, target],
    );
    useImperativeHandle(ref, () => ({ goTo, step: goBy }), [goTo, goBy]);

    // Made once (see the top of this file). Its callbacks run on the UI thread.
    const panConfig = useMemo(
      () => ({
        testID: 'scroll-map-pan',
        activeOffsetY: [-8, 8] as [number, number],
        onBegin: (event: { absoluteY: number }) => {
          'worklet';
          // A swipe while the map still moves goes one café on from where it is heading.
          const began = event.absoluteY;
          // Under a sheet, or on its way there, the map stays.
          const mode = placeAt.value > 0 ? 1 : 0;
          drag.set({ start: 0, from: target.value, mode, down: mode === 0, began, lead: 0 });
          scheduleOnRN(setOpened, true);
        },
        onActivate: (event: { absoluteY: number; translationY: number }) => {
          'worklet';
          const d = drag.value;
          drag.set({ ...d, lead: event.absoluteY - d.began - event.translationY });
        },
        onUpdate: (event: { translationY: number }) => {
          'worklet';
          const d = drag.value;
          // One café per swipe, however long or fast: the rest of the swipe is ignored.
          if (d.mode === 1) return;
          const dy = event.translationY + d.lead;
          const end = Math.max(0, last.value);
          const to = swipeTo(d.from, dy, end);
          if (to !== d.from) {
            drag.set({ ...d, mode: 1 });
            moveTo(to);
            return;
          }
          // The wrong way at an end, the map stretches with the finger to show the list ends.
          if (d.mode === 2 || pastEnd(d.from, dy, end)) {
            const push = end === 0 ? dy : d.from <= 0 ? Math.min(0, dy) : Math.max(0, dy);
            let { start } = d;
            if (d.mode !== 2) {
              cancelAnimation(pos);
              // At rest at its end it stretches from there; still on its way, from where it is.
              const rests = Math.abs(pos.value - d.from) < 0.001;
              start = rests ? d.from : stretchFrom(pos.value, push, end);
              drag.set({ ...d, start, mode: 2 });
            }
            pos.set(dragTo(start, push, end, reduced.value));
            // Swiping up at the nearest café: the map also says which way to go, if there is
            // a café that way.
            if (hintOn.value === 0 && end > 0 && isWrongWay(start, dy)) {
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
      [pos, target, drag, last, reduced, hintOn, moveTo, placeAt],
    );
    const pan = usePanGesture(panConfig);

    // The first cafés after a wait light up one after the other; the ones a swipe brings do not.
    const [lighting, setLighting] = useState(arriving && !reduceMotion);
    useEffect(() => {
      if (!lighting) return;
      const done = setTimeout(() => setLighting(false), CLOSED_UP);
      return () => clearTimeout(done);
    }, [lighting]);

    const near = around(line, step, height);
    const stretches = before ? [near, before] : [near];
    const isOpening = !opened && version === 0;
    const spans = spansOf(
      (isOpening ? [{ from: startPlace - 1, to: startPlace + 1 }] : stretches).map(({ from, to }) =>
        // Under the sheet the map reaches further up, and the picture of the page further still.
        streetWindow(
          from,
          to + (surface ? 1 + Math.ceil(over / ROW) : 0),
          Math.min(front, height * 0.4) - over,
          height,
          line.length,
        ),
      ),
    );
    // Furthest first, so a nearer café stands in front. One a filter has just left out fades under all.
    const drawn = [...new Set(stretches.flatMap(({ ids }) => ids))]
      .filter((id) => known.has(id))
      .map((id) => ({ id, place: places.get(id) ?? null }))
      .sort((a, b) => (b.place ?? Infinity) - (a.place ?? Infinity));
    // The world layer reaches above the map's top by every row and a screen, so each row stands
    // inside it (a touch outside its parent's box never reaches a button on Android).
    const world = (cafes.length + 2) * ROW + height + BOX_HEIGHT + 2 * BAND;
    const worldMoves = useAnimatedStyle(() => ({
      transform: [{ translateY: groundAt.value + pos.value * ROW }],
    }));

    // Stable for every row: a tap on the café in focus opens it, on another brings it forward.
    const tap = useCallback(
      (id: string) => {
        // It is on its way somewhere: a tap does nothing.
        if (placeAt.value % 1 !== 0) return;
        const { now: at, onOpen: open } = latest.current;
        const place = at.places.get(id);
        if (id === at.focus) open(id);
        else if (place !== undefined) goTo(place);
      },
      [goTo, placeAt],
    );
    const bubble = surface?.bubble;
    const bubbles = useCallback((at: { x: number; y: number } | null) => bubble?.set(at), [bubble]);
    const mark = useCallback((eventId: string) => latest.current.onMark(eventId), []);
    const more = useCallback((cafeId: string) => latest.current.onMore(cafeId), []);

    return (
      <View testID="map" style={[styles.map, surface ? styles.open : null, { width, height }]}>
        <GestureDetector gesture={pan}>
          <View style={StyleSheet.absoluteFill}>
            <MapStreets
              width={width}
              height={height}
              cafes={line.length}
              pos={pos}
              front={groundAt}
              roof={roofAt}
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
                  cafes={line.length}
                  world={world}
                  spans={spans}
                />
              </Animated.View>
            ) : null}
            <Animated.View
              testID="map-world"
              pointerEvents="box-none"
              style={[styles.world, { top: -world, width, height: world + height }, worldMoves]}
            >
              {drawn.map(({ id, place }) => (
                <Row
                  key={id}
                  row={rowOf(id)}
                  // Whose name stands in front of its bubbles.
                  inFront={
                    place !== null && place > 0 && rowOf(id).people ? rowOf(line[place - 1]!) : null
                  }
                  place={place}
                  cols={cols}
                  width={width}
                  height={height}
                  banner={bannerAt}
                  buttons={buttons}
                  pos={pos}
                  front={frontAt}
                  marksFront={marksFrontAt}
                  marksBeside={besideAt}
                  short={short}
                  named={named}
                  map={mapAt}
                  onBubbles={bubbles}
                  focusAt={focusAt}
                  focus={id === focus}
                  reachable={
                    place !== null &&
                    focusPlace >= 0 &&
                    place >= focusPlace &&
                    place <= focusPlace + ROWS_IN_VIEW
                  }
                  cut={cut}
                  entering={lighting ? 'inTurn' : before && !jump ? 'together' : null}
                  reduceMotion={reduceMotion}
                  onTap={tap}
                  onStep={goBy}
                  onMark={mark}
                  onMore={more}
                />
              ))}
            </Animated.View>
          </View>
        </GestureDetector>

        {hint && hints ? <Hint reduceMotion={reduceMotion} under={buttons} width={width} /> : null}

        {line.length > 1 ? (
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
  /** The café before it, for one with bubbles. */
  inFront: MapRow | null;
  /** Its place in the order; null once a filter has left it out, and it fades where it stood. */
  place: number | null;
  cols: number[];
  width: number;
  height: number;
  banner: DerivedValue<number>;
  buttons: number;
  pos: SharedValue<number>;
  front: DerivedValue<number>;
  marksFront: DerivedValue<number>;
  /** 1 while the marks of the front row stand beside its name, on a short phone. */
  marksBeside: DerivedValue<number>;
  /** How much of the names shows: they leave on the way to a café's full page. */
  named: DerivedValue<number>;
  /** The map's place under the café's surface. */
  map: DerivedValue<number>;
  /** Told where its bubbles begin while it is in focus. */
  onBubbles: (at: { x: number; y: number } | null) => void;
  /** A short phone: the marks touch the name. */
  short: boolean;
  /** The place in focus. */
  focusAt: SharedValue<number>;
  focus: boolean;
  reachable: boolean;
  /** It goes to a new place at once. */
  cut: boolean;
  /** How it comes onto the map: from the front to the back, with the others a filter brings, or at once. */
  entering: 'inTurn' | 'together' | null;
  reduceMotion: boolean;
  onTap: (id: string) => void;
  onStep: (by: 1 | -1) => void;
  onMark: (eventId: string) => void;
  /** Called with the café's id. */
  onMore: (cafeId: string) => void;
};

const STEP_ACTIONS = [
  { name: 'activate' },
  { name: 'next', label: 'Next café' },
  { name: 'previous', label: 'Previous café' },
];

/** A row re-renders only when its own café, place, focus or reach changes. */
const Row = memo(function Row({
  row,
  inFront,
  place,
  cols,
  width,
  height,
  banner,
  buttons,
  pos,
  front,
  marksFront,
  marksBeside,
  short,
  named,
  map,
  onBubbles,
  focusAt,
  focus,
  reachable,
  cut,
  entering,
  reduceMotion,
  onTap,
  onStep,
  onMark,
  onMore,
}: RowProps) {
  // One a filter leaves out keeps its last place.
  const [stood, setStood] = useState(place ?? 0);
  if (place !== null && place !== stood) setStood(place);
  const at = place ?? stood;
  const shown = place !== null;
  const x = columnAt(at, cols);

  // Each row moves and fades by itself: a filter on a thousand cafés moves the ones on the map.
  const slot = useSharedValue(at);
  const home = useSharedValue(shown ? at : LEFT_OUT);
  const here = useSharedValue(entering && !reduceMotion ? 0 : shown ? 1 : 0);
  const lit = useSharedValue(focus ? 1 : 0);
  const [enters] = useState(entering);
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) {
      home.set(shown ? at : LEFT_OUT);
      slot.set(
        reduceMotion || cut ? at : withDelay(duration.fast, withSpring(at, springConfig('camera'))),
      );
    }
    // Only where it stands moves it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, shown]);
  useEffect(() => {
    const to = shown ? 1 : 0;
    if (first.current && !enters) return;
    if (reduceMotion) here.set(first.current ? to : fadeTo(to));
    else if (first.current && enters === 'inTurn') {
      const turn = Math.min(ROWS_IN_VIEW, Math.max(0, at)) * duration.stagger;
      here.set(timeTo(to, duration.standard, easing.out, turn));
    } else here.set(timeTo(to, duration.fast, easing.in));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);
  useEffect(() => {
    first.current = false;
  }, []);
  useAnimatedReaction(
    () => focusAt.value === home.value,
    (now, before) => {
      if (now === before) return;
      const to = now ? 1 : 0;
      lit.set(before === null || reduceMotion ? to : timeTo(to, duration.fast, easing.out));
    },
    [reduceMotion],
  );

  // Where the row stands in the world layer, from its foot, which does not move as more cafés come:
  // it changes only as a filter closes the rows up, when a row slides from its old column to its new
  // one. The world layer does the moving.
  // What is in the row stands by its new column at once. `left` takes that back in the same drawing, and the
  // style counts from the column it had first: with the new one in the style, which can be there some frames
  // before the new drawing is, the café jumped aside as a filter went on.
  const [anchor] = useState(x);
  const stands = { width, left: anchor - x, bottom: height + GROUND - BOX_HEIGHT };
  const placed = useAnimatedStyle(() => ({
    transform: [
      { translateX: columnBetween(slot.value, cols) - anchor },
      { translateY: -slot.value * ROW },
    ],
  }));
  // A café that passes behind the two buttons is not drawn there while its name is off the map: it comes
  // in with its name (5.1). With reduced motion the map cuts, so it fades in where it lands.
  const passes = buttons >= 0 && passesButtons(x, width);
  const landed = useSharedValue(1);
  useAnimatedReaction(
    () =>
      !passes ||
      !reduceMotion ||
      namedAmount(rowGround(front.value, slot.value, pos.value), banner.value) > 0.5,
    (now, before) => {
      if (now === before) return;
      const to = now ? 1 : 0;
      landed.set(before === null ? to : fadeTo(to));
    },
    [passes, reduceMotion],
  );
  // How strongly each layer shows: a number, so a frame that leaves it as it was sends nothing.
  const layer = useAnimatedStyle(() => {
    const ground = rowGround(front.value, slot.value, pos.value);
    return {
      opacity:
        rowStrength(ground, slot.value, pos.value, height) *
        (!passes ? 1 : reduceMotion ? landed.value : namedAmount(ground, banner.value)) *
        here.value,
    };
  });
  const tonight = row.marks[0]?.brightness === 'today';
  // The label stays at full strength out of focus; only the building drops to half. One the top
  // edge would cut, or under "Location is off", does not show until it has moved down (5.9).
  const labelLayer = useAnimatedStyle(() => {
    const ground = rowGround(front.value, slot.value, pos.value);
    return {
      opacity:
        labelStrength(ground, slot.value, pos.value, height) *
        clearOfBanner(ground - LABEL_TOP, banner.value) *
        named.value *
        here.value,
    };
  });
  // With no room above the label, near the top of the map, the marks come down their stem and then slide
  // beside the label (5.7), a clear gap from it as drawn. A name that would sit under the search or list button
  // moves to the left (5.1), and its marks go with it. On a short phone, where a café in front stands that high,
  // the name and the marks on it slide as one, and beside it they touch it: they would look like another café's.
  const [measured, setLabelSize] = useState<LabelSize | null>(null);
  const label = useMemo(
    () => measured ?? { width: labelGuess(row), height: LABEL_GUESS_HEIGHT },
    [measured, row],
  );
  const hasButtons = buttons >= 0;
  const { fontScale } = useWindowDimensions();
  const wide = label.width;
  const aside = nameShift(row, x, width, wide, short);
  const beside = useMemo(
    () => besideShift(row, x, width, label, hasButtons, short),
    [row, x, width, label, hasButtons, short],
  );
  const asOne = short && row.marks.length > 0;
  const { rowWidth: marksWide } = marksPlace(row, x, width);
  const onName = asOne ? marksWide : 0;
  // In focus the name is shorter, and there the marks touch that.
  const [focusWidth, setFocusWidth] = useState<number | null>(null);
  const focusSized = useCallback((size: LabelSize) => setFocusWidth(size.width), []);
  const besideFocus = useMemo(
    () =>
      asOne
        ? besideShift(row, x, width, label, hasButtons, short, focusWidth ?? focusGuess(row))
        : beside,
    [asOne, row, x, width, label, hasButtons, short, focusWidth, beside],
  );
  const blockTop = asOne ? MARKS_ABOVE : LABEL_TOP;
  const tall = label.height + blockTop - LABEL_TOP;
  const room = short ? MARKS_ROOM_SHORT : undefined;
  const labelAside = useAnimatedStyle(() => {
    // From where its café stands, also on its way to another column.
    const here = columnBetween(slot.value, cols);
    const kept = keptInside(here, x, wide, width, EDGE);
    const goes = blockShift(here, width, wide, onName);
    if (kept === 0 && goes === 0) return { transform: STILL_X };
    const ground = rowGround(front.value, slot.value, pos.value);
    const amount = asideAmount(ground - blockTop, tall, buttons);
    return { transform: [{ translateX: kept + goes * amount }] };
  });
  const { people } = row;
  const bubbles = useMemo(() => {
    if (!people) return null;
    const nearer = inFront
      ? nameSpan(inFront, columnAt(Math.max(0, at - 1), cols), width, fontScale, hasButtons, short)
      : null;
    // Behind the buttons the whole café waits for its name, bubbles too.
    return bubblePlace(x, width, bubbleCount(people), nearer, hasButtons && !passes);
  }, [people, inFront, at, cols, width, fontScale, hasButtons, short, x, passes]);
  // On the way to the full page they go by themselves, at their own size, over the picture (cafe/surface).
  const bubbleX = bubbles?.left ?? null;
  const bubbleY = BUBBLE.top - (bubbles?.up ?? 0);
  useEffect(() => {
    if (focus) onBubbles(bubbleX === null ? null : { x: bubbleX, y: bubbleY });
  }, [focus, bubbleX, bubbleY, onBubbles]);
  // A tap on a bubble is a tap on its café.
  const hitLeft = Math.min(x - HIT.width / 2, bubbles?.left ?? x);
  const hitRight = Math.max(x + HIT.width / 2, bubbles ? bubbles.left + bubbles.wide : x);
  const markLayer = useAnimatedStyle(() => {
    const ground = rowGround(front.value, slot.value, pos.value);
    const level = beside.dy + (besideFocus.dy - beside.dy) * lit.value;
    const side = rowGround(marksFront.value, slot.value, pos.value);
    const { fall } = marksMove(ground, side, banner.value, level, room, marksBeside.value);
    return {
      opacity:
        markStrength(ground, slot.value, pos.value, height, tonight) *
        clearOfBanner(ground - MARKS_ABOVE + fall, banner.value) *
        named.value *
        (!passes ? 1 : reduceMotion ? landed.value : namedAmount(ground, banner.value)) *
        here.value,
    };
  });
  // Away from the top the marks stay put, and the same still transform sends nothing.
  const markRow = useAnimatedStyle(() => {
    const ground = rowGround(front.value, slot.value, pos.value);
    const side = rowGround(marksFront.value, slot.value, pos.value);
    const level = beside.dy + (besideFocus.dy - beside.dy) * lit.value;
    const { across, fall } = marksMove(ground, side, banner.value, level, room, marksBeside.value);
    const dx = beside.dx + (besideFocus.dx - beside.dx) * lit.value;
    // While the café is on its way to another column, they stay on its name, or beside it.
    const here = columnBetween(slot.value, cols);
    const goes = blockShift(here, width, wide, onName);
    const slid =
      keptInside(here, x, marksWide, width, space[2]) +
      (onName > 0 ? goes * asideAmount(ground - blockTop, tall, buttons) : 0);
    const behind = keptInside(here, x, wide, width, EDGE) + (hasButtons ? goes - aside : 0);
    if (fall === 0 && slid === 0) return { transform: STILL };
    return {
      transform: [
        { translateX: across * (dx + behind) + (1 - across) * slid },
        { translateY: fall },
      ],
    };
  });
  // The stem is as long as what is left between the marks and the label.
  const stem = useAnimatedStyle(() => {
    const ground = rowGround(front.value, slot.value, pos.value);
    const side = rowGround(marksFront.value, slot.value, pos.value);
    const { down } = marksMove(ground, side, banner.value, 0, room, marksBeside.value);
    const slid = asOne ? aside * asideAmount(ground - blockTop, tall, buttons) : 0;
    if (down === 0 && slid === 0) return { opacity: 1, transform: STEM_WHOLE };
    return {
      opacity: down < STEM ? 1 : 0,
      transform: [{ translateX: slid }, { translateY: down / 2 }, { scaleY: 1 - down / STEM }],
    };
  });
  // The star of a waiting reward at a café that passes under the two buttons goes from over the sign to
  // beside it on its way, so that they do not cover it (5.15). Everywhere else it is in the picture.
  const starMoves =
    hasButtons &&
    row.additions.includes('reward') &&
    !row.additions.includes('new') &&
    x + STAR.right > width - BUTTONS_WIDE;
  const drawn = useMemo(
    () => (starMoves ? row.additions.filter((what) => what !== 'reward') : row.additions),
    [starMoves, row.additions],
  );
  const starAside = useAnimatedStyle(() => {
    if (!starMoves) return { transform: STILL };
    const top = rowGround(front.value, slot.value, pos.value) + STAR.top;
    const amount = asideAmount(top, STAR.size, buttons);
    if (amount === 0) return { transform: STILL };
    return {
      transform: [{ translateX: amount * STAR.across }, { translateY: amount * STAR.down }],
    };
  });
  // A tap where nothing is drawn yet is a tap on the street. A screen reader's own actions still work.
  const tapped = () => {
    if (passes && namedAmount(rowGround(front.value, at, pos.value), banner.value) === 0) return;
    onTap(row.id);
  };
  const inFocus = useAnimatedStyle(() => ({ opacity: lit.value }));
  const outOfFocus = useAnimatedStyle(() => ({ opacity: 1 - lit.value }));

  // A closed café's ring is grey, like its label (8.3).
  const tone = colors[row.closed ? 'textMuted' : TONE[row.tone]];

  return (
    <>
      <Animated.View
        testID={`row-${row.id}`}
        pointerEvents="box-none"
        style={[styles.row, stands, placed, layer]}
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
          additions={drawn}
        />
        {starMoves ? (
          <Animated.View
            testID={`star-${row.id}`}
            pointerEvents="none"
            style={[styles.star, { left: x + STAR.left, top: GROUND + STAR.top }, starAside]}
          >
            <Svg width={STAR.size} height={STAR.size} viewBox="73.5 2 17 17">
              <Path d={rewardSparkleShape.d} fill={colors.pink} />
            </Svg>
          </Animated.View>
        ) : null}

        <Pressable
          testID={`hut-${row.id}`}
          accessibilityRole="button"
          accessibilityLabel={row.spoken}
          accessibilityHint={focus ? 'Shows this café' : 'Brings this café to the front'}
          accessibilityState={{ selected: focus }}
          accessibilityActions={STEP_ACTIONS}
          onAccessibilityAction={({ nativeEvent: { actionName } }) => {
            if (actionName === 'next') onStep(1);
            else if (actionName === 'previous') onStep(-1);
            else onTap(row.id);
          }}
          accessible={reachable}
          importantForAccessibility={reachable ? 'yes' : 'no-hide-descendants'}
          accessibilityElementsHidden={!reachable}
          pointerEvents={reachable ? 'auto' : 'none'}
          onPress={tapped}
          style={[
            styles.hit,
            {
              left: hitLeft,
              top: GROUND - HIT.top,
              width: hitRight - hitLeft,
              height: HIT.height,
            },
          ]}
        />
      </Animated.View>
      {/* It fades as one picture: Android would fade the words and the pink under them each by itself, and dark
          words on half a pink are gone long before it is. */}
      <Animated.View
        needsOffscreenAlphaCompositing={TRIAL !== 5}
        pointerEvents="none"
        style={[styles.row, stands, placed, labelLayer]}
      >
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, labelAside]}>
          <Label
            row={row}
            x={x}
            width={width}
            filled={false}
            style={outOfFocus}
            onSize={setLabelSize}
          />
          <Label
            row={row}
            x={x}
            width={width}
            filled
            style={inFocus}
            onSize={asOne ? focusSized : undefined}
          />
        </Animated.View>
        {/* With the name: at full strength out of focus too, and gone where the name is. */}
        {people && bubbles ? (
          <Bubbles
            people={people}
            place={bubbles}
            boxGround={GROUND}
            buttons={buttons}
            front={front}
            slot={slot}
            pos={pos}
            map={focus ? map : undefined}
            testID={`bubbles-${row.id}`}
          />
        ) : null}
      </Animated.View>
      {row.marks.length > 0 ? (
        // Its own layer: tonight's marks stay bright when the café is out of focus (D67).
        <Animated.View pointerEvents="box-none" style={[styles.row, stands, placed, markLayer]}>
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

/**
 * The star of a waiting reward, from the point where its café stands: 17 of the icon's own px, over the
 * sign, and how far it goes to stand beside it (5.15).
 */
const ICON_PX = explore.hut / ICON_VIEW.width;
const STAR = {
  left: (73.5 - ICON_VIEW.ground.x) * ICON_PX,
  right: (90.5 - ICON_VIEW.ground.x) * ICON_PX,
  top: (2 - ICON_VIEW.ground.y) * ICON_PX,
  size: 17 * ICON_PX,
  across: 3 * ICON_PX,
  down: 15 * ICON_PX,
};

/** A label's height before it is measured: 18px text and its padding and edge. */
const LABEL_GUESS_HEIGHT = 26;

/** A label's width before it is measured: 13px text, its padding and the diamond. */
const labelGuess = (row: MapRow) => row.label.length * 7.4 + 22 + (row.diamond ? 15 : 0);
const focusGuess = (row: MapRow) => row.focusLabel.length * 7.4 + 22 + (row.diamond ? 15 : 0);

/** Where a label begins across the map: over its café, and inside the map's edges. */
const labelLeft = (x: number, wide: number, width: number) => nameLeft(x, wide, width, EDGE);

/**
 * How far across the name of a row and its marks reach, wherever the name slides for the buttons: the
 * bubbles of the café behind it keep clear of all of it.
 */
function nameSpan(
  row: MapRow,
  x: number,
  width: number,
  fontScale: number,
  buttons: boolean,
  short: boolean,
): Span {
  const wide = labelGuess(row) * Math.min(Math.max(fontScale, 1), explore.maxLabelScale);
  const left = labelLeft(x, wide, width);
  const shift = buttons ? nameShift(row, x, width, wide, short) : 0;
  const from = left + shift;
  if (row.marks.length === 0) return { from, to: left + wide };
  const marks = marksPlace(row, x, width);
  return {
    from: Math.min(from, marks.left + (short ? shift : 0)),
    to: Math.max(left + wide, marks.left + marks.rowWidth),
  };
}

/** Where a row's marks stand across the map, centred over the café and kept on it. */
function marksPlace(row: MapRow, x: number, width: number) {
  const count = row.marks.length + (row.more > 0 ? 1 : 0);
  const rowWidth = count * MARK + (count - 1) * MARK_GAP;
  return { left: nameLeft(x, rowWidth, width, space[2]), rowWidth };
}

/**
 * How far a name goes to the left to stand clear of the two buttons. On a short phone the marks on it are
 * part of it, and together they stand clear.
 */
function nameShift(row: MapRow, x: number, width: number, wide: number, short: boolean): number {
  const marks = short && row.marks.length > 0 ? marksPlace(row, x, width).rowWidth : 0;
  return blockShift(x, width, wide, marks);
}

/** The same for a café that stands at `x`; `marks`: how wide the marks on its name are, 0 for none. */
function blockShift(x: number, width: number, wide: number, marks: number): number {
  'worklet';
  const left = nameLeft(x, wide, width, EDGE);
  if (marks === 0) return asideShift(left, wide, width, EDGE);
  const over = nameLeft(x, marks, width, space[2]);
  const from = Math.min(left, over);
  return asideShift(from, Math.max(left + wide, over + marks) - from, width, EDGE);
}

/**
 * How far the marks have moved: `down` their stem, `across`, and how far they stand lower in all, `fall`.
 * `level` is how far they fall to stand beside the label. The shared values are read in the styles
 * themselves: Reanimated does not see one that is read inside a function a style calls.
 */
function marksMove(
  ground: number,
  side: number,
  banner: number,
  level: number,
  room?: number,
  beside = 0,
) {
  'worklet';
  const { down, across, drop } = marksAt(ground, side, banner, room, beside);
  return { down, across, fall: down + drop * (level - STEM) };
}

/** The marks' transform while they stay above the label: one object, so it is never resent. */
const STILL = [{ translateX: 0 }, { translateY: 0 }];
const STILL_X = [{ translateX: 0 }];
const STEM_WHOLE = [{ translateX: 0 }, { translateY: 0 }, { scaleY: 1 }];

/** The clear gap between a label and marks beside it (5.1, 5.7). */
const BESIDE_GAP = 14;

/**
 * How far the marks move to sit beside the label: to its right, or its left if no room. With the
 * buttons on the map, the room ends at them, and the label has slid clear of them too. On a `short` phone
 * there is no gap: they touch it. `drawn`: how wide the name is drawn, where that is not as wide as `label`.
 */
export function besideShift(
  row: MapRow,
  x: number,
  width: number,
  label: LabelSize,
  buttons = false,
  short = false,
  drawn = label.width,
) {
  const { left, rowWidth } = marksPlace(row, x, width);
  const wide = drawn;
  const shift = buttons ? nameShift(row, x, width, label.width, short) : 0;
  const from = labelLeft(x, wide, width) + shift;
  const end = buttons ? besideButtons(width) : width - EDGE;
  const gap = short ? 0 : BESIDE_GAP;
  const under = STEM + MARK + label.height + (short ? 0 : UNDER_GAP);
  // A label that has slid off its café has only the street under it, and the café further away beside it:
  // there the marks hang on it, clear of their own café.
  const free = x - CAFE_HALF - MARK_GAP;
  if (short && shift < 0 && free - from >= MARK) {
    const to = Math.min(from + (wide - rowWidth) / 2, free - rowWidth);
    return { dx: Math.max(EDGE, to) - left, dy: under };
  }
  const rightRoom = end - (from + wide + gap);
  const leftRoom = from - gap - EDGE;
  // Level with the label: its middle on the label's middle.
  const level = STEM + MARK + label.height / 2 - MARK / 2;
  if (rightRoom >= rowWidth) return { dx: from + wide + gap - left, dy: level };
  if (leftRoom >= rowWidth) return { dx: from - gap - rowWidth - left, dy: level };
  // No room either side (large text): just under the label, against the roomier edge.
  const to = rightRoom >= leftRoom ? width - EDGE - rowWidth : EDGE;
  return { dx: to - left, dy: under };
}

/** The gap between a label and marks under it. */
const UNDER_GAP = 6;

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
  const left = labelLeft(x, wide, width);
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
  /** Shortens the stem as they come down it. */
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
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, dimStem ? styles.stemLater : null]}
      >
        <Animated.View
          testID={`stem-${row.id}`}
          style={[styles.stem, { left: x - 1, top: GROUND - LABEL_TOP - STEM }, stemStyle]}
        />
      </View>
      <Animated.View
        testID={`marks-${row.id}`}
        pointerEvents="box-none"
        style={[StyleSheet.absoluteFill, rowStyle]}
      >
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

/**
 * "Swipe down for cafés further away", near the top of the map, after swiping the wrong way. Under the
 * two buttons, which it would run into beside them.
 */
function Hint({
  reduceMotion,
  under,
  width,
}: {
  reduceMotion: boolean;
  under: number;
  width: number;
}) {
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
      style={[
        styles.hint,
        { maxWidth: width - 2 * space[4] },
        under >= 0 ? { top: under + BUTTONS_TALL + space[1] } : null,
        style,
      ]}
    >
      <Icon icon={ArrowDown} size="detail" />
      <Text variant="small" maxFontSizeMultiplier={explore.maxLabelScale} style={styles.hintWords}>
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
  // What stands around it cuts it: under a café's sheet and page it reaches over its own top.
  open: {
    overflow: 'visible',
  },
  world: {
    position: 'absolute',
    left: 0,
  },
  row: {
    position: 'absolute',
    left: 0,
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
  star: {
    position: 'absolute',
    width: STAR.size,
    height: STAR.size,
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
  stemLater: {
    opacity: 0.5,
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
    borderRadius: radii.chip,
    backgroundColor: colors.surfaceInner,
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
  hintWords: {
    flexShrink: 1,
  },
  // Nothing is drawn in it. Not `opacity: 0`: Android's screen reader leaves such a view out.
  unseen: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 1,
    height: 1,
  },
});
