import { StyleSheet } from 'react-native';

import { space } from '../../theme';
import { InnerBox } from './Card';
import { Text } from './Text';

export type RulesBoxProps = {
  /** The café's rule, for example "6 punches = 1 standard drink". */
  rule: string;
  /** Your place on the card, for example "Your card 4 of 6". Leave out with no card. */
  progress?: string;
  testID?: string;
};

/** A café's card rule in a box inside a card, in pink because it is about punches (board 3.1). */
export function RulesBox({ rule, progress, testID }: RulesBoxProps) {
  return (
    <InnerBox testID={testID} style={styles.box}>
      <Text variant="small" weight="semibold" color="pink" style={styles.rule}>
        {rule}
      </Text>
      {progress ? (
        <Text variant="small" color="pink" tabular>
          {progress}
        </Text>
      ) : null}
    </InnerBox>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  rule: {
    flexShrink: 1,
  },
});
