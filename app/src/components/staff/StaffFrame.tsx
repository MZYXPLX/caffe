import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radii, tapTarget } from '../../theme';
import { Icon, StaffBand } from '../ui';
import { focusRingStyle, useFocusRing } from '../ui/focus';

export type StaffFrameProps = {
  cafeName: string;
  /** Every touch on the screen, for the idle lock. */
  onActivity: () => void;
  /** The band's button: staff settings, or close. */
  trailing?: ReactNode;
  /** A dialog over the whole screen, band included. Hides the rest from screen readers. */
  overlay?: ReactNode;
  children: ReactNode;
};

/** A shift screen in staff mode: the orange band, then the screen's own content. No tab bar. */
export function StaffFrame({ cafeName, onActivity, trailing, overlay, children }: StaffFrameProps) {
  return (
    <View style={styles.screen} onTouchStart={onActivity} testID="counter">
      <View
        style={styles.screen}
        accessibilityElementsHidden={Boolean(overlay)}
        importantForAccessibility={overlay ? 'no-hide-descendants' : 'auto'}
      >
        <StaffBand cafeName={cafeName} trailing={trailing} testID="counter-band" />
        {children}
      </View>
      {overlay}
    </View>
  );
}

/** An icon button at the right end of the staff band, 56 square. */
export function BandButton({
  icon,
  label,
  onPress,
  disabled = false,
  testID,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}) {
  const { focused, focusHandlers } = useFocusRing();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      {...focusHandlers}
      style={[styles.bandButton, focused ? focusRingStyle() : null]}
    >
      <Icon icon={icon} color="onAction" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  bandButton: {
    width: tapTarget.staff,
    height: tapTarget.staff,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
  },
});
