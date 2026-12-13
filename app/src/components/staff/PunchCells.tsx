import { StyleSheet, View } from 'react-native';

import { cardCells } from '../../lib/staffCopy';
import { borderWidth, colors, radii } from '../../theme';

const PER_ROW = 6;
const GAP = 6;
const HEIGHT = 32;

/**
 * The customer's card on the scan result: one cell a slot, 6 to a row (canvas StaffScanResult).
 * Pink filled cells are punches already on it; a pink outline marks what this order adds.
 */
export function PunchCells({
  punches,
  slots,
  drinks,
}: {
  punches: number;
  slots: number;
  drinks: number;
}) {
  const cells = cardCells(punches, slots, drinks);
  const added = cells.filter((cell) => cell === 'new').length;
  return (
    <View
      testID="punch-cells"
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${punches} of ${slots} punches, ${added} new`}
      style={styles.rows}
    >
      {Array.from({ length: Math.ceil(slots / PER_ROW) }, (_, row) => (
        <View key={row} style={styles.row}>
          {Array.from({ length: PER_ROW }, (_, column) => {
            const cell = cells[row * PER_ROW + column];
            return cell ? (
              <View
                key={column}
                testID={`punch-cell-${cell}`}
                style={[styles.cell, styles[cell]]}
              />
            ) : (
              <View key={column} style={styles.spacer} />
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rows: {
    gap: GAP,
  },
  row: {
    flexDirection: 'row',
    gap: GAP,
  },
  cell: {
    flex: 1,
    height: HEIGHT,
    borderRadius: radii.chip,
    borderWidth: borderWidth.hairline,
  },
  spacer: {
    flex: 1,
  },
  filled: {
    backgroundColor: colors.pink,
    borderColor: colors.pink,
  },
  new: {
    backgroundColor: colors.surfaceInner,
    borderColor: colors.pink,
  },
  empty: {
    backgroundColor: colors.surfaceInner,
    borderColor: colors.line,
  },
});
