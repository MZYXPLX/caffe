// The full café page (canvas 4e): photos, the café, its hours, the punch card, rating and rank,
// and reviews, with the one main action kept above the tab bar.
import { ChevronLeft, Clock, ImageIcon, MapPin, Phone, Share, Star } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CafePage, CafeReview } from '../../data';
import {
  hoursText,
  isHere,
  isRanked,
  mainAction,
  RANKED_FROM_REVIEWS,
  walkText,
  type MainAction,
} from '../../lib/cafe';
import { dayMonth } from '../../lib/dates';
import {
  borderWidth,
  cafePage as size,
  circle,
  colors,
  radii,
  screenGutter,
  space,
  tapTarget,
} from '../../theme';
import { Button, Heading, Icon, InnerBox, MiniPunchRow, Text } from '../ui';
import { CafeChips, DetailLine, HereLine, MainActionButton } from './parts';

export type CafePageActions = {
  onBack: () => void;
  onShare: () => void;
  onCall: () => void;
  onCard: () => void;
  onReviews: () => void;
  onAction: (action: MainAction) => void;
};

export function CafePageView({ page, ...actions }: { page: CafePage } & CafePageActions) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const { cafe, clock, position, details } = page;
  const here = isHere(position, cafe);
  const action = mainAction(position, cafe, clock);
  const address = [details.address, here ? null : walkText(cafe.walkMinutes)]
    .filter(Boolean)
    .join(' · ');
  const pad = { paddingHorizontal: gutter };

  return (
    <View testID="cafe-page" style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top }]}>
        <View style={styles.top}>
          <TopButton label="Back" onPress={actions.onBack}>
            <Icon icon={ChevronLeft} />
          </TopButton>
          <Text weight="semibold" numberOfLines={1} style={styles.topTitle}>
            {cafe.name}
          </Text>
          <TopButton label="Share café" onPress={actions.onShare}>
            <Icon icon={Share} />
          </TopButton>
        </View>

        <Photos captions={details.photos} cafe={cafe.shortName} gutter={gutter} width={width} />

        <View style={[styles.about, pad]}>
          <View style={styles.nameRow}>
            <Heading level="cafeName" style={styles.shrink}>
              {cafe.name}
            </Heading>
            <CafeChips cafe={cafe} now={clock} />
          </View>
          {details.description ? <Text color="textMuted">{details.description}</Text> : null}
          <View style={styles.lines}>
            <DetailLine icon={MapPin} iconColor="text" text={address} />
            <DetailLine
              icon={Clock}
              text={`Today ${hoursText(cafe.opens, cafe.closes)}`}
              testID="cafe-today"
            />
          </View>
          <Button
            variant="secondary"
            size="compact"
            icon={Phone}
            label={`Call ${cafe.shortName}`}
            onPress={actions.onCall}
          />
        </View>

        <Section title="Opening hours" gutter={gutter}>
          <View style={styles.week}>
            {details.week.map((row, i) => (
              <View
                key={row.days}
                testID={row.today ? 'hours-today' : undefined}
                style={[styles.weekRow, i < details.week.length - 1 ? styles.divider : null]}
              >
                <Text
                  variant="small"
                  weight={row.today ? 'semibold' : 'regular'}
                  color={row.today ? 'text' : 'textMuted'}
                >
                  {row.days}
                </Text>
                <Text
                  variant="small"
                  color={row.today ? 'text' : 'textMuted'}
                  tabular
                  style={styles.weekHours}
                >
                  {row.hours}
                </Text>
              </View>
            ))}
          </View>
        </Section>

        <Section
          title={`${cafe.shortName}'s punch card`}
          gutter={gutter}
          link={
            cafe.punches === null ? undefined : { label: 'Open my card', onPress: actions.onCard }
          }
        >
          <View style={styles.card}>
            <InnerBox>
              <Text variant="small" weight="semibold">
                {details.rewardText}
              </Text>
              <Text variant="small">{`Punches can only be redeemed at ${cafe.shortName}.`}</Text>
            </InnerBox>
            {cafe.punches === null ? (
              <Text variant="small">You have no card here yet. Your first drink starts one.</Text>
            ) : (
              <View style={styles.yourCard}>
                <Text variant="small">Your card</Text>
                <MiniPunchRow punches={cafe.punches} slots={cafe.slots} testID="cafe-page-card" />
              </View>
            )}
          </View>
        </Section>

        <Section title="Rating and rank" gutter={gutter}>
          <Rating page={page} />
        </Section>

        <Section title="Reviews" gutter={gutter}>
          {details.reviews.map((review) => (
            <Review key={review.id} review={review} cafeName={cafe.name} />
          ))}
          {cafe.reviews > 0 ? (
            <Button
              variant="secondary"
              size="compact"
              label={`See all ${cafe.reviews} ${cafe.reviews === 1 ? 'review' : 'reviews'}`}
              onPress={actions.onReviews}
            />
          ) : (
            <Text variant="small" color="textMuted">
              No reviews yet.
            </Text>
          )}
        </Section>
      </ScrollView>

      <View style={[styles.action, pad]}>
        {here ? <HereLine name={cafe.name} /> : null}
        <MainActionButton action={action} cafe={cafe} onPress={actions.onAction} />
      </View>
    </View>
  );
}

function TopButton({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.topButton, pressed ? styles.pressed : null]}
    >
      {children}
    </Pressable>
  );
}

function Section({
  title,
  gutter,
  link,
  children,
}: {
  title: string;
  gutter: number;
  link?: { label: string; onPress: () => void };
  children: ReactNode;
}) {
  return (
    <View style={[styles.section, { paddingHorizontal: gutter }]}>
      <View style={styles.sectionHead}>
        <Heading level="section" style={styles.shrink}>
          {title}
        </Heading>
        {link ? (
          <Pressable accessibilityRole="button" onPress={link.onPress} style={styles.link}>
            <Text variant="small" weight="semibold">
              {link.label}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** Marked placeholders until the café supplies its own photos: never stock or made-up ones. */
function Photos({
  captions,
  cafe,
  gutter,
  width,
}: {
  captions: string[];
  cafe: string;
  gutter: number;
  width: number;
}) {
  // The next placeholder always peeks in, so the row reads as one to swipe.
  const photoWidth = Math.min(size.photoWidth, width - gutter - space[10]);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={`Photos, ${captions.length}`}
      contentContainerStyle={[styles.photos, { paddingHorizontal: gutter }]}
    >
      {captions.map((caption, i) => (
        <View key={caption} style={[styles.photo, { width: photoWidth }]} testID="cafe-photo">
          <Icon icon={ImageIcon} color="textMuted" />
          <Text variant="label" color="textMuted" style={styles.centre}>
            {`Photo ${i + 1} of ${captions.length} · ${caption}`}
          </Text>
          <Text variant="label" color="textMuted" style={styles.centre}>
            {`Supplied by ${cafe}`}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

/** Stars, rank and the three parts in white; "New" until the café has 5 reviews. */
function Rating({ page }: { page: CafePage }) {
  const { cafe, details } = page;
  if (!isRanked(cafe) || cafe.rating === null) {
    const count = `${cafe.reviews} ${cafe.reviews === 1 ? 'review' : 'reviews'}`;
    return (
      <View style={styles.box} testID="cafe-rating-new">
        <View style={styles.ratingHead}>
          <Text variant="headline" color="white" accessibilityRole="text">
            New
          </Text>
          <View style={styles.shrink}>
            <Text weight="semibold">Not ranked yet</Text>
            <Text variant="small" color="textMuted" tabular>
              {`${count} from verified visits. Cafés are ranked from ${RANKED_FROM_REVIEWS}.`}
            </Text>
          </View>
        </View>
      </View>
    );
  }
  const rank = cafe.rank
    ? `#${cafe.rank.inArea} in ${cafe.rank.area} · #${cafe.rank.inCity} in ${cafe.city}`
    : null;
  const parts = details.scores
    ? ([
        ['Coffee', details.scores.coffee],
        ['Atmosphere', details.scores.atmosphere],
        ['Service', details.scores.service],
      ] as const)
    : [];
  return (
    <View style={styles.box} testID="cafe-rating">
      <View style={styles.ratingHead}>
        <Text variant="headline" color="white" tabular accessibilityRole="text">
          {cafe.rating.toFixed(1)}
        </Text>
        <View style={styles.shrink}>
          {rank ? (
            <Text weight="semibold" tabular>
              {rank}
            </Text>
          ) : null}
          <Text variant="small" color="textMuted" tabular>
            {`${cafe.reviews} reviews from verified visits`}
          </Text>
        </View>
      </View>
      {parts.length ? (
        <View style={styles.parts}>
          {parts.map(([label, value]) => (
            <View
              key={label}
              style={styles.part}
              accessible
              accessibilityLabel={`${label}, ${value.toFixed(1)} out of 5`}
            >
              <Text variant="small" style={styles.partLabel}>
                {label}
              </Text>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${(value / 5) * 100}%` }]} />
              </View>
              <Text variant="small" tabular style={styles.partValue}>
                {value.toFixed(1)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {details.tags.length ? (
        <View style={styles.tags}>
          {details.tags.map((tag) => (
            <View key={tag.label} style={styles.tag}>
              <Text variant="label" tabular>{`${tag.label} · ${tag.count}`}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Review({ review, cafeName }: { review: CafeReview; cafeName: string }) {
  return (
    <View style={styles.box} testID="cafe-review">
      <View style={styles.reviewHead}>
        <View style={styles.avatar}>
          <Text variant="small" weight="semibold">
            {review.initials}
          </Text>
        </View>
        <View style={styles.reviewWho}>
          <Text variant="small" weight="semibold">
            {review.name}
          </Text>
          <Text variant="label" color="textMuted">
            {`Verified visit · ${dayMonth(new Date(review.visitedAt))}`}
          </Text>
        </View>
        <View style={styles.stars} accessible accessibilityLabel={`${review.stars} stars`}>
          <Icon icon={Star} size="small" color="white" fill="white" />
          <Text variant="small" weight="semibold" color="white" tabular>
            {String(review.stars)}
          </Text>
        </View>
      </View>
      <Text>{review.text}</Text>
      {review.reply ? (
        <InnerBox>
          <Text variant="label" weight="semibold" color="white">
            {`Reply from ${cafeName}`}
          </Text>
          <Text variant="small">{review.reply}</Text>
        </InnerBox>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    gap: space[6],
    paddingBottom: space[8],
  },
  top: {
    minHeight: tapTarget.regular,
    paddingHorizontal: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[1],
  },
  topTitle: {
    flexShrink: 1,
    textAlign: 'center',
  },
  topButton: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
  },
  pressed: {
    backgroundColor: colors.surfaceInner,
  },
  photos: {
    gap: space[3],
  },
  photo: {
    height: size.photoHeight,
    paddingHorizontal: space[4],
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderStyle: 'dashed',
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
  },
  centre: {
    textAlign: 'center',
  },
  about: {
    gap: 14,
  },
  nameRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[2],
    rowGap: space[1],
  },
  shrink: {
    flexShrink: 1,
  },
  lines: {
    gap: 10,
  },
  section: {
    gap: space[3],
  },
  sectionHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  link: {
    minHeight: tapTarget.regular,
    minWidth: tapTarget.regular,
    justifyContent: 'center',
  },
  week: {
    paddingVertical: space[1],
    paddingHorizontal: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  weekRow: {
    paddingVertical: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  weekHours: {
    flexShrink: 1,
    textAlign: 'right',
  },
  divider: {
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
  card: {
    padding: space[4],
    gap: 14,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  yourCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
    rowGap: space[1],
  },
  box: {
    padding: space[4],
    gap: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  ratingHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  parts: {
    gap: 10,
  },
  part: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  partLabel: {
    // At least the canvas's 90, and wider with large text, so a word never breaks.
    minWidth: size.scoreLabel,
  },
  bar: {
    flex: 1,
    minWidth: space[10],
    height: size.scoreBar,
    borderRadius: size.scoreBar / 2,
    backgroundColor: colors.surfaceInner,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: size.scoreBar / 2,
    backgroundColor: colors.white,
  },
  partValue: {
    minWidth: size.scoreValue,
    textAlign: 'right',
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  tag: {
    paddingVertical: space[1],
    paddingHorizontal: 10,
    borderRadius: radii.chip,
    backgroundColor: colors.surfaceInner,
  },
  reviewHead: {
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
  reviewWho: {
    flex: 1,
  },
  stars: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  action: {
    paddingVertical: space[3],
    gap: 10,
    backgroundColor: colors.bg,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
});
