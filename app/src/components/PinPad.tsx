import { Delete } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { borderWidth, buttonHeight, colors, PRESSED_SCALE, radii, space } from '../theme';
import { focusRingStyle, useFocusRing } from './ui/focus';
import { Icon, Text } from './ui';

export const PIN_LENGTH = 4;

/** Adds a digit to a PIN, or removes the last one. Never longer than PIN_LENGTH. */
export function nextPin(value: string, key: string): string {
  if (key === 'delete') return value.slice(0, -1);
  if (!/^\d$/.test(key) || value.length >= PIN_LENGTH) return value;
  return value + key;
}

const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', 'delete'],
] as const;

export type PinPadProps = {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  /** Who the PIN is for, read out with the dots: "PIN for Bilal". */
  label: string;
  testID?: string;
};

/**
 * A 4-digit PIN pad for staff mode: four boxes that fill as digits go in, and keys at least
 * 56 tall (64 here, the staff button height). The digits themselves are never shown.
 */
export function PinPad({ value, onChange, disabled = false, label, testID }: PinPadProps) {
  return (
    <View style={styles.pad} testID={testID}>
      <View
        style={styles.boxes}
        accessible
        accessibilityLabel={`${label}, ${value.length} of ${PIN_LENGTH} digits entered`}
        testID={testID ? `${testID}-boxes` : undefined}
      >
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <View key={i} style={[styles.box, i < value.length ? styles.boxFilled : null]} />
        ))}
      </View>
      <View style={styles.keys}>
        {ROWS.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((key, k) =>
              key === '' ? (
                <View key={`spacer-${k}`} style={styles.spacer} />
              ) : (
                <PinKey
                  key={key}
                  pinKey={key}
                  disabled={disabled}
                  onPress={() => onChange(nextPin(value, key))}
                  testID={testID ? `${testID}-${key}` : undefined}
                />
              ),
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

function PinKey({
  pinKey,
  disabled,
  onPress,
  testID,
}: {
  pinKey: string;
  disabled: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const { focused, focusHandlers } = useFocusRing();
  const isDelete = pinKey === 'delete';
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={isDelete ? 'Delete' : pinKey}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      {...focusHandlers}
      style={({ pressed }) => [
        styles.key,
        isDelete ? null : styles.digitKey,
        pressed && !disabled
          ? { backgroundColor: colors.surfaceInner, transform: [{ scale: PRESSED_SCALE }] }
          : null,
        focused && !disabled ? focusRingStyle({ onBorder: !isDelete }) : null,
      ]}
    >
      {isDelete ? (
        <Icon icon={Delete} color={disabled ? 'textMuted' : 'text'} />
      ) : (
        <Text variant="stepper" tabular color={disabled ? 'textMuted' : 'text'}>
          {pinKey}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: {
    gap: space[6],
  },
  boxes: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space[4],
  },
  box: {
    width: 20,
    height: 20,
    borderRadius: radii.bar,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  boxFilled: {
    backgroundColor: colors.text,
    borderColor: colors.text,
  },
  keys: {
    gap: space[3],
  },
  row: {
    flexDirection: 'row',
    gap: space[3],
  },
  key: {
    flex: 1,
    minHeight: buttonHeight.staff,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
  },
  digitKey: {
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  spacer: {
    flex: 1,
  },
});
