import { Delete } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  borderWidth,
  circle,
  colors,
  opacity,
  PRESSED_SCALE,
  radii,
  space,
  tapTarget,
} from '../theme';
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

const DOT = 18;

/** The four dots over the pad, which fill as digits go in. The digits are never shown. */
export function PinDots({
  value,
  label,
  hidden = false,
  testID,
}: {
  value: string;
  /** Who the PIN is for, read out with the dots: "PIN for Bilal Ahmed". */
  label: string;
  /** Keeps their room but draws nothing: no PIN can be entered now. */
  hidden?: boolean;
  testID?: string;
}) {
  return (
    <View
      style={[styles.dots, hidden ? styles.hidden : null]}
      accessible={!hidden}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      accessibilityLabel={`${label}, ${value.length} of ${PIN_LENGTH} digits entered`}
      testID={testID}
    >
      {Array.from({ length: PIN_LENGTH }, (_, i) => (
        <View key={i} style={[styles.dot, i < value.length ? styles.dotFilled : null]} />
      ))}
    </View>
  );
}

export type PinPadProps = {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  /** Drawn faint as well as disabled, while that person is blocked (canvas 19b). */
  dimmed?: boolean;
  testID?: string;
};

/** The staff mode number pad (canvas 19b): three columns of keys 56 tall. */
export function PinPad({ value, onChange, disabled = false, dimmed = false, testID }: PinPadProps) {
  return (
    <View style={[styles.keys, dimmed ? styles.dimmed : null]} testID={testID}>
      {ROWS.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((key, k) =>
            key === '' ? (
              <View key={`spacer-${k}`} style={styles.spacer} />
            ) : (
              <PinKey
                key={key}
                pinKey={key}
                disabled={disabled || dimmed}
                onPress={() => onChange(nextPin(value, key))}
                testID={testID ? `${testID}-${key}` : undefined}
              />
            ),
          )}
        </View>
      ))}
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
        pressed && !disabled ? styles.pressed : null,
        focused && !disabled ? focusRingStyle() : null,
      ]}
    >
      {isDelete ? (
        <Icon icon={Delete} />
      ) : (
        <Text variant="stepper" weight="semibold" tabular>
          {pinKey}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space[5],
    paddingVertical: space[2],
  },
  hidden: {
    opacity: 0,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: circle(DOT),
    borderWidth: borderWidth.strong,
    borderColor: colors.line,
  },
  dotFilled: {
    backgroundColor: colors.text,
    borderColor: colors.text,
  },
  keys: {
    gap: 10,
  },
  dimmed: {
    opacity: opacity.blocked,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  key: {
    flex: 1,
    minHeight: tapTarget.staff,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
  },
  digitKey: {
    backgroundColor: colors.surfaceInner,
  },
  pressed: {
    backgroundColor: colors.line,
    transform: [{ scale: PRESSED_SCALE }],
  },
  spacer: {
    flex: 1,
  },
});
