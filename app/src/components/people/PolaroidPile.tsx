// A pile of up to three photos on a person's page (7.12, 7.22). A swipe sends the one in front to the
// back, a tap opens it (PhotoViewer.tsx). The small pile and the opened one share one `usePile`, so what
// is in front stays in front. Everything that moves is worked out on the UI thread (lib/photoPile.ts):
// only places, turns and opacities change, never a size.
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { PagePhoto } from '../../data';
import { easing, settleTo, timeTo } from '../../lib/motion';
import { cardAt, goesRound, MOVE_MS, nextFront, SWIPE } from '../../lib/photoPile';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { PAPER_BEHIND, FLICK_SPEED, polaroid } from '../../theme';
import { Text } from '../ui';
import { FramePhoto, FramePlus, Polaroid } from './Polaroid';

/** What people read and hear: "Coffee photo 1". */
export type PileName = 'Coffee' | 'Activities';
/** A place in the pile: a photo, or on your own page an empty black frame. */
export type PileFrame = { key: string; photo: PagePhoto | null };

/** Which one is in front, for both the small pile and the opened one. */
export function usePile(count: number) {
  // Not known yet: nothing moves by itself.
  const reduced = useReduceMotion() !== false;
  // What is read out and what a tap opens. The shared values are what is drawn.
  const [at, setAt] = useState(0);
  const front = useSharedValue(0);
  const drag = useSharedValue(0);
  const leaving = useSharedValue<-1 | 0 | 1>(0);
  const from = useSharedValue(0);
  const clock = useSharedValue(0);
  const still = useSharedValue(reduced);
  const many = useSharedValue(count);
  useEffect(() => {
    still.set(reduced);
    many.set(count);
  }, [still, reduced, many, count]);

  /** A move that is on its way ends now: a new touch does not wait for it. */
  const finish = useCallback(() => {
    'worklet';
    if (leaving.get() === 0) return;
    front.set(nextFront(front.get(), many.get()));
    leaving.set(0);
    cancelAnimation(clock);
    clock.set(0);
  }, [clock, front, leaving, many]);

  const show = useCallback(
    (next: number) => {
      'worklet';
      scheduleOnRN(setAt, next);
    },
    [setAt],
  );

  /** The one in front goes to the back, out to this side. */
  const goOn = useCallback(
    (way: -1 | 1) => {
      'worklet';
      finish();
      const next = nextFront(front.get(), many.get());
      show(next);
      if (still.get()) {
        drag.set(0);
        front.set(next);
        return;
      }
      from.set(drag.get());
      drag.set(0);
      clock.set(0);
      leaving.set(way);
      clock.set(
        timeTo(MOVE_MS, MOVE_MS, easing.linear, 0, (done) => {
          'worklet';
          if (done) finish();
        }),
      );
    },
    [clock, drag, finish, from, front, leaving, many, show, still],
  );

  /** The finger lets go: round it goes, or back on its spring. One photo always springs back. */
  const letGo = useCallback(
    (dx: number, velocityX: number, enough: number) => {
      'worklet';
      if (many.get() > 1 && goesRound(dx, velocityX, enough, FLICK_SPEED)) goOn(dx < 0 ? -1 : 1);
      else drag.set(settleTo(0, 'snap', still.get()));
    },
    [drag, goOn, many, still],
  );

  /** A swipe that was taken away, by a call for example: nothing stays hanging. */
  const settle = useCallback(() => {
    'worklet';
    if (leaving.get() === 0 && drag.get() !== 0) drag.set(settleTo(0, 'snap', still.get()));
  }, [drag, leaving, still]);

  /** For a screen reader or a keyboard: another photo comes to the front, with nothing to follow. */
  const step = useCallback(
    (by: 1 | -1) => {
      const next = (at + by + count) % Math.max(1, count);
      leaving.set(0);
      cancelAnimation(clock);
      clock.set(0);
      drag.set(0);
      front.set(next);
      setAt(next);
    },
    [at, clock, count, drag, front, leaving],
  );

  return {
    count,
    /** The phone asks for less motion. */
    reduced,
    /** The one in front, from 0. */
    at: count ? at % count : 0,
    move: { front, drag, leaving, from, clock },
    finish,
    letGo,
    settle,
    step,
  };
}
export type Pile = ReturnType<typeof usePile>;

/** The photos of a pile, one on the other, around the middle of the box they are in. */
export function PileCards({
  pile,
  frames,
  name,
  side,
  width,
  opened,
}: {
  pile: Pile;
  frames: PileFrame[];
  name: PileName;
  side: 1 | -1;
  /** Of one frame. */
  width: number;
  /** 0 on the page, 1 opened, and on its way in between. */
  opened: SharedValue<number>;
}) {
  return frames.map((frame, i) => (
    <PileCard
      key={frame.key}
      at={i}
      pile={pile}
      frame={frame}
      words={`${name} photo ${i + 1}`}
      side={side}
      width={width}
      opened={opened}
    />
  ));
}

function PileCard({
  at,
  pile,
  frame,
  words,
  side,
  width,
  opened,
}: {
  at: number;
  pile: Pile;
  frame: PileFrame;
  words: string;
  side: 1 | -1;
  width: number;
  opened: SharedValue<number>;
}) {
  const { count, move } = pile;
  const { front, drag, leaving, from, clock } = move;
  // It names every value it reads, so it runs again when one changes. Inside a function that the styles
  // call, Reanimated does not see them, and the photo stands still until the page is drawn again.
  const card = useDerivedValue(() =>
    cardAt(
      at,
      count,
      {
        front: front.get(),
        drag: drag.get(),
        leaving: leaving.get(),
        from: from.get(),
        clock: clock.get(),
      },
      { side, width, opened: opened.get() },
    ),
  );
  const place = useAnimatedStyle(() => {
    const { x, y, turn } = card.get();
    return { transform: [{ translateX: x }, { translateY: y }, { rotate: `${turn}deg` }] };
  });
  // By itself: it changes once in a move, and the places change every frame.
  const depth = useAnimatedStyle(() => ({ zIndex: card.get().depth }));
  const shade = useAnimatedStyle(() => ({ opacity: card.get().shade }));
  const label = useAnimatedStyle(() => ({ opacity: card.get().front }));
  const { height } = polaroid(width);
  return (
    <Animated.View
      style={[styles.card, { width, marginLeft: -width / 2, marginTop: -height / 2 }, depth, place]}
      testID={`pile-card-${frame.key}`}
    >
      <Polaroid
        width={width}
        dark={frame.photo === null}
        paper={<Animated.View style={[StyleSheet.absoluteFill, styles.shade, shade]} />}
        foot={
          frame.photo ? null : (
            <Animated.View style={label}>
              <Text weight="semibold" color="bg" maxFontSizeMultiplier={1.3}>
                Add a photo
              </Text>
            </Animated.View>
          )
        }
      >
        {frame.photo ? <FramePhoto photo={frame.photo} words={words} /> : <FramePlus />}
      </Polaroid>
    </Animated.View>
  );
}

/** Where a small pile is on the screen: the opened one grows out of it. */
export type PileSpot = { x: number; y: number; width: number };

export function PolaroidPile({
  pile,
  frames,
  name,
  side,
  width,
  hidden,
  onOpen,
  onAdd,
}: {
  pile: Pile;
  frames: PileFrame[];
  name: PileName;
  side: 1 | -1;
  width: number;
  /** While it is opened there is nothing here. */
  hidden: boolean;
  onOpen: (from: PileSpot) => void;
  /** A black frame in front was tapped. */
  onAdd?: () => void;
}) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const closed = useSharedValue(0);
  const { move, finish, letGo, settle } = pile;
  const { drag } = move;
  // Made once: Gesture Handler sends a new config to the phone each time it changes.
  const config = useMemo(
    () => ({
      testID: `pile-pan-${name}`,
      activeOffsetX: [-8, 8] as [number, number],
      // Up and down is the page's own scroll.
      failOffsetY: [-8, 8] as [number, number],
      onBegin: () => {
        'worklet';
        finish();
      },
      onUpdate: (event: { translationX: number }) => {
        'worklet';
        drag.set(event.translationX);
      },
      onDeactivate: (event: { translationX: number; velocityX: number }) => {
        'worklet';
        letGo(event.translationX, event.velocityX, SWIPE.small);
      },
      onFinalize: () => {
        'worklet';
        settle();
      },
    }),
    [drag, finish, letGo, name, settle],
  );
  const pan = usePanGesture(config);

  const real = frames.filter((frame) => frame.photo).length;
  const front = frames[pile.at];
  const open = () => {
    if (!front?.photo) return onAdd?.();
    box.current?.measureInWindow((x, y, w, h) => {
      onOpen({ x: x + w / 2, y: y + h / 2, width });
    });
  };
  const { height } = polaroid(width);
  return (
    <GestureDetector gesture={pan}>
      <View
        ref={box}
        collapsable={false}
        // Room for the corners of the turned ones.
        style={[
          { width: pileWidth(width), height: height + Math.round(width * 0.137) },
          hidden ? styles.gone : null,
        ]}
      >
        <Pressable
          // It does not shrink or dim: a swipe starts with a touch too, and the pile would jump.
          accessibilityRole="button"
          accessibilityLabel={
            front?.photo
              ? `${name} photos, ${pile.at + 1} of ${real}${front.photo.uri ? '' : ', placeholder'}. Open`
              : `${name} photos. Add a photo`
          }
          accessibilityActions={frames.length > 1 ? TURNS : undefined}
          onAccessibilityAction={(event: AccessibilityActionEvent) =>
            turned(event, pile.step, open)
          }
          onPress={open}
          style={styles.fill}
          testID={`pile-${name}`}
        >
          <PileCards
            pile={pile}
            frames={frames}
            name={name}
            side={side}
            width={width}
            opened={closed}
          />
        </Pressable>
      </View>
    </GestureDetector>
  );
}

/** How wide a pile is, with the corners that stick out, for photos this wide; and the other way. */
export const pileWidth = (photo: number) => Math.round(photo * 1.245);
export const photoInPile = (width: number) => Math.round(width / 1.245);

export const TURNS = [
  { name: 'activate', label: 'Open' },
  { name: 'next', label: 'Next photo' },
  { name: 'previous', label: 'Previous photo' },
];
export function turned(
  event: AccessibilityActionEvent,
  step: (by: 1 | -1) => void,
  activate?: () => void,
) {
  const { actionName } = event.nativeEvent;
  if (actionName === 'activate') activate?.();
  else step(actionName === 'next' ? 1 : -1);
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gone: { opacity: 0 },
  card: { position: 'absolute', left: '50%', top: '50%' },
  shade: { backgroundColor: PAPER_BEHIND },
});
