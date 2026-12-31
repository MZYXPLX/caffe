// The iPhone's swipe from the left edge, where the navigator has none of its own. A stack swipes back
// by itself once it has a page under it. Two kinds of page have a back arrow and no such page: the
// first one in a tab's stack (Wallet, or a café opened from Home), and a step inside a page. They
// say where their arrow goes, and the swipe goes there too. Android has its own Back and gets none
// of this.
import { useFocusEffect } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Platform, StyleSheet, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { handOverSpring, springConfig } from '../lib/motion';
import { useReduceMotion } from '../lib/useReduceMotion';
import { FLICK_SPEED } from '../theme/motion';
import { Afresh } from './Afresh';
import { TrackScreen } from './states';

/** How far from the edge a swipe may start. */
const EDGE = 24;
/** A slower swipe goes back once the page has moved this share of the width. */
const FAR_ENOUGH = 1 / 3;
/** Long enough for the step under this one to be drawn before the page is put back in place. */
const REDRAW_MS = 50;

/** `go` is null where the page must stay. */
type Back = { go: (() => void) | null; step: boolean };
/** One step back inside a page; 'none' while the page must stay; null while the page itself is left. */
type Step = (() => void) | 'none' | null;
type Navigation = {
  getState?: () => { routes: { key: string }[] } | undefined;
  isFocused?: () => boolean;
  setOptions?: (options: { gestureEnabled: boolean }) => void;
};

const Give = createContext<((back: Back | null) => void) | null>(null);

function useGive(back: Step, step: boolean) {
  const give = useContext(Give);
  const latest = useRef(back);
  useEffect(() => {
    latest.current = back;
  });
  const kind = back === null ? null : back === 'none' ? 'none' : 'goes';
  useEffect(() => {
    if (!give || !kind) return;
    const go = () => {
      if (typeof latest.current === 'function') latest.current();
    };
    give({ go: kind === 'goes' ? go : null, step });
    return () => give(null);
  }, [give, kind, step]);
}

/** Where a page's back arrow goes, for a page of a tab. The stack's own swipe stays where it has one. */
export const useSwipeBack = (back: () => void) => useGive(back, false);

/** What the swipe does while a page is in the middle of something, in place of leaving the page. */
export const useSwipeStep = (back: Step) => useGive(back, true);

function EdgePage({
  name,
  first,
  navigation,
  children,
}: {
  name: string;
  /** Nothing in this stack is under the page. */
  first: boolean;
  navigation: Navigation | undefined;
  children: ReactNode;
}) {
  const [back, setBack] = useState<Back | null>(null);
  const step = back?.step ?? false;
  const still = useReduceMotion() !== false;
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const grab = useSharedValue(0);
  const now = useSharedValue({ width, still });
  const job = useRef(() => {});
  useEffect(() => {
    now.set({ width, still });
    job.current = () => {
      back?.go?.();
      // Another page is drawn over this one first; a step has only changed what is in it.
      if (navigation?.isFocused?.() ?? true) setTimeout(() => x.set(0), REDRAW_MS);
    };
  });
  // Left some other way, or by the swipe: the page is in its place when it shows again.
  useFocusEffect(useCallback(() => () => x.set(0), [x]));
  // The stack's own swipe would leave the page, not the step.
  useEffect(() => {
    if (!step) return;
    navigation?.setOptions?.({ gestureEnabled: false });
    return () => navigation?.setOptions?.({ gestureEnabled: true });
  }, [step, navigation]);

  const drag = useMemo(() => {
    const leave = () => job.current();
    return {
      testID: `swipe-back ${name}`,
      hitSlop: { left: 0, width: EDGE },
      activeOffsetX: 10,
      failOffsetY: [-20, 20] as [number, number],
      // Caught on its way, it goes on from there.
      onActivate: () => {
        'worklet';
        grab.set(x.value);
      },
      onUpdate: (event: { translationX: number }) => {
        'worklet';
        if (!now.value.still) x.set(Math.max(0, grab.value + event.translationX));
      },
      onDeactivate: (event: { translationX: number; velocityX: number; canceled: boolean }) => {
        'worklet';
        const v = event.velocityX;
        const moved = grab.value + event.translationX;
        const far = moved > now.value.width * FAR_ENOUGH && v > -FLICK_SPEED;
        const goes = !event.canceled && (far || v > FLICK_SPEED);
        if (now.value.still) {
          if (goes) scheduleOnRN(leave);
        } else if (goes) {
          x.set(
            withSpring(now.value.width, handOverSpring('page', v), (done) => {
              if (done) scheduleOnRN(leave);
            }),
          );
        } else {
          x.set(withSpring(0, springConfig('page', v)));
        }
      },
    };
  }, [x, grab, now, name]);
  const on = Boolean(back?.go) && (step || first);
  const swipe = usePanGesture(useMemo(() => ({ ...drag, enabled: on }), [drag, on]));
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <Give.Provider value={setBack}>
      <GestureDetector gesture={swipe}>
        <Animated.View style={[styles.page, move]}>{children}</Animated.View>
      </GestureDetector>
    </Give.Provider>
  );
}

type LayoutProps = {
  route: { name: string; key?: string };
  navigation?: unknown;
  children: ReactElement;
};

/** Puts the swipe around a page on an iPhone, and nothing elsewhere. */
export function WithSwipeBack({ route, navigation, children }: LayoutProps): ReactElement {
  if (Platform.OS !== 'ios') return children;
  const nav = navigation as Navigation | undefined;
  const first = nav?.getState?.()?.routes[0]?.key === route.key;
  return (
    <EdgePage name={route.name} first={first} navigation={nav}>
      {children}
    </EdgePage>
  );
}

/** The `screenLayout` of a stack inside a tab. */
export const tabPage = ({ route, navigation, children }: LayoutProps) => (
  <WithSwipeBack route={route} navigation={navigation}>
    <TrackScreen navigation={navigation}>
      <Afresh>{children}</Afresh>
    </TrackScreen>
  </WithSwipeBack>
);

const styles = StyleSheet.create({
  page: { flex: 1 },
});
