// One review as the café page and All reviews show it (boards 8.6, 8.10): who, the verified visit or check-in,
// the stars in white, tags, words and the café's reply. On All reviews it ends with Report, or Edit
// on the customer's own (8.12).
import { Flag, Pencil, Star } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { dayMonth } from '../../lib/dates';
import {
  borderWidth,
  cafePage as size,
  circle,
  colors,
  radii,
  space,
  tapTarget,
} from '../../theme';
import { Icon, InnerBox, Text } from '../ui';

export type ReviewBlockProps = {
  review: {
    id: string;
    name: string;
    initials: string;
    visitedAt: string;
    stars: number;
    text: string;
    reply: string | null;
    tags?: string[];
    mine?: boolean;
  };
  cafeName: string;
  /** At a café without a punch card the person checked in; nobody scanned them. */
  checkedIn?: boolean;
  /** Shows Report (or Edit on the customer's own) under the review. */
  onReport?: () => void;
  onEdit?: () => void;
  /** All reviews draws a 1px line round each card; the café page does not. */
  bordered?: boolean;
};

export function ReviewBlock({
  review,
  cafeName,
  checkedIn = false,
  onReport,
  onEdit,
  bordered,
}: ReviewBlockProps) {
  const visited = dayMonth(new Date(review.visitedAt));
  const action = review.mine ? onEdit : onReport;
  return (
    <View style={[styles.box, bordered ? styles.bordered : null]} testID="cafe-review">
      <View style={styles.head}>
        <View style={styles.avatar} importantForAccessibility="no-hide-descendants">
          <Text variant="small" weight="semibold" accessibilityElementsHidden>
            {review.initials}
          </Text>
        </View>
        <View style={styles.who}>
          <Text variant="small" weight="semibold">
            {review.mine ? `${review.name} (you)` : review.name}
          </Text>
          <Text variant="label" color="textMuted">
            {`${checkedIn ? 'Checked in' : 'Verified visit'} · ${visited}`}
          </Text>
        </View>
        <View style={styles.stars} accessible accessibilityLabel={`${review.stars} of 5 stars`}>
          <Icon icon={Star} size="small" color="white" fill="white" />
          <Text variant="small" weight="semibold" color="white" tabular>
            {String(review.stars)}
          </Text>
        </View>
      </View>
      {review.tags?.length ? (
        <View style={styles.tags}>
          {review.tags.map((tag) => (
            <View key={tag} style={styles.tag}>
              <Text variant="label">{tag}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {review.text ? <Text>{review.text}</Text> : null}
      {review.reply ? (
        <InnerBox>
          <Text variant="label" weight="semibold" color="white">
            {`Reply from ${cafeName}`}
          </Text>
          <Text variant="small">{review.reply}</Text>
        </InnerBox>
      ) : null}
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            review.mine ? 'Edit your review' : `Report the review by ${review.name}`
          }
          onPress={action}
          style={({ pressed }) => [styles.action, pressed ? styles.pressed : null]}
          testID={review.mine ? 'review-edit' : 'review-report'}
        >
          <Icon icon={review.mine ? Pencil : Flag} size="small" color="textMuted" />
          <Text variant="small" color="textMuted">
            {review.mine ? 'Edit' : 'Report'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  box: {
    padding: space[4],
    gap: space[3],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  bordered: {
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  avatar: {
    width: size.avatar,
    height: size.avatar,
    borderRadius: circle(size.avatar),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceInner,
  },
  who: {
    flex: 1,
    minWidth: 0,
  },
  stars: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  tag: {
    paddingVertical: space[1],
    paddingHorizontal: space[2],
    borderRadius: radii.chip,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  action: {
    alignSelf: 'flex-start',
    minHeight: tapTarget.regular,
    paddingRight: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    borderRadius: radii.button,
  },
  pressed: {
    opacity: 0.88,
  },
});
