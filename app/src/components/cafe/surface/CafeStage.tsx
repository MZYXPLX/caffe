// The box on the map, the café sheet and the full page, over one another on one surface (31 Dec 2026). All three
// are laid out where they rest, and only one of them is there: for a finger, for a screen reader and, at rest,
// for the eye. On the way between two each part goes to its place in the next (Part.tsx). There is no fourth
// thing that slides in, so nothing is ever drawn twice.
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import type { Camera, End, Grounds } from '../../../lib/cafeSurface/parts';
import { BOX, PAGE, SHEET, type Stop } from '../../../lib/cafeSurface/move';
import { AtEnd, MovingGround, OnStage, OnSurface, useSpots, type Host, type Stage } from './Part';
import type { CafeSurface } from './useCafeSurface';

const ENDS: Record<Stop, End> = { [BOX]: 'box', [SHEET]: 'sheet', [PAGE]: 'page' };

export type CafeStageProps = {
  surface: CafeSurface;
  /** Where it rests, or rested last while it moves. */
  at: Stop;
  grounds: Grounds;
  camera: Camera;
  bubble: SharedValue<{ x: number; y: number } | null>;
  /** The box and the sheet are of one café. */
  pairs: boolean;
  arrived: Stage['arrived'];
  box: ReactNode;
  /** Null until it is needed: the sheet once the map rests at a café, the page once the sheet does. */
  sheet: ReactNode;
  page: ReactNode;
};

/** What a layer is while another one is there. */
const hidden = {
  pointerEvents: 'none',
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const;
const there = { pointerEvents: 'box-none' } as const;

export function CafeStage({
  surface,
  at,
  grounds,
  camera,
  bubble,
  pairs,
  arrived,
  box,
  sheet,
  page,
}: CafeStageProps) {
  const { place, past, map, lines, scrolled, veil } = surface;
  const root = useRef<Host>(null);
  const { spots, hold, laidOut, find } = useSpots(root);
  const groundsAt = useSharedValue(grounds);
  const cameraAt = useSharedValue(camera);
  const pairsAt = useSharedValue(pairs);
  useEffect(() => {
    groundsAt.set(grounds);
    laidOut();
  }, [grounds, groundsAt, laidOut]);
  useEffect(() => cameraAt.set(camera), [camera, cameraAt]);
  useEffect(() => pairsAt.set(pairs), [pairs, pairsAt]);

  const stage = useMemo<Stage>(
    () => ({
      place,
      map,
      lines,
      scrolled,
      spots,
      grounds: groundsAt,
      camera: cameraAt,
      bubble,
      pairs: pairsAt,
      arrived,
      hold,
      laidOut,
    }),
    [
      place,
      map,
      lines,
      scrolled,
      spots,
      groundsAt,
      cameraAt,
      bubble,
      pairsAt,
      arrived,
      hold,
      laidOut,
    ],
  );

  // A screen reader goes on at what came.
  const was = useRef(at);
  useEffect(() => {
    if (was.current === at) return;
    was.current = at;
    const first = find(`${ENDS[at]} first`);
    if (first) AccessibilityInfo.sendAccessibilityEvent(first, 'focus');
  }, [at, find]);

  // Pulled past the box or the page, the surface gives a little.
  const gives = useAnimatedStyle(() => ({
    opacity: veil.value,
    transform: [{ translateY: -past.value }],
  }));
  const comes = useAnimatedStyle(() => ({ opacity: veil.value }));

  return (
    <OnStage stage={stage}>
      <GestureDetector gesture={surface.pan}>
        <View
          ref={root}
          collapsable={false}
          pointerEvents="box-none"
          style={styles.stage}
          testID="cafe-surface"
        >
          <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, gives]}>
            <MovingGround stage={stage} />
            {/* Views of their own for good: nothing in them is taken out and put back as they come and go. */}
            <View
              collapsable={false}
              style={StyleSheet.absoluteFill}
              {...(at === BOX ? there : hidden)}
            >
              <AtEnd end="box">{box}</AtEnd>
            </View>
            <View
              collapsable={false}
              style={StyleSheet.absoluteFill}
              {...(at === SHEET ? there : hidden)}
            >
              <OnSurface stage={stage}>
                <AtEnd end="sheet">{sheet}</AtEnd>
              </OnSurface>
            </View>
          </Animated.View>
          {page ? (
            <Animated.View
              style={[StyleSheet.absoluteFill, comes]}
              {...(at === PAGE ? { pointerEvents: 'auto' as const } : hidden)}
            >
              <AtEnd end="page">{page}</AtEnd>
            </Animated.View>
          ) : null}
        </View>
      </GestureDetector>
    </OnStage>
  );
}

const styles = StyleSheet.create({
  // Over the header of the map too: the page takes its place.
  stage: {
    ...StyleSheet.absoluteFill,
    zIndex: 2,
  },
});
