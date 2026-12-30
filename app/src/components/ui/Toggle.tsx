import { Pressable, StyleSheet, View } from 'react-native';

import { borderWidth, circle, colors, radii, space, tapTarget } from '../../theme';
import { Text } from './Text';

const TRACK = { width: 48, height: 28, padding: 3 } as const;
const KNOB = 20;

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
        <View
          style={[
            styles.track,
            {
              backgroundColor: colors[value ? 'text' : 'surfaceInner'],
              borderColor: colors[value ? 'text' : 'line'],
              justifyContent: value ? 'flex-end' : 'flex-start',
              opacity: disabled ? 0.4 : 1,
            },
          ]}
        >
          <View style={[styles.knob, { backgroundColor: colors[value ? 'bg' : 'textMuted'] }]} />
        </View>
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
