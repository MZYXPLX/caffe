import { StyleSheet, View } from 'react-native';

import { borderWidth, circle, colors, punchDot, space } from '../../theme';
import { Text } from './Text';

/** A café sets 6 to 12 slots on its punch card. */
export const PUNCH_SLOTS = { min: 6, max: 12 } as const;

export type MiniPunchRowProps = {
  /** Punches on the card now. */
  punches: number;
  /** Slots on the card, 6 to 12. Values outside are clamped. */
  slots: number;
  testID?: string;
};

/** Clamps slots to 6..12 and punches to 0..slots. */
export function punchCounts(punches: number, slots: number) {
  const total = Math.min(PUNCH_SLOTS.max, Math.max(PUNCH_SLOTS.min, Math.round(slots)));
  const have = Math.min(total, Math.max(0, Math.round(punches)));
  return { have, total, full: have >= total };
}

/**
 * The small row of punch dots on a card: pink filled for punches, a line ring for empty slots,
 * then "4 of 6" or "Reward ready" in pink (canvas MiniPunchRow).
 */
export function MiniPunchRow({ punches, slots, testID }: MiniPunchRowProps) {
  const { have, total, full } = punchCounts(punches, slots);
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={full ? 'Card full, reward ready' : `${have} of ${total} punches`}
      style={styles.row}
    >
      <View style={styles.dots}>
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            testID={testID ? `${testID}-dot-${i < have ? 'on' : 'off'}` : undefined}
            style={[styles.dot, i < have ? styles.on : styles.off]}
          />
        ))}
      </View>
      <Text variant="small" weight="semibold" color="pink" tabular style={styles.label}>
        {full ? 'Reward ready' : `${have} of ${total}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: 10,
    rowGap: space[1],
  },
  dots: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: punchDot.gap,
    maxWidth: punchDot.maxRowWidth,
  },
  dot: {
    width: punchDot.size,
    height: punchDot.size,
    borderRadius: circle(punchDot.size),
    borderWidth: borderWidth.hairline,
  },
  on: {
    backgroundColor: colors.pink,
    borderColor: colors.pink,
  },
  off: {
    borderColor: colors.line,
  },
  label: {
    flexShrink: 1,
  },
});
