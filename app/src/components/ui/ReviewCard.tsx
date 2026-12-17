import { StyleSheet, View } from 'react-native';

import { borderWidth, circle, colors, radii, space } from '../../theme';
import { InnerBox } from './Card';
import { communityInitials } from './CommunityMark';
import { Text } from './Text';

export type ReviewCardProps = {
  author: string;
  /** "24 Oct". The card says "Verified visit" before it: only verified visits can review. */
  date: string;
  /** Overall stars, 1 to 5. */
  stars: number;
  body: string;
  reply?: { from: string; body: string };
  testID?: string;
};

const AVATAR = 40;

/** One review: who, when, the stars in white, the words, and the café's reply (board 3.1). */
export function ReviewCard({ author, date, stars, body, reply, testID }: ReviewCardProps) {
  return (
    <View testID={testID} style={styles.card}>
      <View style={styles.head}>
        <View style={styles.avatar} importantForAccessibility="no-hide-descendants">
          <Text
            variant="small"
            weight="semibold"
            accessibilityElementsHidden
            maxFontSizeMultiplier={1.2}
          >
            {communityInitials(author)}
          </Text>
        </View>
        <View style={styles.who}>
          <Text variant="small" weight="semibold">
            {author}
          </Text>
          <Text variant="label" color="textMuted">
            {`Verified visit · ${date}`}
          </Text>
        </View>
        <Text
          variant="small"
          weight="semibold"
          color="white"
          tabular
          accessibilityLabel={`${stars} of 5 stars`}
        >
          {String(stars)}
        </Text>
      </View>
      <Text>{body}</Text>
      {reply ? (
        <InnerBox>
          <Text variant="label" weight="semibold" color="white">
            {`Reply from ${reply.from}`}
          </Text>
          <Text variant="small">{reply.body}</Text>
        </InnerBox>
      ) : null}
    </View>
  );
}

export type LockedReviewProps = {
  /** Short name of the café, for example "Grove". */
  cafeName: string;
  testID?: string;
};

/** Where the review button would be before a verified visit: a dashed box that says why. */
export function LockedReview({ cafeName, testID }: LockedReviewProps) {
  return (
    <View testID={testID} accessible style={styles.locked}>
      <Text variant="small" weight="semibold">
        Locked: Write a review
      </Text>
      <Text variant="label" color="textMuted">
        {`Check in at ${cafeName} to review it. Only verified visits count.`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: space[4],
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.card,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: circle(AVATAR),
    backgroundColor: colors.surfaceInner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  who: {
    flex: 1,
    minWidth: 0,
  },
  locked: {
    padding: space[4],
    gap: space[1],
    borderWidth: borderWidth.hairline,
    borderStyle: 'dashed',
    borderColor: colors.line,
    borderRadius: radii.card,
  },
});
