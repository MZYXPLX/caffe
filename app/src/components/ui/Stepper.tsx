import { Minus, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  borderWidth,
  buttonHeight,
  colors,
  opacity,
  PRESSED_SCALE,
  radii,
  space,
  tapTarget,
} from '../../theme';
import { haptics } from '../../lib/haptics';
import { focusRingStyle, useFocusRing } from './focus';
import { Icon } from './Icon';
import { Text } from './Text';

/** Most drinks one scan can hold unless the café sets otherwise (D23). */
export const DEFAULT_MAX_DRINKS = 20;

export type StepperProps = {
  value: number;
  onChange: (next: number) => void;
  /** Lowest value. 1 for a normal scan; 0 for an event scan with no drinks. */
  min?: number;
  /** The café's limit per scan. Default 20 (D23). */
  max?: number;
  /**
   * 'large' is the staff scan result: 64 buttons around a Lora 34/40 number. 'small' is a row of a
   * form (13.5): 48 buttons around a number of the size of its text.
   */
  size?: 'small' | 'regular' | 'large';
  /** What is being counted, read out with the value. */
  label?: string;
  /** Words for the buttons, read out by screen readers. */
  decreaseLabel?: string;
  increaseLabel?: string;
  /** In a form, under its own label: no box around it, and the number in the middle (21.3). */
  plain?: boolean;
  testID?: string;
};

const NUMBER = { small: 'body', regular: 'stepper', large: 'headline' } as const;

/**
 * The drinks stepper in staff mode: two 56 buttons around the number, which is 22/28 with
 * tabular figures. Lives in a surface box with a 1px line, radius 24 (canvas Components).
 * The scan result uses the large size (canvas StaffScanResult).
 */
export function Stepper({
  value,
  onChange,
  min = 1,
  max = DEFAULT_MAX_DRINKS,
  size = 'regular',
  label = 'Drinks in this order',
  decreaseLabel = 'One fewer drink',
  increaseLabel = 'One more drink',
  plain = false,
  testID,
}: StepperProps) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const shown = clamp(value);
  const atMin = shown <= min;
  const atMax = shown >= max;
  const step = (by: 1 | -1) => {
    haptics.light();
    onChange(clamp(shown + by));
  };

  return (
    <View
      testID={testID}
      style={[plain ? styles.plain : styles.box, size === 'small' ? styles.near : null]}
    >
      <StepButton
        icon="minus"
        label={decreaseLabel}
        disabled={atMin}
        plain={plain}
        size={size}
        onPress={() => step(-1)}
        testID={testID ? `${testID}-less` : undefined}
      />
      {/* The number is also the adjustable control for screen readers: swipe up or down. */}
      <Text
        variant={NUMBER[size]}
        weight={plain ? 'semibold' : undefined}
        tabular
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min, max, now: shown, text: String(shown) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'increment' && !atMax) step(1);
          if (e.nativeEvent.actionName === 'decrement' && !atMin) step(-1);
        }}
        accessibilityLiveRegion="polite"
        style={[styles.value, plain ? styles.middle : null]}
        testID={testID ? `${testID}-value` : undefined}
      >
        {String(shown)}
      </Text>
      <StepButton
        icon="plus"
        label={increaseLabel}
        disabled={atMax}
        plain={plain}
        size={size}
        onPress={() => step(1)}
        testID={testID ? `${testID}-more` : undefined}
      />
    </View>
  );
}

function StepButton({
  icon,
  label,
  disabled,
  size,
  plain,
  onPress,
  testID,
}: {
  icon: 'minus' | 'plus';
  label: string;
  disabled: boolean;
  size: NonNullable<StepperProps['size']>;
  plain: boolean;
  onPress: () => void;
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
      style={({ pressed }) => [
        styles.button,
        size === 'large' ? styles.large : size === 'small' ? styles.small : null,
        plain && size !== 'small' ? styles.outlined : null,
        pressed ? styles.pressed : null,
        disabled ? styles.disabled : null,
        focused && !disabled ? focusRingStyle({ onBorder: true }) : null,
      ]}
    >
      <Icon icon={icon === 'minus' ? Minus : Plus} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    padding: space[2],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  plain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  near: {
    gap: space[2],
  },
  middle: {
    flex: 1,
  },
  outlined: {
    backgroundColor: 'transparent',
  },
  button: {
    width: tapTarget.staff,
    height: tapTarget.staff,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
  },
  large: {
    width: buttonHeight.staff,
    height: buttonHeight.staff,
  },
  small: {
    width: tapTarget.regular,
    height: tapTarget.regular,
  },
  pressed: {
    transform: [{ scale: PRESSED_SCALE }],
  },
  disabled: {
    opacity: opacity.disabled,
  },
  value: {
    flexShrink: 1,
    textAlign: 'center',
  },
});
