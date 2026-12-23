import {
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors, radii } from '../../theme';

/**
 * Stands in for one thing a kept copy cannot say (places left, whether a reward waits) until the
 * server has: a still grey block as large as the thing, so nothing moves when it comes. It says
 * nothing to a screen reader.
 */
export function NotYet({
  width,
  height,
  style,
}: {
  width: DimensionValue;
  height: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      testID="not-yet"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.block, { width, height }, style]}
    />
  );
}

const styles = StyleSheet.create({
  block: { maxWidth: '100%', borderRadius: radii.chip, backgroundColor: colors.surfaceInner },
});
