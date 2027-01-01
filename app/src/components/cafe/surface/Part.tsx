// The parts of the box, the sheet and the full page that go along with the café's surface. Each says what it
// is; where it stands the phone measures, and how it goes is in lib/cafeSurface/parts.ts. Without a surface
// (a café's page opened from a list, a board, a test) a part is only its own box.
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import { comes } from '../../../lib/cafeSurface/move';
import { TRIAL } from '../../../lib/trial';
import {
  GONE,
  groundAt,
  partLook,
  RESTS,
  type Camera,
  type End,
  type Grounds,
  type Spot,
  type Spots,
} from '../../../lib/cafeSurface/parts';
import { colors, radii, sheetShadow, space } from '../../../theme';
import type { CafeSurface } from './useCafeSurface';

/** A view the phone has drawn. */
export type Host = ComponentRef<typeof View>;

/** What the parts need to know of the surface they are on. */
export type Stage = Pick<CafeSurface, 'place' | 'map' | 'lines' | 'scrolled'> & {
  spots: SharedValue<Spots>;
  grounds: SharedValue<Grounds>;
  /** How the map moves and grows on the way to the page. */
  camera: SharedValue<Camera>;
  /** Where the bubbles of who is there begin: across the screen, and down from where the café stands; null for nobody. */
  bubble: SharedValue<{ x: number; y: number } | null>;
  /** Box and sheet are of one café. */
  pairs: SharedValue<boolean>;
  /** Something at one of the ends got another place or size. */
  hold: (key: string, part: Host | null) => void;
  laidOut: () => void;
};

const StageContext = createContext<Stage | null>(null);
const EndContext = createContext<End | null>(null);

/** For the thing a screen reader goes on at once its box, sheet or page has come. */
export function useFirst() {
  const stage = useStage();
  const end = useContext(EndContext);
  const hold = stage?.hold;
  return useCallback(
    (part: Host | null) => {
      if (end) hold?.(`${end} first`, part);
    },
    [hold, end],
  );
}

/** The surface this is on; null on a page or a board of its own. */
export const useStage = () => useContext(StageContext);

export function OnStage({ stage, children }: { stage: Stage; children: ReactNode }) {
  return <StageContext.Provider value={stage}>{children}</StageContext.Provider>;
}

export function AtEnd({ end, children }: { end: End; children: ReactNode }) {
  return <EndContext.Provider value={end}>{children}</EndContext.Provider>;
}

/** The groups of lines, in the order they come. */
export type Group = 1 | 2 | 3 | 4 | 5;

type PartProps = ViewProps & {
  /** What it is called where it is on more than one of the three: it travels between them. */
  name?: string;
  /** When it comes, where it does not travel. */
  group?: Group;
  /** It gets wider or narrower on its way: a button. */
  wider?: boolean;
};

export function Part({ name, group = 2, wider, ...view }: PartProps) {
  const stage = useStage();
  const end = useContext(EndContext);
  if (!stage || !end) return <View {...view} />;
  return <Moving {...view} stage={stage} end={end} name={name} group={group} wider={wider} />;
}

function Moving({
  stage,
  end,
  name,
  group,
  wider,
  style,
  onLayout,
  ...view
}: PartProps & { stage: Stage; end: End; group: Group }) {
  const { place, lines, spots, grounds, pairs, hold, laidOut } = stage;
  const key = name === undefined ? null : `${end} ${name}`;
  const held = useCallback(
    (view: Host | null) => {
      if (key) hold(key, view);
    },
    [key, hold],
  );
  const part = useMemo(() => ({ end, name, wider }), [end, name, wider]);
  const first = lines[0]!;
  const own = lines[group - 1]!;
  const look = useAnimatedStyle(() =>
    partLook(part, place.value, first.value, own.value, spots.value, grounds.value, pairs.value),
  );
  return (
    <Animated.View
      ref={held}
      {...view}
      onLayout={(event) => {
        laidOut();
        onLayout?.(event);
      }}
      style={[style, look]}
    />
  );
}

/**
 * Where the parts stand on the screen, as the phone laid them out: `root` is the screen they are measured from.
 * They are measured together, once for each new layout, and never count the movement they are in.
 */
export function useSpots(root: RefObject<Host | null>) {
  const spots = useSharedValue<Spots>({});
  const parts = useRef(new Map<string, Host>());
  const asked = useRef(false);
  const known = useRef('');
  const measure = useCallback(() => {
    const screen = root.current;
    if (!screen) return;
    const found: Record<string, Spot> = {};
    for (const [key, part] of parts.current) {
      part.measureLayout?.(screen, (x, y, w, h) => {
        if (w > 0 && h > 0) found[key] = { x, y, w, h };
      });
    }
    const now = JSON.stringify(found);
    if (now === known.current) return;
    known.current = now;
    spots.set(found);
  }, [root, spots]);
  const laidOut = useCallback(() => {
    if (asked.current) return;
    asked.current = true;
    queueMicrotask(() => {
      asked.current = false;
      measure();
    });
  }, [measure]);
  const hold = useCallback(
    (key: string, part: Host | null) => {
      if (part) parts.current.set(key, part);
      else parts.current.delete(key);
      laidOut();
    },
    [laidOut],
  );
  const find = useCallback((key: string) => parts.current.get(key), []);
  return { spots, hold, laidOut, find };
}

/** The sides the surface is drawn from are this tall: enough for a corner. */
const SLICE = 2 * radii.card;
/** The slices lie over each other by this much, so that no line shows between them. */
const OVER = 2;
/** What the surface leaves of the map at its sides, at the box and at the sheet. */
export const SIDE = space[4];
/** Off the screen, in points. */
const AWAY = 10_000;
/** The middle is one plain box, drawn this tall and stretched. */
const MIDDLE = 100;

/**
 * The surface while it moves: its top, its bottom and what is between, which slide apart and never get a new
 * layout. At rest each of the three has its own ground (`Ground`), as tall as what is in it.
 */
export function MovingGround({ stage }: { stage: Stage }) {
  const { place, grounds } = stage;
  // A finger on it stops it. At rest it is out of the way of every finger.
  const shows = useAnimatedStyle(() => {
    const at = place.value;
    const rests = at <= 0 || at === 1 || at >= 2;
    return { opacity: rests ? 0 : 1, transform: [{ translateX: rests ? AWAY : 0 }] };
  });
  const shade = useAnimatedStyle(() => {
    const { top } = groundAt(place.value, grounds.value);
    return { opacity: 1 - comes(place.value - 1, [0, 1]), transform: [{ translateY: top }] };
  });
  const tall = useAnimatedStyle(() => {
    const { sheet } = grounds.value;
    return { height: Math.max(SLICE, sheet.bottom - sheet.top) };
  });
  const upper = useAnimatedStyle(() => {
    const { top, wide, radius, night } = groundAt(place.value, grounds.value);
    const { width, side } = grounds.value;
    return {
      borderTopLeftRadius: radius,
      borderTopRightRadius: radius,
      backgroundColor: interpolateColor(night, [0, 1], [colors.surface, colors.bg]),
      transform: [{ translateY: top }, { scaleX: wide / (width - 2 * side) }],
    };
  });
  const lower = useAnimatedStyle(() => {
    const { bottom, wide, radius, night } = groundAt(place.value, grounds.value);
    const { width, side } = grounds.value;
    return {
      borderBottomLeftRadius: radius,
      borderBottomRightRadius: radius,
      backgroundColor: interpolateColor(night, [0, 1], [colors.surface, colors.bg]),
      transform: [{ translateY: bottom - SLICE }, { scaleX: wide / (width - 2 * side) }],
    };
  });
  const middle = useAnimatedStyle(() => {
    const { top, bottom, wide, night } = groundAt(place.value, grounds.value);
    const { width, side } = grounds.value;
    const from = top + SLICE / 2 - OVER;
    const to = bottom - SLICE / 2 + OVER;
    return {
      backgroundColor: interpolateColor(night, [0, 1], [colors.surface, colors.bg]),
      transform: [
        { translateY: from },
        { scaleX: wide / (width - 2 * side) },
        { scaleY: Math.max(0, to - from) / MIDDLE },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[StyleSheet.absoluteFill, shows]}
      testID="cafe-surface-moving"
    >
      {TRIAL === 1 ? null : (
        <Animated.View pointerEvents="none" style={[styles.slice, styles.shade, tall, shade]} />
      )}
      <Animated.View style={[styles.slice, upper]} />
      <Animated.View style={[styles.slice, lower]} />
      <Animated.View style={[styles.slice, styles.middle, middle]} />
    </Animated.View>
  );
}

/** What the box, the sheet or the page stands on while the surface rests there. */
export function Ground({ end, style }: { end: End; style: StyleProp<ViewStyle> }) {
  const stage = useStage();
  if (!stage) return null;
  return <Resting stage={stage} end={end} style={style} />;
}

const AT: Record<End, number> = { box: 0, sheet: 1, page: 2 };
const GROUNDS: Record<End, string> = {
  box: 'map-card-ground',
  sheet: 'cafe-sheet-ground',
  page: 'cafe-page-ground',
};

function Resting({ stage, end, style }: { stage: Stage; end: End; style: StyleProp<ViewStyle> }) {
  const { place } = stage;
  const at = AT[end];
  const look = useAnimatedStyle(() => (place.value === at ? RESTS : GONE));
  return (
    <Animated.View
      testID={GROUNDS[end]}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, style, look]}
    />
  );
}

/**
 * The sheet's lines while they travel: nothing of them shows under the surface. A window that moves over what
 * stands still in it, so no layout and no mask with corners.
 */
export function OnSurface(props: { stage: Stage; children: ReactNode }) {
  return TRIAL === 4 ? <>{props.children}</> : <Cut {...props} />;
}
function Cut({ stage, children }: { stage: Stage; children: ReactNode }) {
  const { place, grounds } = stage;
  const window = useAnimatedStyle(() => {
    const at = place.value;
    const y = at === 1 ? 0 : groundAt(at, grounds.value).bottom - grounds.value.page.bottom;
    return { transform: [{ translateY: y }] };
  });
  const still = useAnimatedStyle(() => {
    const at = place.value;
    const y = at === 1 ? 0 : groundAt(at, grounds.value).bottom - grounds.value.page.bottom;
    return { transform: [{ translateY: -y }] };
  });
  return (
    <Animated.View pointerEvents="box-none" style={[styles.window, window]}>
      <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, still]}>
        {children}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  slice: {
    position: 'absolute',
    top: 0,
    // As the box and the sheet stand on the map.
    left: SIDE,
    right: SIDE,
    height: SLICE,
    transformOrigin: 'top',
  },
  middle: {
    height: MIDDLE,
  },
  shade: {
    borderRadius: radii.card,
    boxShadow: sheetShadow,
  },
  window: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
});
