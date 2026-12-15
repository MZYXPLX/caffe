import { StyleSheet, View } from 'react-native';

import { initials } from '../../lib/staffCopy';
import { borderWidth, circle, colors } from '../../theme';
import { Text } from '../ui';

const WORDS = { 32: 'label', 44: 'body', 56: 'topBar' } as const;

/**
 * Initials in a circle: 44 in the name list, 56 over the PIN pad and for a scanned customer, 32
 * on the scanner's "on shift" line.
 */
export function InitialsCircle({ name, size }: { name: string; size: keyof typeof WORDS }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.circle, { width: size, height: size, borderRadius: circle(size) }]}
    >
      {/* The name is beside it, so these stay at one size rather than outgrow the circle. */}
      <Text variant={WORDS[size]} weight="semibold" maxFontSizeMultiplier={1.2}>
        {initials(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceInner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
});
