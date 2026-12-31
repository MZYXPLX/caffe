import { StyleSheet, View } from 'react-native';

import { colors, punchCup, space } from '../../theme';
import { Cup } from './Cup';
import { NotYet } from './NotYet';
import { Text } from './Text';

/** A café sets 6 to 12 slots on its punch card. */
export const PUNCH_SLOTS = { min: 6, max: 12 } as const;

export type MiniPunchRowProps = {
  /** Punches on the card now. Null while a kept copy cannot say (data/copies.ts): a grey block. */
  punches: number | null;
  /** Slots on the card, 6 to 12. Values outside are clamped. */
  slots: number;
  /** Every cup on one line, with the count under them where it does not fit beside them (7.40). */
  oneLine?: boolean;
  testID?: string;
};

/** More cups than this on one line stand closer, so that "3 of 10" fits beside them in a row 360 wide. */
const LONG = 8;

/** Clamps slots to 6..12 and punches to 0..slots. */
export function punchCounts(punches: number, slots: number) {
  const total = Math.min(PUNCH_SLOTS.max, Math.max(PUNCH_SLOTS.min, Math.round(slots)));
  const have = Math.min(total, Math.max(0, Math.round(punches)));
  return { have, total, full: have >= total };
}

/** What a screen reader says for a card: the count and what is left. */
export function spokenCount(punches: number, slots: number) {
  const { have, total, full } = punchCounts(punches, slots);
  return full
    ? 'Card full, reward ready'
    : `${have} of ${total} punches, ${total - have} more for your reward`;
}

/**
 * The small row of cups on a card: empty pink cups for punches, full grey ones still to come,
 * the next one in white, then "4 of 6" or "Reward ready" in pink (canvas MiniPunchRow, D53).
 */
export function MiniPunchRow({ punches, slots, oneLine = false, testID }: MiniPunchRowProps) {
  if (punches === null) return <NotYet width={150} height={20} />;
  const { have, total, full } = punchCounts(punches, slots);
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={spokenCount(punches, slots)}
      style={[styles.row, oneLine ? styles.oneLineRow : null]}
    >
      <View
        testID={testID ? `${testID}-cups` : undefined}
        style={[
          styles.cups,
          oneLine ? styles.oneLine : null,
          oneLine && total > LONG ? styles.close : null,
        ]}
      >
        {Array.from({ length: total }, (_, i) => (
          <View key={i} testID={testID ? `${testID}-cup-${i < have ? 'on' : 'off'}` : undefined}>
            <Cup
              size={punchCup.mini}
              color={i < have ? colors.pink : i === have ? colors.text : colors.textMuted}
              full={i >= have}
            />
          </View>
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
  cups: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: punchCup.miniGap,
    // At most six to a line.
    maxWidth: punchCup.perRow * punchCup.mini + (punchCup.perRow - 1) * punchCup.miniGap,
  },
  oneLine: {
    maxWidth: '100%',
  },
  oneLineRow: {
    columnGap: space[2],
  },
  close: {
    gap: punchCup.miniGap - 1,
  },
  label: {
    flexShrink: 1,
  },
});
