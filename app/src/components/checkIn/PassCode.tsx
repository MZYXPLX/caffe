// The code a barista scans, shared by Show my card (9.1) and the reward's code (8d):
// a QR code that renews with each 30-second window.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { fadeTo } from '../../lib/motion';
import { QrCode } from '../ui';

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
