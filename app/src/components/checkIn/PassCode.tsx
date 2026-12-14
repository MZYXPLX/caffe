// The code a barista scans, shared by the check-in pass (canvas 7a, 7c) and the redeem code (8d):
// a QR code that renews with each 30-second window, and the same code once it has expired.
import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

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
  name = 'pass',
}: {
  codeFor: (window: number) => string;
  window: number;
  name?: string;
}) {
  const [layers, setLayers] = useState({ top: window, under: window });
  const [fade] = useState(() => new Animated.Value(1));
  // A new window: keep the old code underneath and fade the new one in over it.
  if (layers.top !== window) setLayers({ top: window, under: layers.top });

  useEffect(() => {
    if (layers.top === layers.under) return;
    fade.setValue(0);
    const fading = fadeTo(fade, 1);
    fading.start();
    return () => fading.stop();
  }, [layers, fade]);

  return (
    <View style={styles.qr} testID={`${name}-code`}>
      {layers.under !== layers.top ? (
        <View
          style={StyleSheet.absoluteFill}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <QrCode value={codeFor(layers.under)} size={QR_SIZE} />
        </View>
      ) : null}
      <Animated.View style={{ opacity: fade }} testID={`${name}-code-top`}>
        <QrCode value={codeFor(layers.top)} size={QR_SIZE} testID={`${name}-qr`} />
      </Animated.View>
    </View>
  );
}

/** The code once it has expired (canvas 7c): dimmed, with a tap to show a new one. */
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
