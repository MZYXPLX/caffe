// A photo of a pile, opened (7.34): it grows out of its pile and lies straight, the others a little
// behind it. A swipe to the side shows the next one; down, a tap outside, Close or the way back puts it
// back in its pile.
import { Flag, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo } from 'react';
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

export function PhotoViewer({
  pile,
  frames,
  name,
  side,
  from,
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
  /** It is back in its pile. */
  onClosed: () => void;
  /** On somebody else's page only. */
  onReport?: (photoId: string) => void;
  onAdd?: () => void;
}) {
  const { reduced, move, finish, letGo, settle } = pile;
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
  const pull = useSharedValue(0);
  // 1: this swipe goes to the side. -1: up or down.
  const across = useSharedValue<1 | -1>(1);
  const touched = useSharedValue({ x: 0, y: 0 });
  useEffect(() => {
    if (!reduced) opened.set(timeTo(1, duration.standard));
    // It opens once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** From wherever it is, also while it is still opening. */
  const close = useCallback(() => {
    'worklet';
    if (reduced) return scheduleOnRN(onClosed);
    pull.set(timeTo(0, duration.standard));
    opened.set(
      timeTo(0, duration.standard, easing.out, 0, (done) => {
        'worklet';
        if (done) scheduleOnRN(onClosed);
      }),
    );
  }, [onClosed, opened, pull, reduced]);

  const { drag } = move;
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
      // again from 0 here, so it does not say yet.
      onActivate: (event: { absoluteX: number; absoluteY: number }) => {
        'worklet';
        const { x, y } = touched.get();
        across.set(Math.abs(event.absoluteX - x) >= Math.abs(event.absoluteY - y) ? 1 : -1);
      },
      onUpdate: (event: { translationX: number; translationY: number }) => {
        'worklet';
        if (across.get() === 1) drag.set(event.translationX);
        else pull.set(Math.max(0, event.translationY));
      },
      onDeactivate: (event: {
        translationX: number;
        translationY: number;
        velocityX: number;
        velocityY: number;
      }) => {
        'worklet';
        if (across.get() === 1) letGo(event.translationX, event.velocityX, SWIPE.opened);
        else if (event.translationY > PULL_CLOSES || event.velocityY > FLICK_SPEED) close();
        else pull.set(settleTo(0, 'snap', reduced));
      },
      onFinalize: () => {
        'worklet';
        settle();
      },
    }),
    [across, close, drag, finish, letGo, pull, reduced, settle, touched],
  );
  const pan = usePanGesture(config);

  const dim = useAnimatedStyle(() => ({
    opacity: DIM * opened.get() * (1 - Math.min(pull.get() / 500, 0.5)),
  }));
  const around = useAnimatedStyle(() => ({
    opacity: opened.get() * (1 - Math.min(pull.get() / 500, 0.5)),
  }));
  const start = from.width / width;
  const grow = useAnimatedStyle(() => {
    const t = opened.get();
    const near = 1 - Math.min(pull.get() / 1600, 0.12);
    return {
      transform: [
        { translateX: (from.x - middle.x) * (1 - t) },
        { translateY: (from.y - middle.y) * (1 - t) + pull.get() },
        { scale: (start + (1 - start) * t) * near },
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
        <View style={styles.fill} accessibilityViewIsModal testID="photo-viewer">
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
