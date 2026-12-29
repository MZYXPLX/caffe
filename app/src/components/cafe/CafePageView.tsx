// The full café page (canvas 4e): photos, the café, its hours, the punch card, rating and rank,
// and reviews, with the one main action kept above the tab bar.
import { ChevronLeft, Clock, ImageIcon, MapPin, Phone, Share } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CafePage } from '../../data';
import {
  hasCard,
  hoursText,
  isHere,
  isRanked,
  mainAction,
  RANKED_FROM_REVIEWS,
  walkText,
  type MainAction,
} from '../../lib/cafe';
import { knownPunches } from '../../lib/map/cafes';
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
import { ScreenScroll } from '../ScreenScroll';
import { Button, Heading, Icon, InnerBox, MiniPunchRow, Text } from '../ui';
import { CafeHero, cafeHeroHeight } from './CafeHero';
import { ReviewBlock } from './ReviewBlock';
import { WalkIns, walkInsOf } from './WalkIns';
import { CafeChips, DetailLine, HereLine, MainActionButton } from './parts';

export type CafePageActions = {
  onBack: () => void;
  onShare: () => void;
  /** Left out for a café with no phone number. */
  onCall?: () => void;
  onCard: () => void;
  onReviews: () => void;
  onWriteReview: () => void;
  onAction: (action: MainAction) => void;
  onEvent: (eventId: string) => void;
};

export function CafePageView({ page, ...actions }: { page: CafePage } & CafePageActions) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const { cafe, clock, position, details } = page;
  const here = isHere(position, cafe);
  const action = mainAction(position, cafe, clock, page.events);
  const address = [details.address, here ? null : walkText(cafe.walkMinutes)]
    .filter(Boolean)
    .join(' · ');
  const pad = { paddingHorizontal: gutter };

  return (
    <View testID="cafe-page" style={styles.screen}>
      <ScreenScroll headerHeight={cafeHeroHeight(width)} contentContainerStyle={styles.content}>
        <View>
          <CafeHero cafe={cafe} now={clock} width={width} />
          <View style={[styles.top, { top: insets.top }]}>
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
        </View>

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
          {actions.onCall ? (
            <Button
              variant="secondary"
              size="compact"
              icon={Phone}
              label={`Call ${cafe.shortName}`}
              onPress={actions.onCall}
            />
          ) : null}
        </View>

        {walkInsOf(page.events ?? []).length ? (
          <View style={[styles.section, pad]}>
            <WalkIns events={page.events ?? []} onEvent={actions.onEvent} />
          </View>
        ) : null}

        {details.photos.length ? (
          <Photos captions={details.photos} cafe={cafe.shortName} gutter={gutter} width={width} />
        ) : null}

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

        {hasCard(cafe) ? (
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
                  <MiniPunchRow
                    punches={knownPunches(cafe)}
                    slots={cafe.slots}
                    testID="cafe-page-card"
                  />
                </View>
              )}
            </View>
          </Section>
        ) : null}

        <Section title="Rating and rank" gutter={gutter}>
          <Rating page={page} />
        </Section>

        <Section title="Reviews" gutter={gutter}>
          {details.reviews.map((review) => (
            <ReviewBlock key={review.id} review={review} cafeName={cafe.name} />
          ))}
          {cafe.reviews > 0 ? (
            <Button
              variant="secondary"
              size="compact"
              label={cafe.reviews === 1 ? 'See the review' : `See all ${cafe.reviews} reviews`}
              onPress={actions.onReviews}
            />
          ) : null}
          {!isRanked(cafe) ? (
            <View style={styles.box} testID="cafe-first-review">
              <Text variant="small" color="textMuted">
                {cafe.reviews === 0
                  ? `No reviews yet. Checked in at ${cafe.shortName} in the last 30 days? Be the first to review it.`
                  : `${cafe.shortName} is new here. Checked in in the last 30 days? Add your review.`}
              </Text>
              <Button
                variant="secondary"
                size="compact"
                label="Write a review"
                onPress={actions.onWriteReview}
              />
            </View>
          ) : null}
        </Section>
      </ScreenScroll>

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

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    gap: space[6],
    paddingBottom: space[8],
  },
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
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
