// Your café's reviews (14.4): the score, count and rank, a filter (no reply yet, all, reported),
// and every review with Reply (or Edit reply) and Report. A reported review shows that the
// Commotion team is checking it. The café cannot remove or hide a review.
import { Flag, Pencil, Reply } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import {
  OWNER_REVIEW_FILTERS,
  type OwnerReview,
  type OwnerReviewFilter,
  type OwnerReviews,
} from '../../data';
import { colors, radii, space } from '../../theme';
import { Body, Button, Card, FilterChip, Heading, InnerBox, Text, useLargeText } from '../ui';
import { OwnerBar, OwnerPage, ratingText, ReviewHead } from './parts';

function ReviewItem({
  review,
  onReply,
  onReport,
}: {
  review: OwnerReview;
  onReply: () => void;
  onReport: () => void;
}) {
  // Large text: the two buttons go one above the other, so their words keep clear of the edges.
  const large = useLargeText();
  return (
    <Card bordered style={styles.review} testID={`owner-review-${review.id}`}>
      <ReviewHead
        initials={review.initials}
        name={review.name}
        visitedAt={review.visitedAt}
        stars={review.stars}
      />
      {review.text ? <Text>{review.text}</Text> : null}
      {review.reply ? (
        <InnerBox style={styles.reply}>
          <Text variant="label" color="textMuted">
            Your reply
          </Text>
          <Text variant="small">{review.reply}</Text>
        </InnerBox>
      ) : null}
      {review.reported ? (
        <View style={styles.reported}>
          <Text variant="label" weight="semibold" color="caution">
            Reported · the Commotion team is checking
          </Text>
        </View>
      ) : (
        <View style={[styles.buttons, large ? styles.stacked : null]}>
          <Button
            variant="secondary"
            size="compact"
            icon={review.reply ? Pencil : Reply}
            label={review.reply ? 'Edit reply' : 'Reply'}
            accessibilityLabel={`${review.reply ? 'Edit your reply to' : 'Reply to'} ${review.name}`}
            onPress={onReply}
            style={large ? null : styles.button}
            testID={`reply-${review.id}`}
          />
          <Button
            variant="secondary"
            size="compact"
            icon={Flag}
            label="Report"
            accessibilityLabel={`Report the review by ${review.name}`}
            onPress={onReport}
            style={large ? null : styles.button}
            testID={`report-${review.id}`}
          />
        </View>
      )}
    </Card>
  );
}

const EMPTY: Record<OwnerReviewFilter, string> = {
  noReply: 'Every review has a reply.',
  all: 'No reviews yet. Customers can review after a verified visit.',
  reported: 'You have not reported any review.',
};

export type OwnerReviewsViewProps = {
  reviews: OwnerReviews;
  filter: OwnerReviewFilter;
  onFilter: (filter: OwnerReviewFilter) => void;
  onBack: () => void;
  onReply: (reviewId: string) => void;
  onReport: (reviewId: string) => void;
};

export function OwnerReviewsView({
  reviews,
  filter,
  onFilter,
  onBack,
  onReply,
  onReport,
}: OwnerReviewsViewProps) {
  const ranked = reviews.count >= 5 && reviews.rating !== null;
  const summary = ranked
    ? [
        `${ratingText(reviews.rating!)} from ${reviews.count} reviews`,
        reviews.rank ? `#${reviews.rank.inArea} in ${reviews.rank.area}` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : `New · ${reviews.count} ${reviews.count === 1 ? 'review' : 'reviews'}, ranked from 5`;
  return (
    <OwnerPage top={<OwnerBar label="Manage café" onBack={onBack} />} testID="owner-reviews-page">
      <View style={styles.head}>
        <Heading accessibilityRole="header">Reviews</Heading>
        <Text variant="small" color="textMuted">
          {summary}
        </Text>
      </View>
      {/* Nothing to filter before the first review. */}
      {reviews.count > 0 ? (
        <View style={styles.filters} accessibilityRole="tablist">
          {OWNER_REVIEW_FILTERS.map(({ key, label }) => (
            <FilterChip
              key={key}
              label={label}
              selected={key === filter}
              onPress={() => onFilter(key)}
              testID={`filter-${key}`}
            />
          ))}
        </View>
      ) : null}
      {reviews.reviews.length === 0 ? (
        <Body color="textMuted">{EMPTY[reviews.count > 0 ? filter : 'all']}</Body>
      ) : (
        <View style={styles.list}>
          {reviews.reviews.map((review) => (
            <ReviewItem
              key={review.id}
              review={review}
              onReply={() => onReply(review.id)}
              onReport={() => onReport(review.id)}
            />
          ))}
        </View>
      )}
    </OwnerPage>
  );
}

export const styles = StyleSheet.create({
  head: {
    paddingTop: space[4],
    gap: space[1],
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  list: {
    gap: space[5],
  },
  review: {
    gap: space[4],
  },
  reply: {
    padding: space[4],
    gap: space[1],
  },
  reported: {
    alignSelf: 'flex-start',
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    borderRadius: radii.chip,
    backgroundColor: colors.surfaceInner,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
  },
  stacked: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
  },
  button: {
    flexGrow: 1,
    flexBasis: 120,
  },
});
