import { StyleSheet, View } from 'react-native';

import type { CafeLook } from '../../lib/cafeIcon';
import { borderWidth, colors, radii, space } from '../../theme';
import { CafeIcon } from './CafeIcon';
import { PressableScale } from './PressableScale';
import { ratingWords } from './RatingRow';
import { Text } from './Text';

/** What the pink chip on a list card says about punches at this café. */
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
  /** Walk and hours, for example "4 min walk · Open until 6 pm". */
  meta: string;
  punches?: CafeListCardPunches;
  closed?: boolean;
  /** The café counts toward a challenge you are doing: its sign and ring turn cyan. */
  inChallenge?: boolean;
  onPress?: () => void;
  testID?: string;
};

function chipWords(punches: CafeListCardPunches): string {
  switch (punches.kind) {
    case 'card':
      return `Your card ${punches.punched} of ${punches.slots}`;
    case 'reward':
      return 'Reward ready';
    case 'offer':
      return `${punches.slots}-punch card`;
  }
}

/**
 * A café in a list: its icon at 56, rank and name, rating, walk and hours, and a pink chip about
 * punches. Surface with a 1px line border, radius 24 (board 3.1).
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
  const ranked = rank !== undefined;
  const rewardReady = punches?.kind === 'reward';
  const hasCard = punches?.kind === 'card' || rewardReady;
  const rated = ratingWords({ rating, reviews }).replace(/ · \d+ reviews?$/, '');
  const spoken = [
    ranked ? `Number ${rank}, ${cafe.name}` : cafe.name,
    rated,
    meta,
    punches ? chipWords(punches) : undefined,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      onPress={onPress}
      style={styles.card}
    >
      <CafeIcon
        cafe={cafe}
        width={56}
        tone={hasCard ? 'pink' : inChallenge ? 'cyan' : 'white'}
        closed={closed}
        rewardReady={rewardReady}
      />
      <View style={styles.body}>
        <View style={styles.nameRow}>
          {ranked ? (
            <Text variant="small" weight="semibold" color="white" tabular>
              {`#${rank}`}
            </Text>
          ) : null}
          <Text variant="section" style={styles.name}>
            {cafe.name}
          </Text>
        </View>
        <Text variant="small" color="white" tabular>
          {rated}
        </Text>
        <Text variant="label" color="textMuted">
          {meta}
        </Text>
        {punches ? (
          <View style={[styles.chip, rewardReady ? styles.chipFilled : null]}>
            <Text variant="label" weight="semibold" color={rewardReady ? 'onNeon' : 'pink'}>
              {chipWords(punches)}
            </Text>
          </View>
        ) : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: space[3],
    padding: space[3],
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.card,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: 6,
  },
  name: {
    flexShrink: 1,
  },
  chip: {
    alignSelf: 'flex-start',
    marginTop: space[1],
    paddingVertical: 2,
    paddingHorizontal: space[2],
    borderWidth: borderWidth.hairline,
    borderColor: colors.pink,
    borderRadius: radii.chip,
  },
  chipFilled: {
    backgroundColor: colors.pink,
  },
});
