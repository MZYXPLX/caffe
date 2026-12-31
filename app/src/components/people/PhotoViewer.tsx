// A photo of a pile, opened (7.34): it grows out of its pile and lies straight, the others a little
// behind it. A swipe to the side shows the next one; down, a tap outside, Close or the way back puts it
// back in its pile.
import { Flag, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type AccessibilityActionEvent,
} from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { easing, settleTo, timeTo } from '../../lib/motion';
import { PULL_CLOSES, SWIPE } from '../../lib/photoPile';
import {
  colors,
  duration,
  FLICK_SPEED,
  polaroid,
  screenGutter,
  space,
  tapTarget,
} from '../../theme';
import { PageModal } from '../PageModal';
import { SampleDataBandInModal, useSpaceAbove } from '../SampleDataFrame';
import { Icon, Text } from '../ui';
import {
  PileCards,
  TURNS,
  turned,
  type Pile,
  type PileFrame,
  type PileName,
  type PileSpot,
} from './PolaroidPile';
import { TopIcon } from './parts';

/** Room over the photo for Close and under it for the line, with their gaps. */
const OVER = 76;
const UNDER = 78;
/** The page behind it is nearly black. */
const DIM = 0.94;
/** The longest that the photos are waited for before it opens, in ms. They are in memory, so two frames do. */
const WAIT = 150;

export function PhotoViewer({
  pile,
  frames,
  name,
  side,
  from,
  onCovers,
  onClosed,
  onReport,
  onAdd,
}: {
  pile: Pile;
  frames: PileFrame[];
  name: PileName;
  side: 1 | -1;
  /** Where the small pile is. */
  from: PileSpot;
  /** Its photos lie over the small pile, which can go. False just before it leaves: the pile is back. */
  onCovers: (covers: boolean) => void;
  /** It is back in its pile. */
  onClosed: () => void;
  /** On somebody else's page only. */
  onReport?: (photoId: string) => void;
  onAdd?: () => void;
}) {
  const { reduced, finish, hold, letGo, settle } = pile;
  const insets = useSafeAreaInsets();
  // This window starts at the top of the phone, also with the "Sample data" band.
  const top = useSpaceAbove() + insets.top;
  const screen = useWindowDimensions();
  const gutter = screenGutter(screen.width);
  const room = screen.height - top - insets.bottom - OVER - UNDER;
  const width = Math.round(Math.min(screen.width * 0.815, room / 1.205, 520));
  const { height } = polaroid(width);
  const middle = {
    x: screen.width / 2,
    // In the middle of the screen, unless Close would then stand under the clock.
    y: Math.max(screen.height / 2, top + OVER + height / 2),
  };

  const opened = useSharedValue(reduced ? 1 : 0);
  /** How dark the page behind it is, in a straight line. */
  const dark = useSharedValue(reduced ? 1 : 0);
  /** How far down a finger has it, and how much smaller that makes it. */
  const pull = useSharedValue(0);
  const shrink = useSharedValue(0);
  // 1: this swipe goes to the side. -1: up or down.
  const across = useSharedValue<1 | -1>(1);
  const touched = useSharedValue({ x: 0, y: 0 });
  // A photo that is put on the screen is an empty box at first. The small pile stays until all are drawn.
  const [up, setUp] = useState(() => !frames.some((frame) => frame.photo?.uri));
  const drawn = useRef(new Set<string>());
  const onDrawn = (key: string) => {
    drawn.current.add(key);
    if (frames.every((frame) => !frame.photo?.uri || drawn.current.has(frame.key))) setUp(true);
  };
  useEffect(() => {
    if (!up) {
      const late = setTimeout(() => setUp(true), WAIT);
      return () => clearTimeout(late);
    }
    onCovers(true);
    if (reduced) return;
    opened.set(timeTo(1, duration.standard));
    dark.set(timeTo(1, duration.standard, easing.linear));
    // It opens once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [up]);

  // The small pile is drawn again before this one goes: both at once left a frame with neither.
  const back = useCallback(() => {
    onCovers(false);
    requestAnimationFrame(() => requestAnimationFrame(onClosed));
  }, [onCovers, onClosed]);
  /** From wherever it is, also while it is still opening: then it has less far to go, and takes less long. */
  const close = useCallback(() => {
    'worklet';
    if (reduced) return scheduleOnRN(back);
    const ms = duration.standard * opened.get();
    pull.set(timeTo(0, ms));
    shrink.set(timeTo(0, ms));
    dark.set(timeTo(0, ms, easing.linear));
    opened.set(
      timeTo(0, ms, easing.out, 0, (done) => {
        'worklet';
        if (done) scheduleOnRN(back);
      }),
    );
  }, [back, dark, opened, pull, reduced, shrink]);

  const config = useMemo(
    () => ({
      testID: 'viewer-pan',
      minDistance: 8,
      onBegin: (event: { absoluteX: number; absoluteY: number }) => {
        'worklet';
        finish();
        touched.set({ x: event.absoluteX, y: event.absoluteY });
      },
      // Which way it goes, for the whole swipe: from where the finger came down. The translation starts
      // again from 0 here, so it does not say yet, and it leaves out what the finger went before.
      onActivate: (event: { absoluteX: number; absoluteY: number }) => {
        'worklet';
        const { x, y } = touched.get();
        across.set(Math.abs(event.absoluteX - x) >= Math.abs(event.absoluteY - y) ? 1 : -1);
      },
      onUpdate: (event: { absoluteX: number; absoluteY: number }) => {
        'worklet';
        const { x, y } = touched.get();
        if (across.get() === 1) return hold(event.absoluteX - x);
        const down = Math.max(0, event.absoluteY - y);
        pull.set(down);
        shrink.set(Math.min(down / 1600, 0.12));
        dark.set(1 - Math.min(down / 500, 0.5));
      },
      onDeactivate: (event: {
        absoluteX: number;
        absoluteY: number;
        velocityX: number;
        velocityY: number;
      }) => {
        'worklet';
        const { x, y } = touched.get();
        if (across.get() === 1) return letGo(event.absoluteX - x, event.velocityX, SWIPE.opened);
        if (event.absoluteY - y > PULL_CLOSES || event.velocityY > FLICK_SPEED) return close();
        pull.set(settleTo(0, 'snap', reduced));
        shrink.set(settleTo(0, 'snap', reduced));
        dark.set(reduced ? 1 : timeTo(1, duration.standard, easing.linear));
      },
      onFinalize: () => {
        'worklet';
        settle();
      },
    }),
    [across, close, dark, finish, hold, letGo, pull, reduced, settle, shrink, touched],
  );
  const pan = usePanGesture(config);

  const dim = useAnimatedStyle(() => ({ opacity: DIM * dark.get() }));
  const around = useAnimatedStyle(() => ({ opacity: dark.get() }));
  const start = from.width / width;
  const grow = useAnimatedStyle(() => {
    const t = opened.get();
    return {
      transform: [
        { translateX: (from.x - middle.x) * (1 - t) },
        { translateY: (from.y - middle.y) * (1 - t) + pull.get() },
        { scale: start + (1 - start) * t - shrink.get() },
      ],
    };
  });

  const real = frames.filter((frame) => frame.photo).length;
  const front = frames[pile.at]?.photo ?? null;
  const count = front ? `${pile.at + 1} of ${real}` : 'No photo here yet';
  return (
    <PageModal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={close}
    >
      <GestureHandlerRootView style={styles.fill}>
        <View
          style={[styles.fill, up ? null : styles.waits]}
          accessibilityViewIsModal
          testID="photo-viewer"
        >
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim, dim]} />
          <Pressable
            // Close says it: once is enough.
            accessible={false}
            onPress={close}
            style={StyleSheet.absoluteFill}
            testID="viewer-outside"
          />
          <GestureDetector gesture={pan}>
            <Animated.View
              style={[
                styles.pile,
                { left: middle.x - width / 2, top: middle.y - height / 2, width, height },
                grow,
              ]}
              testID="viewer-print"
            >
              <Pressable
                accessibilityRole={front ? 'image' : 'button'}
                accessibilityLabel={
                  front
                    ? `${name} photo ${count}${front.uri ? '' : ', placeholder'}`
                    : 'Add a photo'
                }
                accessibilityActions={frames.length > 1 ? TURNS.slice(1) : undefined}
                onAccessibilityAction={(event: AccessibilityActionEvent) =>
                  turned(event, pile.step)
                }
                // A tap on a photo does nothing: it is open.
                onPress={front ? undefined : onAdd}
                style={styles.fill}
                testID="viewer-photo"
              >
                <PileCards
                  pile={pile}
                  frames={frames}
                  name={name}
                  side={side}
                  width={width}
                  opened={opened}
                  onDrawn={up ? undefined : onDrawn}
                />
              </Pressable>
            </Animated.View>
          </GestureDetector>
          <Animated.View
            style={[styles.close, { right: gutter - 4, top: middle.y - height / 2 - OVER }, around]}
          >
            <TopIcon icon={X} label="Close" onPress={close} testID="viewer-close" />
          </Animated.View>
          <Animated.View
            style={[
              styles.line,
              { left: gutter, right: gutter, top: middle.y + height / 2 + 30 },
              around,
            ]}
          >
            <Text
              tabular
              accessibilityLiveRegion="polite"
              style={styles.count}
              testID="viewer-count"
            >
              {count}
            </Text>
            {onReport && front ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Report this photo"
                onPress={() => onReport(front.id)}
                style={styles.report}
                testID="viewer-report"
              >
                <Icon icon={Flag} size="inline" />
                <Text weight="semibold">Report</Text>
              </Pressable>
            ) : null}
          </Animated.View>
          <SampleDataBandInModal />
        </View>
      </GestureHandlerRootView>
    </PageModal>
  );
}

const styles = StyleSheet.create({
  waits: { opacity: 0 },
  fill: { flex: 1 },
  dim: { backgroundColor: colors.bg },
  pile: { position: 'absolute' },
  close: { position: 'absolute' },
  line: {
    position: 'absolute',
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  count: { paddingLeft: space[2] },
  report: {
    minHeight: tapTarget.regular,
    paddingHorizontal: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
});
