// Under a card's cups, over a street: how far the reward is, and the count (9.1, 9.3, 9.4). With large
// text both in one line, as on the sheet (8.27).
import { StyleSheet, View } from 'react-native';

import { space } from '../../theme';
import { Text, useLargeText } from '../ui';

export const rewardLine = (punches: number, slots: number) =>
  punches >= slots ? 'Reward ready' : `${slots - punches} more for your reward`;

export function CardCount({
  punches,
  slots,
  testID,
}: {
  punches: number;
  slots: number;
  /** On the words with the count in them. */
  testID?: string;
}) {
  const large = useLargeText();
  const count = `${punches} of ${slots}`;
  const more = punches >= slots ? 'Reward ready' : `${slots - punches} more`;
  return (
    <View style={styles.row}>
      <Text
        weight="semibold"
        color="pink"
        tabular
        style={styles.shrink}
        testID={large ? testID : undefined}
      >
        {large ? `${more}, ${count}` : rewardLine(punches, slots)}
      </Text>
      {large ? null : (
        <Text variant="small" weight="semibold" color="pink" tabular testID={testID}>
          {count}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  shrink: {
    flexShrink: 1,
  },
});
