// All reviews of one café (board 8.10): the score, count and how the stars spread, four sorts,
// each review with its verified visit and the café's reply, Report under each (Edit on your own),
// and the one main button: Write a review, or why it is locked.
import { Pencil } from 'lucide-react-native';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CafeReviews, ReviewSort } from '../../data';
import { hasCard, isRanked, RANKED_FROM_REVIEWS } from '../../lib/cafe';
import { borderWidth, colors, radii, screenGutter, space } from '../../theme';
import { BlockTop } from '../map/BlockTop';
import { ScreenScroll } from '../ScreenScroll';
import { Button, FilterChip, Heading, Text, TopBar } from '../ui';
import { ReviewBlock } from './ReviewBlock';

const SORTS: { sort: ReviewSort; label: string }[] = [
  { sort: 'recent', label: 'Most recent' },
  { sort: 'highest', label: 'Highest' },
  { sort: 'lowest', label: 'Lowest' },
  { sort: 'replies', label: 'With replies' },
];

export type ReviewsViewProps = {
  data: CafeReviews;
  sort: ReviewSort;
  onSort: (sort: ReviewSort) => void;
  onBack: () => void;
  onWrite: () => void;
  onReport: (reviewId: string) => void;
  onSignIn: () => void;
};

/**
 * The main button's words and whether it works, from who may review: a visit in the last 30 days, which is
 * a barista's scan. None at a café without a punch card: a review there needs a check-in, and until piece
 * 3a brings that no button promises it.
 */
export function writeButton(
  access: CafeReviews['access'],
  hasOwn: boolean,
  card: boolean,
): { label: string; disabled: boolean; signIn?: boolean } | null {
  if (!card && access.kind !== 'open') return null;
  switch (access.kind) {
    case 'open':
      return { label: hasOwn ? 'Edit your review' : 'Write a review', disabled: false };
    case 'noVisit':
      return { label: 'Get a punch here first', disabled: true };
    case 'staff':
      return { label: 'Staff cannot review their own café', disabled: true };
    case 'signedOut':
      return { label: 'Sign in to review', disabled: false, signIn: true };
  }
}

export function ReviewsView({
  data,
  sort,
  onSort,
  onBack,
  onWrite,
  onReport,
  onSignIn,
}: ReviewsViewProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const { cafe, spread, parts, reviews, access } = data;
  const ranked = isRanked(cafe) && cafe.rating !== null;
  const total = Math.max(
    1,
    spread.reduce((a, b) => a + b, 0),
  );
  const hasOwn = reviews.some((r) => r.mine);
  const button = writeButton(access, hasOwn, hasCard(cafe));
  const count = `${cafe.reviews} ${cafe.reviews === 1 ? 'review' : 'reviews'}`;
  const rank = cafe.rank ? ` · #${cafe.rank.inArea} in ${cafe.rank.area}` : '';
  const pad = { paddingHorizontal: gutter };

  return (
    <View style={styles.screen} testID="reviews-screen">
      <ScreenScroll contentContainerStyle={[styles.content, { paddingTop: insets.top }]}>
        <BlockTop />
        <TopBar kind="pushed" title={cafe.name} onBack={onBack} />
        <View style={[styles.head, pad]}>
          <Heading>Reviews</Heading>
          <Text variant="small" color="textMuted">
            {hasCard(cafe)
              ? 'Only people with a verified visit can review.'
              : 'Only people who checked in here can review.'}
          </Text>
        </View>

        <View style={pad}>
          <View style={styles.summary} testID="reviews-summary">
            <View style={styles.scoreRow}>
              <Text variant="headline" color="white" tabular>
                {ranked ? cafe.rating!.toFixed(1) : 'New'}
              </Text>
              <View style={styles.shrink}>
                <Text weight="semibold" tabular>
                  {ranked ? `${count}${rank}` : `${count} · Not ranked yet`}
                </Text>
                <Text variant="small" color="textMuted" tabular>
                  {ranked && parts
                    ? `Coffee ${parts.coffee.toFixed(1)} · Atmosphere ${parts.atmosphere.toFixed(1)} · Service ${parts.service.toFixed(1)}`
                    : `Cafés are ranked from ${RANKED_FROM_REVIEWS} reviews.`}
                </Text>
              </View>
            </View>
            {ranked ? (
              <View style={styles.bars}>
                {spread.map((n, i) => (
                  <View
                    key={i}
                    style={styles.barRow}
                    accessible
                    accessibilityLabel={`${5 - i} ${i === 4 ? 'star' : 'stars'}, ${n} ${n === 1 ? 'review' : 'reviews'}`}
                  >
                    <Text variant="label" color="textMuted" tabular style={styles.barKey}>
                      {String(5 - i)}
                    </Text>
                    <View style={styles.bar}>
                      <View style={[styles.barFill, { width: `${(n / total) * 100}%` }]} />
                    </View>
                    <Text variant="label" color="textMuted" tabular style={styles.barCount}>
                      {String(n)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </View>

        {/* Nothing to sort before there are two. */}
        {cafe.reviews > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.sorts, pad]}
            accessibilityRole="tablist"
          >
            {SORTS.map((s) => (
              <FilterChip
                key={s.sort}
                label={s.label}
                selected={sort === s.sort}
                onPress={() => onSort(s.sort)}
                testID={`sort-${s.sort}`}
              />
            ))}
          </ScrollView>
        ) : null}

        <View style={[styles.list, pad]}>
          {reviews.map((review) => (
            <ReviewBlock
              key={review.id}
              review={review}
              cafeName={cafe.name}
              checkedIn={!hasCard(cafe)}
              bordered
              onReport={() => onReport(review.id)}
              onEdit={onWrite}
            />
          ))}
          {reviews.length === 0 ? (
            <Text color="textMuted" style={styles.empty}>
              {sort === 'replies'
                ? `${cafe.shortName} has not replied to a review yet.`
                : `No reviews of ${cafe.shortName} yet.`}
            </Text>
          ) : null}
        </View>
      </ScreenScroll>

      {button ? (
        <View style={[styles.action, pad]}>
          <Button
            label={button.label}
            icon={button.disabled ? undefined : Pencil}
            disabled={button.disabled}
            onPress={button.signIn ? onSignIn : onWrite}
            testID="reviews-write"
          />
        </View>
      ) : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    gap: space[5],
    paddingBottom: space[8],
  },
  head: {
    gap: space[1],
  },
  summary: {
    padding: space[4],
    gap: space[4],
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  shrink: {
    flexShrink: 1,
  },
  bars: {
    gap: space[2],
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  barKey: {
    minWidth: 12,
  },
  bar: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceInner,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: colors.text,
  },
  barCount: {
    minWidth: 24,
    textAlign: 'right',
  },
  sorts: {
    gap: space[2],
  },
  list: {
    gap: space[4],
  },
  empty: {
    paddingVertical: space[4],
  },
  action: {
    paddingVertical: space[3],
    backgroundColor: colors.bg,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
});
