import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { springConfig } from '../../lib/motion';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { borderWidth, circle, colors, radii, space, tapTarget } from '../../theme';
import { Text } from './Text';

const TRACK = { width: 48, height: 28, padding: 3 } as const;
const KNOB = 20;
/** From one side of the track to the other. */
const TRAVEL = TRACK.width - 2 * (TRACK.padding + borderWidth.hairline) - KNOB;

export type ToggleRowProps = {
  label: string;
  help?: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  /** Draws a line under the row, for rows stacked in one card. */
  divider?: boolean;
  testID?: string;
};

/** A settings row with a switch on the right, as on the canvas Profile screen. */
export function ToggleRow({
  label,
  help,
  value,
  onValueChange,
  disabled = false,
  divider = false,
  testID,
}: ToggleRowProps) {
  // The knob slides across and the track changes colour on the way (canvas Motion, "Toggle").
  const still = useReduceMotion() !== false;
  const on = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    const to = value ? 1 : 0;
    on.set(still ? to : withSpring(to, springConfig('snap')));
  }, [value, still, on]);
  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.value, [0, 1], [colors.surfaceInner, colors.text]),
    borderColor: interpolateColor(on.value, [0, 1], [colors.line, colors.text]),
  }));
  const knob = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.value, [0, 1], [colors.textMuted, colors.bg]),
    transform: [{ translateX: on.value * TRAVEL }],
  }));

  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={help}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={[styles.row, divider ? styles.divider : null]}
    >
      <View style={styles.text}>
        <Text>{label}</Text>
        {help ? (
          <Text variant="small" color="textMuted">
            {help}
          </Text>
        ) : null}
      </View>
      <View style={styles.hit} importantForAccessibility="no-hide-descendants">
        <Animated.View
          style={[
            styles.track,
            {
              opacity: disabled ? 0.4 : 1,
            },
            track,
          ]}
        >
          <Animated.View style={[styles.knob, knob]} />
        </Animated.View>
      </View>
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: 64,
    paddingVertical: space[2],
  },
  divider: {
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
  text: {
    flex: 1,
  },
  hit: {
    width: 56,
    height: tapTarget.regular,
    // The switch itself ends where the line does.
    marginRight: -space[1],
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: {
    width: TRACK.width,
    height: TRACK.height,
    padding: TRACK.padding,
    borderRadius: radii.toggle,
    borderWidth: borderWidth.hairline,
    flexDirection: 'row',
  },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: circle(KNOB),
  },
});
