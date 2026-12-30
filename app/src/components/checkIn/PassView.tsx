// "Show my card" (9.1): the code the barista scans, in a pink frame that points at the café on its
// street, the time left on it and how far the reward is. The same once the code ran out (9.2) and
// without internet (18.5). The code's text comes from the data layer; this screen only shows it and
// keeps time.
import { WifiOff, X } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { PixelRatio, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CheckInPass } from '../../data';
import { useBrightScreen } from '../../lib/brightness';
import { CODE_WINDOW_SECONDS, msLeftInWindow, windowFractionLeft } from '../../lib/checkIn';
import { useNoInternet } from '../../lib/connection';
import { easing, timeTo } from '../../lib/motion';
import { codeNow } from '../../lib/serverClock';
import { useSecondsLeft, type PassWindow } from '../../lib/usePassWindow';
import { colors, screenGutter, space, tapTarget } from '../../theme';
import { CafeOnGround } from '../cafe/CafeHero';
import { LotStreets } from '../explore/EmptyLot';
import { ScreenScroll } from '../ScreenScroll';
import { Button, formatSeconds, Icon, PressableScale, PunchCups, QrCode, Text } from '../ui';
import { CardCount, rewardLine } from './CardCount';
import { passFrame as frame } from './frame';
import { useLargeText } from '../ui/textScale';
import { ChangingCode } from './PassCode';

/** The board draws its street 1.35 times the map's size, on a phone 390 wide; smaller under large text and on a short phone. */
const STREET = { scale: 1.35 / 390, icon: 96, ground: 88 / 112, underLarge: 0.65, short: 0.55 };
/** The words over the dimmed code have the tile's room; the line over the frame says it at full size. */
const ON_CODE_MAX = 1.4;

/** How large the frame is on a screen this wide. */
export const passFrameSize = (width: number) =>
  Math.min(frame.size, width - 2 * screenGutter(width));

/** The page around the code: also its outline's, so that nothing moves when the code comes. */
export function PassPage({
  testID,
  under,
  behind,
  onClose,
  children,
}: {
  testID: string;
  /** The line under the title. */
  under: ReactNode;
  /** What stands behind everything. */
  behind?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View testID={testID} style={styles.screen}>
      <ScreenScroll
        bounces={false}
        contentContainerStyle={[
          styles.page,
          { paddingTop: insets.top, paddingBottom: insets.bottom + space[6] },
        ]}
      >
        {behind}
        <View style={styles.top}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Close the code"
            onPress={onClose}
            style={[styles.close, useLargeText() ? styles.closeLarge : null]}
            testID="pass-close"
          >
            <Icon icon={X} />
          </PressableScale>
          <View style={styles.heading}>
            <Text variant="code" accessibilityRole="header" style={styles.centred}>
              Show this to the barista
            </Text>
            {under}
          </View>
        </View>
        {children}
      </ScreenScroll>
    </View>
  );
}

export function PassView({
  pass,
  clock,
  onClose,
}: {
  pass: CheckInPass;
  clock: PassWindow;
  onClose: () => void;
}) {
  const { expired } = clock;
  const { width, height } = useWindowDimensions();
  const pad = { paddingHorizontal: screenGutter(width) };
  /** With large text or on a short phone the café is smaller, so that the card under it stays in view. */
  const large = useLargeText();
  const size = height < frame.room ? STREET.short : large ? STREET.underLarge : 1;
  // Brighter while a live code shows; back as it expires, closes or the app goes away.
  useBrightScreen(!expired);
  const { cafe, card } = pass;
  /** Where the café stands: right under the frame, wherever the words above put that. */
  const [streetTop, setStreetTop] = useState<number | null>(null);

  return (
    <PassPage
      testID={expired ? 'check-in-expired' : 'check-in-pass'}
      onClose={onClose}
      under={<Under pass={pass} />}
      behind={
        streetTop === null ? null : (
          <PassStreet cafe={cafe} pink={card !== null} top={streetTop} width={width} size={size} />
        )
      }
    >
      <PassTimer clock={clock} width={passFrameSize(width)} />
      <PassFrame codeFor={pass.codeFor} clock={clock} size={passFrameSize(width)} />
      <View
        style={[styles.street, { minHeight: frame.street * size }]}
        onLayout={(event) => setStreetTop(event.nativeEvent.layout.y)}
        pointerEvents="none"
        testID="pass-ground"
      />
      <View style={[styles.bottom, pad]}>
        {expired ? (
          <Button label="Show a new code" onPress={clock.renew} testID="show-new-code" />
        ) : (
          <Reward pass={pass} />
        )}
      </View>
    </PassPage>
  );
}

/** Whose card it is; without internet, that the code works all the same (18.5). */
function Under({ pass: { cafe, card } }: { pass: CheckInPass }) {
  const offline = useNoInternet();
  if (offline) {
    return (
      <View
        style={styles.offline}
        accessible
        accessibilityLiveRegion="polite"
        testID="pass-offline"
      >
        <Icon icon={WifiOff} size="detail" />
        <Text style={styles.shrink}>No connection. This still works.</Text>
      </View>
    );
  }
  return (
    <Text style={styles.centred} testID="pass-whose">
      {!cafe
        ? 'It works at every café with a punch card'
        : card
          ? `Your ${cafe.name} card`
          : cafe.name}
    </Text>
  );
}

/** The café on its street at night. Decorative: the words say everything. */
export function PassStreet({
  cafe,
  pink,
  top,
  width,
  size,
  rewardReady = false,
}: {
  cafe: CheckInPass['cafe'];
  pink: boolean;
  top: number;
  width: number;
  /** How large the café is against the board's. */
  size: number;
  /** A reward waits here: its star (10.5). */
  rewardReady?: boolean;
}) {
  const [height, setHeight] = useState(0);
  const scale = width * STREET.scale * size;
  const icon = STREET.icon * scale;
  // Clear of the frame's point.
  const under = top + frame.pointOut;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
      onLayout={(event) => setHeight(Math.round(event.nativeEvent.layout.height))}
      testID="pass-street"
    >
      {height > 0 ? (
        <LotStreets
          width={width}
          height={height}
          lotY={Math.round(under + STREET.ground * icon)}
          scale={scale}
          quiet
        />
      ) : null}
      {cafe ? (
        <CafeOnGround
          cafe={cafe}
          tone={pink ? 'pink' : 'white'}
          closed={false}
          light
          rewardReady={rewardReady}
          icon={{ width: icon, left: (width - icon) / 2, top: under }}
        />
      ) : null}
    </View>
  );
}

/** The code on its white tile in the pink frame, whose point leads to the café under it. */
export function PassFrame({
  codeFor,
  clock,
  size,
  name = 'pass',
  label = 'Your card code',
  kept = 'Nothing was added to your card.',
}: {
  codeFor: CheckInPass['codeFor'];
  clock: PassWindow;
  size: number;
  /** Starts the test ids: also a reward's code stands in this frame (10.5). */
  name?: string;
  /** What a screen reader says the code is. */
  label?: string;
  /** Said over a code that ran out. */
  kept?: string;
}) {
  const { window, expired } = clock;
  // The code itself, and the 16 of white that QrCode draws around it.
  const code = Math.round((size * frame.code) / frame.size) + 2 * space[4];
  return (
    <View style={[styles.frame, { width: size, height: size }]}>
      <View style={styles.point} />
      <View style={styles.tile}>
        {expired ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="This code ran out. Show a new code"
            onPress={clock.renew}
            style={styles.ranOut}
            testID="expired-code"
          >
            <QrCode
              value={codeFor(window)}
              size={code}
              expired
              accessibilityLabel="A code that ran out"
              testID={`${name}-qr`}
            />
            <View style={styles.ranOutWords} accessibilityElementsHidden>
              <Text
                variant="code"
                color="onNeon"
                style={styles.centred}
                maxFontSizeMultiplier={ON_CODE_MAX}
              >
                This code ran out
              </Text>
              <Text
                variant="small"
                color="onNeon"
                style={styles.centred}
                maxFontSizeMultiplier={ON_CODE_MAX}
              >
                {kept}
              </Text>
            </View>
          </PressableScale>
        ) : (
          <ChangingCode codeFor={codeFor} window={window} size={code} name={name} label={label} />
        )}
      </View>
    </View>
  );
}

/** The countdown on its own: the code and the page around it stay as they are each second. */
export function PassTimer({ clock, width }: { clock: PassWindow; width: number }) {
  const { window, expired, run } = clock;
  const counted = useSecondsLeft(clock);
  const left = expired ? 0 : Math.min(CODE_WINDOW_SECONDS, Math.max(0, counted));
  // The pink bar runs down with the clock: linear, on the UI thread. It is information, so it
  // runs even when the phone asks for less motion.
  const [opened] = useState(() => windowFractionLeft(codeNow()));
  const progress = useSharedValue(opened);
  useEffect(() => {
    if (expired) {
      cancelAnimation(progress);
      progress.set(0);
      return;
    }
    const now = codeNow();
    progress.set(windowFractionLeft(now));
    progress.set(timeTo(0, msLeftInWindow(now), easing.linear));
    return () => cancelAnimation(progress);
  }, [window, run, expired, progress]);
  const bar = width - 2 * frame.timerInset;
  return (
    <View
      style={[styles.timer, { width: bar }]}
      accessible
      accessibilityRole="timer"
      accessibilityLabel={expired ? RAN_OUT : `New code in ${Math.round(left)} seconds`}
      testID="pass-timer"
    >
      <View style={styles.timerRow}>
        <Text variant="small" color="textMuted">
          {expired ? RAN_OUT : 'New code in'}
        </Text>
        <Text variant="small" weight="semibold" color="pink" tabular>
          {formatSeconds(left)}
        </Text>
      </View>
      <View style={styles.track}>
        {expired ? null : <TimerFill progress={progress} width={bar} />}
      </View>
    </View>
  );
}
const RAN_OUT = 'This code ran out';

/** The bar's fill, slid left by whole pixels: a frame that would move it by less draws nothing. */
function TimerFill({ progress, width }: { progress: SharedValue<number>; width: number }) {
  const pixel = PixelRatio.get();
  const left = useDerivedValue(() => Math.round((progress.value - 1) * width * pixel) / pixel);
  const look = useAnimatedStyle(() => ({ transform: [{ translateX: left.value }] }));
  return <Animated.View testID="pass-timer-fill" style={[styles.fill, look]} />;
}

/** The card here and how far its reward is; at a café they have no card at yet, what starts one. */
function Reward({ pass: { cafe, card } }: { pass: CheckInPass }) {
  if (!cafe) return null;
  if (!card) {
    return (
      <Text weight="semibold" style={styles.centred} testID="pass-adds">
        {`Your first drink starts your ${cafe.shortName} card`}
      </Text>
    );
  }
  const { punches, slots } = card;
  return (
    <View
      style={styles.reward}
      accessible
      accessibilityLabel={`${punches} of ${slots} punches, ${rewardLine(punches, slots)}`}
      testID="pass-adds"
    >
      <PunchCups have={punches} total={slots} tile={48} />
      <CardCount punches={punches} slots={slots} />
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  page: {
    flexGrow: 1,
    alignItems: 'center',
    overflow: 'hidden',
  },
  top: {
    alignSelf: 'stretch',
    minHeight: 70,
  },
  close: {
    position: 'absolute',
    left: space[2],
    top: 0,
    zIndex: 1,
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Clear of the title, which fills its line then.
  closeLarge: {
    left: 0,
  },
  heading: {
    marginTop: 10,
    marginHorizontal: space[10],
    gap: 2,
  },
  centred: {
    textAlign: 'center',
  },
  shrink: {
    flexShrink: 1,
  },
  offline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
  },
  timer: {
    marginTop: space[3],
    gap: 6,
  },
  timerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: space[2],
  },
  track: {
    height: frame.timerBar,
    borderRadius: frame.timerBar / 2,
    backgroundColor: colors.line,
    overflow: 'hidden',
  },
  fill: {
    width: '100%',
    height: '100%',
    borderRadius: frame.timerBar / 2,
    backgroundColor: colors.pink,
  },
  frame: {
    marginTop: space[2],
    borderRadius: frame.radius,
    backgroundColor: colors.pink,
  },
  point: {
    position: 'absolute',
    bottom: -frame.pointOut,
    left: '50%',
    marginLeft: -frame.point / 2,
    width: frame.point,
    height: frame.point,
    borderBottomRightRadius: 6,
    backgroundColor: colors.pink,
    transform: [{ rotate: '45deg' }],
  },
  tile: {
    flex: 1,
    margin: frame.border,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: frame.tileRadius,
    backgroundColor: colors.qrLight,
  },
  ranOut: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ranOutWords: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: space[6],
  },
  street: {
    alignSelf: 'stretch',
    flexGrow: 1,
  },
  bottom: {
    alignSelf: 'stretch',
  },
  reward: {
    gap: space[3],
  },
});
