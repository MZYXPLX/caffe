import { Pressable, StyleSheet, View } from 'react-native';

import {
  borderWidth,
  colors,
  explore,
  radii,
  space,
  tapTarget,
  type ColorToken,
} from '../../theme';
import { focusRingStyle, useFocusRing } from './focus';
import { Text } from './Text';

export type FilterChipProps = {
  label: string;
  selected: boolean;
  onPress?: () => void;
  /** neutral: Explore filters. white: review tags, which describe cafés. */
  tone?: 'neutral' | 'white';
  disabled?: boolean;
  /** Narrower, and its words stop at 150%, for a row beside icons (the filters on Explore, 5.11). */
  compact?: boolean;
  /** Off, an outline on bg instead of a filled box (board 8.11 tags). */
  outlined?: boolean;
  accessibilityHint?: string;
  /** Gallery only: show the focus ring without keyboard focus. */
  previewState?: 'focus';
  testID?: string;
};

/**
 * A filter chip that turns on and off. The visible chip is 38 tall inside a 48 tap area.
 * Radius 10.
 */
export function FilterChip({
  label,
  selected,
  onPress,
  tone = 'neutral',
  disabled = false,
  compact = false,
  outlined = false,
  accessibilityHint,
  previewState,
  testID,
}: FilterChipProps) {
  const { focused, focusHandlers } = useFocusRing();
  const onFill: ColorToken = tone === 'white' ? 'white' : 'text';
  const showFocus = !disabled && (focused || previewState === 'focus');

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      {...focusHandlers}
      style={styles.target}
    >
      <View
        testID={testID ? `${testID}-visual` : undefined}
        style={[
          styles.chip,
          compact ? styles.compact : null,
          { backgroundColor: colors[selected ? onFill : outlined ? 'bg' : 'surfaceInner'] },
          outlined && !selected ? styles.outlined : null,
          showFocus ? focusRingStyle() : null,
        ]}
      >
        <Text
          variant="label"
          weight={selected ? 'semibold' : 'regular'}
          color={selected ? 'onNeon' : disabled ? 'textMuted' : 'text'}
          maxFontSizeMultiplier={compact ? explore.maxLabelScale : undefined}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

export type CafeStatus = 'open' | 'closingSoon' | 'closed' | 'new';

const STATUS: Record<
  CafeStatus,
  { label: string; text: ColorToken; fill?: ColorToken; border: ColorToken }
> = {
  // Board 3.1 draws Open plain, surface-inner with text white, so status colour is kept for
  // states that need attention.
  open: { label: 'Open', text: 'text', fill: 'surfaceInner', border: 'surfaceInner' },
  closingSoon: {
    label: 'Closing soon',
    text: 'caution',
    fill: 'surfaceInner',
    border: 'surfaceInner',
  },
  closed: { label: 'Closed', text: 'textMuted', fill: 'surfaceInner', border: 'surfaceInner' },
  new: { label: 'New', text: 'white', border: 'white' },
};

export type StatusChipProps = {
  status: CafeStatus;
  /** Override the words, for example "Open until 6 pm". Defaults to the status name. */
  label?: string;
  testID?: string;
};

/** Café status chip: Open, Closing soon, Closed, or New (fewer than 5 reviews). Radius 10. */
export function StatusChip({ status, label, testID }: StatusChipProps) {
  const look = STATUS[status];
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={label ?? look.label}
      style={[
        styles.status,
        { borderColor: colors[look.border] },
        look.fill ? { backgroundColor: colors[look.fill] } : null,
      ]}
    >
      <Text variant="label" weight="semibold" color={look.text}>
        {label ?? look.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  target: {
    minHeight: tapTarget.regular,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  chip: {
    paddingVertical: 10,
    paddingHorizontal: space[4],
    borderRadius: radii.chip,
  },
  compact: {
    paddingHorizontal: space[3],
  },
  // The 1px outline takes a pixel off the padding, so the chip keeps its size.
  outlined: {
    paddingVertical: 9,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  status: {
    alignSelf: 'flex-start',
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderWidth: borderWidth.hairline,
    borderRadius: radii.chip,
  },
});
