import { create, type QRCodeErrorCorrectionLevel } from 'qrcode';
import { useMemo, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { colors, opacity, radii, space, timerBar } from '../../theme';
import { Text } from './Text';

/** QR modules for a string, row by row: true is a dark module. */
export function qrModules(value: string, level: QRCodeErrorCorrectionLevel = 'M'): boolean[][] {
  const { modules } = create(value, { errorCorrectionLevel: level });
  const size = modules.size;
  return Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (__, c) => Boolean(modules.get(r, c))),
  );
}

/** One SVG path for all dark modules, so a code draws as a single shape. */
function modulesPath(rows: boolean[][]): string {
  let d = '';
  rows.forEach((row, r) => {
    let c = 0;
    while (c < row.length) {
      if (!row[c]) {
        c += 1;
        continue;
      }
      const start = c;
      while (c < row.length && row[c]) c += 1;
      d += `M${start} ${r}h${c - start}v1h${start - c}z`;
    }
  });
  return d;
}

export type QrCodeProps = {
  /** The string to encode. */
  value: string;
  /** Overall width and height, including the white quiet zone. Default 240 (canvas QR). */
  size?: number;
  /** Fades the code to 12%, for an expired pass. */
  expired?: boolean;
  /** Read out by screen readers. */
  accessibilityLabel?: string;
  testID?: string;
};

/**
 * A QR code: dark modules in bg on a white tile with radius 16 and 16 padding (canvas QR).
 * White is kept so phone cameras and scanners read it.
 */
export function QrCode({
  value,
  size = 240,
  expired = false,
  accessibilityLabel,
  testID,
}: QrCodeProps) {
  const rows = useMemo(() => qrModules(value), [value]);
  const d = useMemo(() => modulesPath(rows), [rows]);
  const inner = size - space[4] * 2;
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? (expired ? 'Expired code' : 'Your personal code')}
      style={[styles.tile, { width: size, height: size, opacity: expired ? opacity.expired : 1 }]}
    >
      <Svg width={inner} height={inner} viewBox={`0 0 ${rows.length} ${rows.length}`}>
        <Path d={d} fill={colors.qrDark} />
      </Svg>
    </View>
  );
}

export type CodeTimerProps = {
  /** Seconds until a new code. */
  secondsLeft: number;
  /** Length of one code window. Default 30. */
  period?: number;
  /**
   * Drives the bar on the UI thread, from 1 (full) to 0, so it runs down smoothly between the
   * seconds. Without it the bar follows `secondsLeft`.
   */
  progress?: SharedValue<number>;
  /** Pink is the check-in pass's. 'text' is for any other code. */
  tone?: 'pink' | 'text';
  /** The words over a thinner bar, as under a friend's code (7.43). */
  slim?: boolean;
  /** The code has expired: an empty bar, "Expired" in danger and 0:00 (canvas 7c). */
  expired?: boolean;
  testID?: string;
};

/** "0:18" from 18 seconds. */
export function formatSeconds(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * The pink timer over your card's code: a 6px bar and "New code in 0:18" (canvas CheckInPass).
 * The bar moves by transform only, so `progress` runs on the UI thread.
 */
export function CodeTimer({
  secondsLeft,
  period = 30,
  progress,
  tone = 'pink',
  slim = false,
  expired = false,
  testID,
}: CodeTimerProps) {
  const left = expired ? 0 : Math.min(period, Math.max(0, secondsLeft));
  const fraction = period > 0 ? left / period : 0;
  const [width, setWidth] = useState(0);
  const fillId = testID ? `${testID}-fill` : undefined;
  return (
    <View style={[styles.timer, slim ? styles.slim : null]} testID={testID}>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Time until a new code"
        accessibilityValue={{ min: 0, max: period, now: Math.round(left) }}
        style={[styles.track, slim ? styles.slimTrack : null]}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {expired ? null : progress ? (
          <RunningFill progress={progress} width={width} tone={tone} testID={fillId} />
        ) : (
          <View
            testID={fillId}
            style={[styles.fill, { width: `${fraction * 100}%`, backgroundColor: colors[tone] }]}
          />
        )}
      </View>
      <View style={styles.timerRow}>
        <Text variant="small" color={expired ? 'danger' : 'textMuted'} tabular>
          {expired ? 'Expired' : 'New code in'}
        </Text>
        <Text variant="small" weight="semibold" tabular>
          {formatSeconds(left)}
        </Text>
      </View>
    </View>
  );
}

export type CheckInCodeProps = QrCodeProps & CodeTimerProps;

/** The QR code with its timer, as on the check-in pass. */
export function CheckInCode({ secondsLeft, period, testID, ...qr }: CheckInCodeProps) {
  return (
    <View style={styles.pass} testID={testID}>
      <QrCode {...qr} testID={testID ? `${testID}-qr` : undefined} />
      <CodeTimer
        secondsLeft={secondsLeft}
        period={period}
        testID={testID ? `${testID}-timer` : undefined}
      />
    </View>
  );
}

/**
 * The bar's fill, slid left as `progress` runs from 1 to 0. Transform only, on the UI thread, and by
 * whole pixels: a bar that takes 30 seconds moves about 20 of them a second, and a frame that would
 * move it by less draws nothing.
 */
function RunningFill({
  progress,
  width,
  tone,
  testID,
}: {
  progress: SharedValue<number>;
  width: number;
  tone: 'pink' | 'text';
  testID?: string;
}) {
  const pixel = PixelRatio.get();
  const left = useDerivedValue(() => Math.round((progress.value - 1) * width * pixel) / pixel);
  const look = useAnimatedStyle(() => ({
    // Hidden until the track is measured, so it never shows full by mistake.
    opacity: width > 0 ? 1 : 0,
    transform: [{ translateX: left.value }],
  }));
  const fill = [styles.fill, { width: '100%' as const, backgroundColor: colors[tone] }, look];
  return <Animated.View testID={testID} style={fill} />;
}

export const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.inner,
    backgroundColor: colors.qrLight,
  },
  pass: {
    alignItems: 'center',
    gap: 18,
    alignSelf: 'stretch',
  },
  timer: {
    alignSelf: 'stretch',
    gap: space[2],
  },
  track: {
    height: timerBar.height,
    borderRadius: timerBar.radius,
    backgroundColor: colors.surfaceInner,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: timerBar.radius,
  },
  slim: { flexDirection: 'column-reverse', gap: 6 },
  slimTrack: { height: 4, borderRadius: 2, backgroundColor: colors.line },
  timerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: space[2],
  },
});
