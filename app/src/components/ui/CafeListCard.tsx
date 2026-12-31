import { StyleSheet, View } from 'react-native';

import type { CafeLook } from '../../lib/cafeIcon';
import { space } from '../../theme';
import { CafeIcon } from './CafeIcon';
import { PressableScale } from './PressableScale';
import { RANKED_FROM } from './RatingRow';
import { Text } from './Text';

/** The person's punch card at this café: its icon is pink, and a star says a reward is ready. */
export type CafeListCardPunches =
  | { kind: 'card'; punched: number; slots: number }
  | { kind: 'reward' }
  | { kind: 'offer'; slots: number };

export type CafeListCardProps = {
  cafe: { id: string; name: string; look?: CafeLook };
  /** Its place in the list's ranking. Left out for a café that is not ranked yet. */
  rank?: number;
  rating?: number;
  reviews: number;
  /** Walk and hours, for example "4 min · Open until 6 pm". */
  meta: string;
  punches?: CafeListCardPunches;
  closed?: boolean;
  /** The café counts toward a challenge you are doing: its sign and ring turn cyan. */
  inChallenge?: boolean;
  onPress?: () => void;
  testID?: string;
};

/** What a screen reader hears of the card, which only the icon's colour shows. */
function cardWords(punches: CafeListCardPunches | undefined): string | undefined {
  switch (punches?.kind) {
    case 'card':
      return `Your card ${punches.punched} of ${punches.slots}`;
    case 'reward':
      return 'Reward ready';
    default:
      return undefined;
  }
}

/**
 * A café in a list: a row, not a box (board 3.1). Its icon at 60, its name with the rating and place on
 * the first line, the walk and hours on the second. A café without a punch card looks the same.
 */
export function CafeListCard({
  cafe,
  rank,
  rating,
  reviews,
  meta,
  punches,
  closed = false,
  inChallenge = false,
  onPress,
  testID,
}: CafeListCardProps) {
  const rated = reviews >= RANKED_FROM && rating !== undefined ? rating.toFixed(1) : null;
  const rewardReady = punches?.kind === 'reward';
  const hasCard = punches?.kind === 'card' || rewardReady;
  const spoken = [
    cafe.name,
    rated === null ? 'New' : `rated ${rated}`,
    rated !== null && rank !== undefined ? `number ${rank}` : undefined,
    meta,
    cardWords(punches),
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      onPress={onPress}
      style={styles.row}
    >
      <CafeIcon
        cafe={cafe}
        width={60}
        tone={hasCard ? 'pink' : inChallenge ? 'cyan' : 'white'}
        closed={closed}
        rewardReady={rewardReady}
      />
      <View style={styles.words}>
        <View style={styles.first}>
          <Text variant="section" style={styles.name}>
            {cafe.name}
          </Text>
          <Text weight="semibold" color="white" tabular>
            {rated ?? 'New'}
            {rated !== null && rank !== undefined ? (
              <Text variant="small" color="textMuted" tabular>{` · #${rank}`}</Text>
            ) : null}
          </Text>
        </View>
        <Text variant="small" color="textMuted" tabular>
          {meta}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 80,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  words: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  // With large text the rating goes under a long name rather than cutting it.
  first: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  name: {
    flexShrink: 1,
  },
});
