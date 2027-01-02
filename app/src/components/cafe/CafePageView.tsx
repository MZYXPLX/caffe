// The full café page (8.6, 8.14, 8.15, 8.24, 8.25): the café on its street, its rating and who came, its
// own words, photos, the punch card or the question for one, reviews, and its hours at the end. Its two
// buttons stay above the tab bar while the page scrolls.
import { ChevronLeft, Clock, ImageIcon, MapPin, Phone, Share } from 'lucide-react-native';
import { useEffect, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CafePage } from '../../data';
import {
  hasCard,
  isHere,
  isRanked,
  NOT_CONFIRMED,
  RANKED_FROM_REVIEWS,
  reviewsText,
  todayText,
  walkText,
} from '../../lib/cafe';
import { atTheDoor, type AtCafe } from '../../lib/beingHere';
import { fadeTo } from '../../lib/motion';
import { useReduceMotion } from '../../lib/useReduceMotion';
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
import { Button, Heading, Icon, PressableScale, Text, useLargeText } from '../ui';
import type { BeingHere } from '../checkIn/useBeingHere';
import { ROOMY_HEIGHT } from '../counter/PinnedActions';
import { HereLine } from './BeingHere';
import { CafeHero, cafeHeroHeight } from './CafeHero';
import { ReviewBlock } from './ReviewBlock';
import { WalkIns, walkInsOf } from './WalkIns';
import {
  AskForCard,
  asksForLocation,
  CafeButtons,
  CafeChip,
  CardHere,
  DetailLine,
  LocationLine,
  RatingLine,
} from './parts';
import { Ground, Part, useFirst, useStage } from './surface/Part';
import { ComesLast } from './surface/Hero';
import type { CafeActions } from './useCafeActions';

/** A photo's box, as board 8.6 draws it. */
export const PHOTO = { width: 240, height: 150 } as const;

export type CafePageActions = {
  onBack: () => void;
  onShare: () => void;
  /** Left out for a café with no phone number. */
  onCall?: () => void;
  onReviews: () => void;
  onWriteReview: () => void;
  onEvent: (eventId: string) => void;
  /** After walking in: the ticket for the door. */
  onTicket: (eventId: string) => void;
  onTurnOnLocation: () => void;
  /** "Is this your café?": null until the team has a WhatsApp number, as on Help (7.10). */
  onIsYours: (() => void) | null;
};

export function CafePageView({
  page,
  cafeActions,
  at,
  here,
  onCheckIn,
  startAt,
  saved,
  waits = null,
  brief = false,
  away = false,
  scroller,
  ...actions
}: {
  page: CafePage;
  /** The buttons it shares with the sheet. */
  cafeActions: CafeActions;
  /** Who is at this café. */
  at: AtCafe;
  here: BeingHere;
  onCheckIn: () => void;
  /** Opens with Rating and rank in view: a tap on the rating on the sheet. */
  startAt?: 'rating';
  /** "No internet", for a page with no room for it at its foot: it comes first on the page then. */
  saved?: ReactNode;
  /** The café is known from the map and the rest is still being read, or could not be: this stands for it. */
  waits?: ReactNode;
  /** On its way over the map: only what the screen shows of it, and the rest once it is there. */
  brief?: boolean;
  /**
   * Laid out over the map and not to be seen yet: no scroll bar. Android fades one that nobody sees too, and draws
   * the whole screen again for it.
   */
  away?: boolean;
  /** To scroll it back to its top. */
  scroller?: RefObject<ComponentRef<typeof ScrollView> | null>;
} & CafePageActions) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const large = useLargeText();
  // All that stands still at the foot would leave a strip of the page: only the main button stays there.
  const crowded = large && height < ROOMY_HEIGHT;
  const gutter = screenGutter(width);
  const { cafe, clock, position, details } = page;
  const near = at.mine !== null || isHere(position, cafe);
  const address = [details.address, near ? "You're here" : walkText(cafe.walkMinutes)]
    .filter(Boolean)
    .join(' · ');
  const pad = { paddingHorizontal: gutter };
  const buttons = {
    cafe,
    position,
    actions: cafeActions,
    here,
    onCheckIn,
    onTurnOnLocation: actions.onTurnOnLocation,
  };
  const still = useReduceMotion() !== false;

  const stage = useStage();
  const own = useRef<ComponentRef<typeof ScrollView>>(null);
  const scroll = scroller ?? own;
  /** Where Rating and rank begins, once it is laid out. */
  const rating = useRef<number | null>(null);
  const start = useRef(startAt);
  const toRating = (animated: boolean) => {
    if (rating.current === null) return;
    // Clear of the phone's clock.
    const y = Math.max(0, rating.current - insets.top - space[4]);
    scroll.current?.scrollTo({ y, animated });
  };

  // Words that were still to be read when the page came up fade into the place that was left for them.
  const reading = waits !== null;
  const readYet = useSharedValue(reading ? 0 : 1);
  useEffect(() => {
    if (!reading && readYet.get() < 1) readYet.set(fadeTo(1));
  }, [reading, readYet]);
  const words = useAnimatedStyle(() => ({ opacity: readYet.value }));

  // A tap on the rating on the sheet, once this page has come up from it.
  const asked = useRef(startAt);
  useEffect(() => {
    if (asked.current === startAt) return;
    asked.current = startAt;
    if (startAt !== 'rating') return;
    // Still to come: then it begins there.
    if (rating.current === null) start.current = startAt;
    else toRating(!still);
  });

  return (
    <View testID="cafe-page" style={stage ? styles.onStage : styles.screen}>
      <Ground end="page" style={styles.ground} />
      <ScreenScroll
        ref={scroll}
        offset={stage?.scrolled}
        clear={stage !== null}
        headerHeight={cafeHeroHeight(width)}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={!away}
        testID="cafe-page-scroll"
      >
        <View>
          <CafeHero cafe={cafe} now={clock} width={width} people={atTheDoor(at, false)} />
          <ComesLast what="topBarIn" style={[styles.top, { top: insets.top }]}>
            <TopButton first label="Back" onPress={actions.onBack}>
              <Icon icon={ChevronLeft} />
            </TopButton>
            <Text weight="semibold" numberOfLines={1} style={styles.topTitle}>
              {cafe.name}
            </Text>
            <TopButton label="Share café" onPress={actions.onShare}>
              <Icon icon={Share} />
            </TopButton>
          </ComesLast>
        </View>

        <View style={[styles.about, pad]}>
          {crowded && saved ? <Part>{saved}</Part> : null}
          <View style={styles.nameRow}>
            <Part name="name" style={styles.shrink}>
              <Heading level="cafeName">{cafe.name}</Heading>
            </Part>
            <CafeChip cafe={cafe} now={clock} />
          </View>
          {at.mine || at.friends.length > 0 ? (
            <Part name="here" style={styles.about}>
              <HereLine at={at} here={here} onLetSee={() => void here.answer(true)} />
            </Part>
          ) : null}
          <RatingLine cafe={cafe} visits onPress={() => toRating(!still)} />
          {waits ? (
            <Part group={3}>{waits}</Part>
          ) : (
            <Animated.View style={[styles.about, words]}>
              {details.description ? (
                <Part group={3}>
                  <Text color="textMuted">{details.description}</Text>
                </Part>
              ) : null}
              <Part group={4} style={styles.lines}>
                <DetailLine icon={MapPin} iconColor="text" text={address} testID="cafe-address" />
                {crowded && asksForLocation(position, at.mine !== null) ? (
                  <LocationLine onTurnOn={actions.onTurnOnLocation} />
                ) : null}
                <DetailLine icon={Clock} text={todayText(cafe)} testID="cafe-today" />
              </Part>
              {/* As on the sheet, only the main button stays at the foot there: the words need the room. */}
              {crowded ? <CafeButtons {...buttons} rest /> : null}
              {actions.onCall ? (
                <Part group={5}>
                  <Button
                    variant="secondary"
                    size="compact"
                    icon={Phone}
                    label={`Call ${cafe.shortName}`}
                    onPress={actions.onCall}
                  />
                </Part>
              ) : null}
            </Animated.View>
          )}
        </View>
        {waits || brief ? null : (
          <>
            {walkInsOf(page.events ?? []).length ? (
              <Part group={5} style={[styles.section, pad]}>
                <WalkIns
                  events={page.events ?? []}
                  onEvent={actions.onEvent}
                  onTicket={actions.onTicket}
                />
              </Part>
            ) : null}

            {details.photos.length ? (
              <Part group={5}>
                <Photos
                  captions={details.photos}
                  cafe={cafe.shortName}
                  gutter={gutter}
                  width={width}
                />
              </Part>
            ) : null}

            <Part group={5} style={pad}>
              {hasCard(cafe) ? (
                <CardHere cafe={cafe} gives={details.rewardText} onCard={cafeActions.onCard} />
              ) : (
                <AskForCard cafe={cafe} actions={cafeActions} page />
              )}
            </Part>

            <Section
              title="Rating and rank"
              gutter={gutter}
              onTop={(y) => {
                rating.current = y;
                if (!start.current) return;
                start.current = undefined;
                // Once the page is as tall as it gets, else there is nothing yet to scroll to.
                requestAnimationFrame(() => toRating(false));
              }}
            >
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
              <FirstReview page={page} onWrite={actions.onWriteReview} />
            </Section>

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
                      style={[styles.weekHours, large ? styles.weekHoursLarge : null]}
                    >
                      {cafe.hoursConfirmed === false
                        ? `${row.hours} · ${NOT_CONFIRMED}`
                        : row.hours}
                    </Text>
                  </View>
                ))}
              </View>
            </Section>

            {!hasCard(cafe) && actions.onIsYours ? (
              <Part group={5}>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityHint="Opens a WhatsApp message to the Commotion team"
                  onPress={actions.onIsYours}
                  style={styles.isYours}
                  testID="is-this-your-cafe"
                >
                  <Text variant="small" color="textMuted">
                    Is this your café?
                  </Text>
                </PressableScale>
              </Part>
            ) : null}
          </>
        )}
      </ScreenScroll>

      <View style={[styles.foot, pad]}>
        <ComesLast what="footLineIn" style={styles.action} />
        <CafeButtons {...buttons} one={crowded} asks={!crowded} />
      </View>
      {here.sheets}
    </View>
  );
}

/** Under 5 reviews the part asks for one: from a scan of the card, or without one a check-in. */
function FirstReview({ page, onWrite }: { page: CafePage; onWrite: () => void }) {
  const { cafe, reviewAccess: access } = page;
  if (isRanked(cafe)) return null;
  // Staff, and somebody whose review the team removed, are not asked for one.
  const never = access?.kind === 'staff' || (access?.kind === 'noVisit' && access.needs === null);
  if (never && cafe.reviews > 0) return null;
  const been = hasCard(cafe) ? 'Had your card scanned' : 'Checked in';
  const none = cafe.reviews === 0;
  return (
    <View style={styles.box} testID="cafe-first-review">
      <Text variant="small" color="textMuted">
        {never
          ? 'No reviews yet.'
          : none
            ? `No reviews yet. ${been} at ${cafe.shortName} in the last 30 days? Be the first to review it.`
            : `${cafe.shortName} is new here. ${been} in the last 30 days? Add your review.`}
      </Text>
      {never ? null : (
        <Button variant="secondary" size="compact" label="Write a review" onPress={onWrite} />
      )}
    </View>
  );
}

function TopButton({
  label,
  first = false,
  onPress,
  children,
}: {
  label: string;
  /** Where a screen reader begins. */
  first?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  const begins = useFirst();
  return (
    <Pressable
      ref={first ? begins : undefined}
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
  onTop,
  children,
}: {
  title: string;
  gutter: number;
  /** Where on the page it begins. */
  onTop?: (y: number) => void;
  children: ReactNode;
}) {
  return (
    <Part
      group={5}
      style={[styles.section, { paddingHorizontal: gutter }]}
      onLayout={onTop ? (event) => onTop(event.nativeEvent.layout.y) : undefined}
      testID={onTop ? 'cafe-rating-section' : undefined}
    >
      <Heading level="section">{title}</Heading>
      {children}
    </Part>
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
  const photoWidth = Math.min(PHOTO.width, width - gutter - space[10]);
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
  const large = useLargeText();
  // Where there is no scan, a review comes from a check-in, so the page does not say "verified visit".
  const count = `${reviewsText(cafe.reviews)}${hasCard(cafe) ? ' from verified visits' : ''}`;
  if (!isRanked(cafe) || cafe.rating === null) {
    return (
      <View style={styles.box} testID="cafe-rating-new">
        <View style={styles.ratingHead}>
          <Text variant="headline" color="white" accessibilityRole="text">
            New
          </Text>
          <View style={styles.shrink}>
            <Text weight="semibold">Not ranked yet</Text>
            <Text variant="small" color="textMuted" tabular>
              {`${count}. Cafés are ranked from ${RANKED_FROM_REVIEWS}.`}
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
            {count}
          </Text>
        </View>
      </View>
      {parts.length ? (
        <View style={styles.parts}>
          {parts.map(([label, value]) => (
            <View
              key={label}
              style={[styles.part, large ? styles.partLarge : null]}
              accessible
              accessibilityLabel={`${label}, ${value.toFixed(1)} out of 5`}
            >
              <Text variant="small" style={large ? styles.partLabelLarge : styles.partLabel}>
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
  // The café's surface brings it: it stands on that until it is there.
  onStage: {
    flex: 1,
  },
  ground: {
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
  // As tall as the board draws it, and taller where large text needs it.
  photo: {
    minHeight: PHOTO.height,
    paddingVertical: space[3],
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
  // Under the days, where the two do not fit side by side.
  weekHoursLarge: {
    textAlign: 'left',
  },
  divider: {
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
  box: {
    padding: space[4],
    gap: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  ratingHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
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
  // The word on its own line, over its bar (8.25).
  partLarge: {
    flexWrap: 'wrap',
    rowGap: 0,
  },
  partLabelLarge: {
    width: '100%',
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
  isYours: {
    alignSelf: 'center',
    minHeight: tapTarget.regular,
    marginVertical: -space[2],
    paddingHorizontal: space[5],
    justifyContent: 'center',
  },
  foot: {
    paddingVertical: space[3],
  },
  action: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
});
