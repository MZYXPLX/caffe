// A pile of up to three photos on a person's page (7.12, 7.22). A swipe sends the one in front to the
// back, a tap opens it (PhotoViewer.tsx). The small pile and the opened one share one `usePile`, so what
// is in front stays in front. Everything that moves is worked out on the UI thread (lib/photoPile.ts):
// only places, turns and opacities change, never a size.
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  type AnimationCallback,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { PagePhoto } from '../../data';
import { easing, settleTo, timeTo } from '../../lib/motion';
import {
  atRest,
  FORWARD_MS,
  goesRound,
  goingTo,
  inHand,
  lies,
  nextFront,
  OUT_MS,
  outTo,
  paperOn,
  placeOn,
  rankOf,
  shadeAt,
  spot,
  SWIPE,
  type Place,
} from '../../lib/photoPile';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { PAPER_BEHIND, FLICK_SPEED, polaroid } from '../../theme';
import { Text } from '../ui';
import { FramePhoto, FramePlus, Polaroid } from './Polaroid';

/** What people read and hear: "Coffee photo 1". */
export type PileName = 'Coffee' | 'Activities';
/** A place in the pile: a photo, or on your own page an empty black frame. */
export type PileFrame = { key: string; photo: PagePhoto | null };

/** One photo's way, and how much of it is behind it: of its place, and in a straight line of its paper. */
function usePhoto(rank: number) {
  const way = useSharedValue(atRest(rank));
  const moved = useSharedValue(1);
  const faded = useSharedValue(1);
  return useMemo(() => ({ way, moved, faded }), [way, moved, faded]);
}

/** Which one is in front, for both the small pile and the opened one, and where each photo is. */
export function usePile(count: number) {
  // Not known yet: nothing moves by itself.
  const reduced = useReduceMotion() !== false;
  // What is read out and what a tap opens. The shared values are what is drawn.
  const [at, setAt] = useState(0);
  const front = useSharedValue(0);
  /** The one in front is on its way out. */
  const leaving = useSharedValue(false);
  const held = useSharedValue(false);
  const still = useSharedValue(reduced);
  const many = useSharedValue(count);
  const [first, second, third] = [usePhoto(0), usePhoto(1), usePhoto(2)];
  const photos = useMemo(() => [first, second, third] as const, [first, second, third]);

  /** Everything in its place at once, with this one in front. */
  const lay = useCallback(
    (inFront: number, of: number) => {
      'worklet';
      leaving.set(false);
      front.set(inFront);
      for (let i = 0; i < of; i += 1) {
        const { way, moved, faded } = photos[i]!;
        moved.set(1);
        faded.set(1);
        way.set(atRest(rankOf(i, inFront, of)));
      }
    },
    [front, leaving, photos],
  );
  useEffect(() => {
    still.set(reduced);
  }, [still, reduced]);
  useEffect(() => {
    many.set(count);
    lay(count ? at % count : 0, count);
    // A photo was added or removed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  /** Sends one photo on, from wherever it is. The others go on as they were. */
  const send = useCallback(
    (which: number, to: Place, paper: number, ms: number, done?: AnimationCallback) => {
      'worklet';
      const { way, moved, faded } = photos[which]!;
      way.set(goingTo(way.get(), moved.get(), faded.get(), to, paper));
      moved.set(0);
      faded.set(0);
      moved.set(timeTo(1, ms, easing.out, 0, done));
      faded.set(timeTo(1, FORWARD_MS, easing.linear));
    },
    [photos],
  );

  /**
   * The one on its way out is out: it is behind the others now and glides to its place there. A new touch
   * does not wait for that: it takes hold of the next one while this one still glides.
   */
  const finish = useCallback(() => {
    'worklet';
    if (!leaving.get()) return;
    leaving.set(false);
    const was = front.get();
    const last = many.get() - 1;
    front.set(nextFront(was, many.get()));
    send(was, spot(last), shadeAt(last), FORWARD_MS);
  }, [front, leaving, many, send]);

  const show = useCallback(
    (next: number) => {
      'worklet';
      scheduleOnRN(setAt, next);
    },
    [setAt],
  );

  /** The one in front goes to the back, out to this side. */
  const goOn = useCallback(
    (side: -1 | 1) => {
      'worklet';
      finish();
      const now = front.get();
      const of = many.get();
      show(nextFront(now, of));
      if (still.get()) {
        lay(nextFront(now, of), of);
        return;
      }
      leaving.set(true);
      for (let rank = 1; rank < of; rank += 1)
        send((now + rank) % of, spot(rank - 1), shadeAt(rank - 1), FORWARD_MS);
      send(now, outTo(side), 0, OUT_MS, (done) => {
        'worklet';
        if (done) finish();
      });
    },
    [finish, front, lay, leaving, many, send, show, still],
  );

  /** The finger has the front one, this far to the side of where it came down. */
  const hold = useCallback(
    (dx: number) => {
      'worklet';
      const { way, moved, faded } = photos[front.get()]!;
      held.set(true);
      moved.set(1);
      faded.set(1);
      way.set(inHand(dx));
    },
    [front, held, photos],
  );

  /** Back on its spring. */
  const settle = useCallback(() => {
    'worklet';
    if (!held.get()) return;
    held.set(false);
    const { way, moved } = photos[front.get()]!;
    way.set(goingTo(way.get(), 1, 1, spot(0), 0));
    moved.set(0);
    moved.set(settleTo(1, 'snap', still.get()));
  }, [front, held, photos, still]);

  /** The finger lets go: round it goes, or back. One photo always springs back. */
  const letGo = useCallback(
    (dx: number, velocityX: number, enough: number) => {
      'worklet';
      if (many.get() < 2 || !goesRound(dx, velocityX, enough, FLICK_SPEED)) return settle();
      held.set(false);
      goOn(dx < 0 ? -1 : 1);
    },
    [goOn, held, many, settle],
  );

  /** For a screen reader or a keyboard: another photo comes to the front, with nothing to follow. */
  const step = useCallback(
    (by: 1 | -1) => {
      const next = (at + by + count) % Math.max(1, count);
      lay(next, count);
      setAt(next);
    },
    [at, count, lay],
  );

  return {
    count,
    /** The phone asks for less motion. */
    reduced,
    /** The one in front, from 0. */
    at: count ? at % count : 0,
    front,
    photos,
    finish,
    hold,
    letGo,
    /** Also after a swipe that was taken away, by a call for example: nothing stays hanging. */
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
  onDrawn,
}: {
  pile: Pile;
  frames: PileFrame[];
  name: PileName;
  side: 1 | -1;
  /** Of one frame. */
  width: number;
  /** 0 on the page, 1 opened, and on its way in between. */
  opened: SharedValue<number>;
  /** The photo of this frame is on the screen. */
  onDrawn?: (key: string) => void;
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
      onDrawn={onDrawn}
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
  onDrawn,
}: {
  at: number;
  pile: Pile;
  frame: PileFrame;
  words: string;
  side: 1 | -1;
  width: number;
  opened: SharedValue<number>;
  onDrawn?: (key: string) => void;
}) {
  const { count, front } = pile;
  const { way, moved, faded } = pile.photos[at]!;
  // It names every value it reads, so it runs again when one changes. Inside a function that the styles
  // call, Reanimated does not see them, and the photo stands still until the page is drawn again.
  const on = useDerivedValue(() => placeOn(way.get(), moved.get()));
  const place = useAnimatedStyle(() => {
    const { x, y, turn } = lies(on.get(), { side, width, opened: opened.get() });
    return { transform: [{ translateX: x }, { translateY: y }, { rotate: `${turn}deg` }] };
  });
  // By itself: it changes once in a move, and the places change every frame.
  const depth = useAnimatedStyle(() => ({ zIndex: count - rankOf(at, front.get(), count) }));
  const shade = useAnimatedStyle(() => ({ opacity: paperOn(way.get(), faded.get()) }));
  const label = useAnimatedStyle(() => ({ opacity: on.get()[0] }));
  const { height } = polaroid(width);
  return (
    <Animated.View
      style={[styles.card, { width, marginLeft: -width / 2, marginTop: -height / 2 }, depth, place]}
      testID={`pile-card-${frame.key}`}
    >
      <Polaroid
        turned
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
        {frame.photo ? (
          <FramePhoto photo={frame.photo} words={words} onDrawn={() => onDrawn?.(frame.key)} />
        ) : (
          <FramePlus />
        )}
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
  /** While it is open there is nothing here. */
  hidden: boolean;
  onOpen: (from: PileSpot) => void;
  /** A black frame in front was tapped. */
  onAdd?: () => void;
}) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const closed = useSharedValue(0);
  const { finish, hold, letGo, settle } = pile;
  const touched = useSharedValue(0);
  // Made once: Gesture Handler sends a new config to the phone each time it changes.
  const config = useMemo(
    () => ({
      testID: `pile-pan-${name}`,
      activeOffsetX: [-8, 8] as [number, number],
      // Up and down is the page's own scroll.
      failOffsetY: [-8, 8] as [number, number],
      onBegin: (event: { absoluteX: number }) => {
        'worklet';
        finish();
        touched.set(event.absoluteX);
      },
      // From where the finger came down: the translation leaves out what it went before the swipe began.
      onUpdate: (event: { absoluteX: number }) => {
        'worklet';
        hold(event.absoluteX - touched.get());
      },
      onDeactivate: (event: { absoluteX: number; velocityX: number }) => {
        'worklet';
        letGo(event.absoluteX - touched.get(), event.velocityX, SWIPE.small);
      },
      onFinalize: () => {
        'worklet';
        settle();
      },
    }),
    [finish, hold, letGo, name, settle, touched],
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
