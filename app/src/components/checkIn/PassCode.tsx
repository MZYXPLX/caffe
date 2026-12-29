// The code a barista scans, shared by Show my card (9.1) and the reward's code (8d):
// a QR code that renews with each 30-second window, and the same code once it has expired.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { BRIGHT_LINE } from '../../lib/brightness';
import { fadeTo } from '../../lib/motion';
import { colors, ICON_STROKE, space } from '../../theme';
import { PressableScale, QrCode, Text } from '../ui';

export const QR_SIZE = 240;

/**
 * The QR code for this window. A new window cross-fades the new code over the old one, fast:
 * the old one stays underneath until the new one covers it (canvas Motion, "Pass timer").
 * `name` starts the test ids: "pass" gives pass-code, pass-code-top and pass-qr.
 */
export function ChangingCode({
  codeFor,
  window,
  size = QR_SIZE,
  name = 'pass',
  label,
}: {
  codeFor: (window: number) => string;
  window: number;
  size?: number;
  name?: string;
  /** What a screen reader says the code is. */
  label?: string;
}) {
  const [layers, setLayers] = useState({ top: window, under: window });
  const fade = useSharedValue(1);
  // A new window: keep the old code underneath and fade the new one in over it.
  if (layers.top !== window) setLayers({ top: window, under: layers.top });

  useEffect(() => {
    if (layers.top === layers.under) return;
    fade.set(0);
    fade.set(fadeTo(1));
  }, [layers, fade]);
  const look = useAnimatedStyle(() => ({ opacity: fade.value }));

  return (
    <View style={{ width: size, height: size }} testID={`${name}-code`}>
      {layers.under !== layers.top ? (
        <View
          style={StyleSheet.absoluteFill}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <QrCode value={codeFor(layers.under)} size={size} />
        </View>
      ) : null}
      <Animated.View style={look} testID={`${name}-code-top`}>
        <QrCode
          value={codeFor(layers.top)}
          size={size}
          accessibilityLabel={label}
          testID={`${name}-qr`}
        />
      </Animated.View>
    </View>
  );
}

/**
 * "Screen brightness is turned up while this code is showing." (canvas 7a), only while it is
 * true: when the phone will not let the app brighten the screen, there is no line.
 */
export function BrightLine({ bright }: { bright: boolean }) {
  if (!bright) return null;
  return (
    <Text variant="label" color="textMuted" style={styles.centred} testID="bright-line">
      {BRIGHT_LINE}
    </Text>
  );
}

/** A reward's or a friend's code once it has expired: dimmed, with a tap to show a new one. */
export function ExpiredCode({
  value,
  onRenew,
  name = 'pass',
  testID = 'expired-code',
}: {
  value: string;
  onRenew: () => void;
  name?: string;
  testID?: string;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="This code has expired. Show a new code"
      onPress={onRenew}
      style={styles.qr}
      testID={testID}
    >
      <QrCode value={value} size={QR_SIZE} expired testID={`${name}-qr`} />
      <View style={styles.expiredNote} accessibilityElementsHidden>
        <AlertMark />
        <Text weight="semibold" style={styles.centred}>
          This code has expired.
        </Text>
        <Text variant="small" style={styles.centred}>
          Tap to show a new one.
        </Text>
      </View>
    </PressableScale>
  );
}

/** The danger circle over an expired code (canvas 7c). */
function AlertMark() {
  return (
    <Svg
      width={28}
      height={28}
      viewBox="0 0 24 24"
      fill="none"
      stroke={colors.danger}
      strokeWidth={ICON_STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 7.5v5M12 16.5h.01" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  qr: {
    width: QR_SIZE,
    height: QR_SIZE,
  },
  expiredNote: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: space[6],
  },
  centred: {
    textAlign: 'center',
  },
});
