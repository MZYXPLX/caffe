import { StyleSheet, View } from 'react-native';

import { initials } from '../../lib/staffCopy';
import { borderWidth, circle, colors } from '../../theme';
import { Text } from '../ui';

/** A staff member's initials in a circle: 44 in the name list, 56 over the PIN pad. */
export function InitialsCircle({ name, size }: { name: string; size: 44 | 56 }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.circle, { width: size, height: size, borderRadius: circle(size) }]}
    >
      {/* The name is beside it, so these stay at one size rather than outgrow the circle. */}
      <Text variant={size === 56 ? 'topBar' : 'body'} weight="semibold" maxFontSizeMultiplier={1.2}>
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
