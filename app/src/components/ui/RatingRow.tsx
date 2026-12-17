import { Star } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Icon } from './Icon';
import { Text } from './Text';

/** A café is ranked from this many reviews (CLAUDE.md, Ranking). */
export const RANKED_FROM = 5;

export type RatingRowProps = {
  /** The café's score, 1 to 5. Ignored until it has RANKED_FROM reviews. */
  rating?: number;
  reviews: number;
  /** Its place and where, for example { place: 2, area: 'Gulberg' }. */
  rank?: { place: number; area: string };
  testID?: string;
};

/** The words of a rating row, for the row and for spoken labels elsewhere. */
export function ratingWords({ rating, reviews, rank }: Omit<RatingRowProps, 'testID'>): string {
  if (reviews < RANKED_FROM || rating === undefined) {
    return `New, not ranked yet · ${reviews} ${reviews === 1 ? 'review' : 'reviews'}`;
  }
  const where = rank ? ` · #${rank.place} in ${rank.area}` : '';
  return `${rating.toFixed(1)} (${reviews})${where}`;
}

/** A star, the score, the number of reviews and the rank, all in white (board 3.1). */
export function RatingRow(props: RatingRowProps) {
  return (
    <View testID={props.testID} style={styles.row}>
      <Icon icon={Star} size="detail" color="white" fill="white" />
      <Text variant="small" color="white" tabular style={styles.text}>
        {ratingWords(props)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  text: {
    flexShrink: 1,
  },
});
