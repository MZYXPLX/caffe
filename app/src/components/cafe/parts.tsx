// Pieces the café sheet and the full café page share (boards 8.1 to 8.27).
import type { LucideIcon } from 'lucide-react-native';
import {
  Check,
  ChevronDown,
  ChevronRight,
  MapPin,
  MapPinCheck,
  Navigation,
  ScanLine,
  Star,
} from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import type { MapCafe, Place } from '../../data';
import {
  cafeButtons,
  cardWords,
  hasCard,
  isRanked,
  NO_CARD_HERE,
  rankText,
  reviewsText,
  statusChip,
  thanksForAsking,
  visitsText,
  type CafeButton,
} from '../../lib/cafe';
import {
  DIRECTIONS_ERROR,
  routeLabel,
  routeSpokenLabel,
  useWalkingDirections,
} from '../../lib/directions';
import { colors, gutter, radii, space, tapTarget, type ColorToken } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import {
  Button,
  Heading,
  Icon,
  InnerBox,
  PressableScale,
  PunchCups,
  StatusChip,
  Text,
  useLargeText,
} from '../ui';
import type { BeingHere } from '../checkIn/useBeingHere';
import { HereProblemLine } from './BeingHere';
import { Part } from './surface/Part';
import type { CafeActions } from './useCafeActions';

/** Open, Closing soon or Closed; nothing on hours that nobody confirmed. */
export function CafeChip({ cafe, now }: { cafe: MapCafe; now: number }) {
  const status = statusChip(cafe, now);
  return status ? (
    <Part name="chip" style={styles.chip}>
      <StatusChip status={status} testID={`chip-${status}`} />
    </Part>
  ) : null;
}

/** A line of small text after an 18px icon: hours, address. */
export function DetailLine({
  icon,
  iconColor = 'white',
  weight,
  text,
  testID,
}: {
  icon: LucideIcon;
  iconColor?: ColorToken;
  weight?: 'regular' | 'semibold';
  text: string;
  testID?: string;
}) {
  return (
    <View style={styles.line}>
      <Icon icon={icon} size="detail" color={iconColor} />
      <Text variant="small" weight={weight} tabular style={styles.words} testID={testID}>
        {text}
      </Text>
    </View>
  );
}

const Dot = () => (
  <Text variant="small" color="textMuted">
    ·
  </Text>
);

/** A phone of 360 px or less (8.26). */
export const useNarrow = () => useWindowDimensions().width <= gutter.narrowMaxWidth;

/**
 * The rating as one line under the name: "4.6 · #2 in Gulberg · 128 reviews". A tap goes to Rating and
 * rank. Under 5 reviews "New · not ranked yet", never a score. `visits` adds the line with how many
 * people came (8.6), `short` leaves the reviews to the page (8.27).
 */
export function RatingLine({
  cafe,
  visits = false,
  short = false,
  onPress,
}: {
  cafe: MapCafe;
  visits?: boolean;
  short?: boolean;
  onPress: () => void;
}) {
  const close = useNarrow() ? styles.close : null;
  // Where a part starts across the line: one that starts no further than the part before it is on the next
  // line, and then no dot stands loose at the end of this one.
  const [starts, setStarts] = useState<Record<string, number>>({});
  const starting = (part: string) => (event: LayoutChangeEvent) => {
    const { x } = event.nativeEvent.layout;
    setStarts((was) => (was[part] === x ? was : { ...was, [part]: x }));
  };
  const dot = (part: string, next: string) => (
    <View style={starts[next]! <= starts[part]! ? styles.gone : null} testID={`dot-${part}`}>
      <Dot />
    </View>
  );
  const came = visits ? visitsText(cafe) : null;
  const cameLine = came ? (
    <Part>
      <Text variant="small" color="textMuted" tabular testID="cafe-visits">
        {came}
      </Text>
    </Part>
  ) : null;
  if (!isRanked(cafe) || cafe.rating === null) {
    return (
      <View style={styles.ratingNew} accessible testID="cafe-rating-line">
        <Part name="rating" style={styles.ratingRow}>
          <Icon icon={Star} size="inline" color="white" />
          <Text weight="semibold">New</Text>
          <Dot />
          <Text variant="small" color="textMuted">
            not ranked yet
          </Text>
        </Part>
        {cameLine}
      </View>
    );
  }
  const rank = rankText(cafe);
  const spoken = [`Rated ${cafe.rating.toFixed(1)} out of 5`, rank, reviewsText(cafe.reviews), came]
    .filter(Boolean)
    .join(', ');
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${spoken}. Go to rating and rank`}
      onPress={onPress}
      style={[styles.rating, came ? null : styles.ratingAlone]}
      testID="cafe-rating-line"
    >
      <Part name="rating" style={[styles.ratingRow, close]}>
        <View style={[styles.ratingPart, close]} onLayout={starting('rating')}>
          <Icon icon={Star} size="inline" color="white" fill="white" />
          <Text variant="rating" weight="semibold" color="white" tabular>
            {cafe.rating.toFixed(1)}
          </Text>
          {rank || !short ? dot('rating', rank ? 'rank' : 'reviews') : null}
        </View>
        {rank ? (
          <View style={[styles.ratingPart, close]} onLayout={starting('rank')}>
            <Text weight="semibold" tabular style={styles.words}>
              {rank}
            </Text>
            {short ? null : dot('rank', 'reviews')}
          </View>
        ) : null}
        {short ? null : (
          <View style={[styles.ratingPart, close]} onLayout={starting('reviews')}>
            <Text variant="small" color="textMuted" tabular>
              {reviewsText(cafe.reviews)}
            </Text>
            <Icon icon={ChevronDown} size="small" color="textMuted" />
          </View>
        )}
      </Part>
      {cameLine}
    </PressableScale>
  );
}

/** Whether the café is asked how far it is with location off: not where the person is checked in. */
export const asksForLocation = (position: Place | null, checkedIn: boolean) =>
  position === null && !checkedIn;

/** With location off: the one line that turns it on, over the two buttons. */
export function LocationLine({ onTurnOn }: { onTurnOn: () => void }) {
  return (
    <PressableScale
      accessibilityRole="button"
      onPress={onTurnOn}
      style={styles.location}
      testID="cafe-turn-on-location"
    >
      <Icon icon={MapPin} size="detail" />
      <Text variant="small" weight="semibold" style={styles.words}>
        Turn on location to see how far it is
      </Text>
    </PressableScale>
  );
}

/**
 * The café's buttons (`cafeButtons`), side by side, and one under the other with large text. `one` keeps
 * the main one alone, on the sheet with large text (8.27). `only`: this one and nothing else (9.6). Route
 * opens Google Maps with the walk here, and says so in the danger colour if it could not.
 */
export function CafeButtons({
  cafe,
  position,
  actions,
  here,
  onCheckIn,
  onTurnOnLocation,
  one = false,
  rest = false,
  only,
  asks = true,
}: {
  cafe: MapCafe;
  position: Place | null;
  actions: Pick<CafeActions, 'onShowCard' | 'onPlan' | 'onStart' | 'onOpenHangout' | 'planError'>;
  here: Pick<BeingHere, 'mine' | 'problem'>;
  onCheckIn: () => void;
  onTurnOnLocation: () => void;
  one?: boolean;
  /** The second one alone, where the main one stands apart from it at the foot. */
  rest?: boolean;
  only?: CafeButton;
  /** Whether the line that turns location on stands over them, or elsewhere on the page. */
  asks?: boolean;
}) {
  const directions = useWalkingDirections();
  const large = useLargeText();
  const narrow = useNarrow();
  const checkedIn = here.mine?.cafe.id === cafe.id;
  const hangoutOn = checkedIn && !!here.mine?.hangout;
  const buttons = only ? [only] : cafeButtons(position, cafe, checkedIn, hangoutOn);
  const draw = (button: CafeButton, i: number) => {
    const { label, spoken, icon, onPress } = {
      showCard: {
        label: 'Show my card',
        spoken: undefined,
        icon: ScanLine,
        onPress: actions.onShowCard,
      },
      checkIn: {
        label: 'Check in',
        spoken: `Check in at ${cafe.name}`,
        icon: i === 0 ? MapPinCheck : undefined,
        onPress: onCheckIn,
      },
      route: {
        label: routeLabel(cafe.walkMinutes),
        spoken: routeSpokenLabel(cafe.name, cafe.walkMinutes),
        icon: Navigation,
        onPress: () => void directions.open(cafe),
      },
      plan: {
        label: 'Plan a hangout',
        spoken: `Plan a hangout at ${cafe.name}`,
        icon: undefined,
        onPress: actions.onPlan,
      },
      start: {
        label: 'Start a hangout',
        spoken: `Start a hangout at ${cafe.name}`,
        icon: undefined,
        onPress: actions.onStart,
      },
      openHangout: {
        label: 'Open your hangout',
        spoken: `Open your hangout at ${cafe.name}`,
        icon: undefined,
        onPress: actions.onOpenHangout,
      },
    }[button];
    // The one with an icon needs more of the row at 360 (8.26).
    const share = large ? null : [styles.half, narrow && icon ? styles.wider : null];
    return (
      <Part
        key={button}
        name={rest ? undefined : i === 0 ? 'main' : 'second'}
        group={5}
        wider
        style={share}
      >
        <Button
          variant={
            i === 0 && button !== 'start' && button !== 'openHangout' ? 'primary' : 'secondary'
          }
          label={label}
          accessibilityLabel={spoken}
          icon={icon}
          onPress={onPress}
          testID={i === 0 ? 'cafe-main-action' : 'cafe-second-action'}
          style={[styles.button, narrow && !large ? styles.narrow : null]}
        />
      </Part>
    );
  };
  if (rest) return buttons[1] ? draw(buttons[1], 1) : null;
  const error = directions.failed ? DIRECTIONS_ERROR : actions.planError;
  return (
    <View style={styles.buttons}>
      {asks && asksForLocation(position, checkedIn) ? (
        <Part name="location" group={5}>
          <LocationLine onTurnOn={onTurnOnLocation} />
        </Part>
      ) : null}
      <HereProblemLine problem={here.problem} cafeId={cafe.id} />
      {error ? (
        <ErrorLine text={error} testID={directions.failed ? 'route-error' : 'plan-error'} />
      ) : null}
      <View style={[styles.buttonRow, large ? styles.stacked : null]}>
        {(one ? buttons.slice(0, 1) : buttons).map(draw)}
      </View>
    </View>
  );
}

/**
 * The person's punch card at this café as cups, and how far the reward is, in pink; it opens the card.
 * A café whose card they do not hold shows the cups still to come and what a full card gives, in the
 * plain text colour. `gives` is what a full card gives in the café's words: the page has it, in a card
 * with a title (8.6); without it this is the sheet's row (8.1).
 */
export function CardHere({
  cafe,
  gives,
  roomy = false,
  onCard,
}: {
  cafe: MapCafe & { slots: number };
  gives?: string | null;
  /** Home scrolls, so with large text the count goes under the line, in full (7.41). */
  roomy?: boolean;
  onCard: () => void;
}) {
  const large = useLargeText();
  const page = gives !== undefined;
  const card = cardWords(cafe, gives ?? undefined);
  const color = card.held ? 'pink' : 'text';
  const count = card.count ? (
    <Text variant="small" weight="semibold" color="pink" tabular>
      {card.count}
    </Text>
  ) : null;
  const more = card.held ? <Icon icon={ChevronRight} size={page ? 'regular' : 'inline'} /> : null;
  const inside = (
    <>
      {page ? (
        <View style={styles.cardRow}>
          <Heading level="section" accessibilityRole="none">
            Punch card
          </Heading>
          <View style={styles.cardEnd}>
            {count}
            {more}
          </View>
        </View>
      ) : null}
      <PunchCups have={card.have} total={cafe.slots} tile={page ? 52 : 44} next={card.held} />
      {page ? (
        <View style={styles.cardRow}>
          {card.held ? (
            <Text weight="semibold" color={color} tabular style={styles.words}>
              {card.line}
            </Text>
          ) : null}
          <Text
            variant={card.held ? 'small' : 'body'}
            weight={card.held ? 'regular' : 'semibold'}
            tabular
            style={styles.words}
          >
            {card.held && !large ? card.gives.replace(' punches', '') : card.gives}
          </Text>
        </View>
      ) : (
        <View style={large && roomy ? styles.cardUnder : styles.cardRow}>
          <Text
            variant="small"
            weight="semibold"
            color={color}
            tabular
            style={large && roomy ? null : styles.words}
          >
            {large && !roomy && card.short ? card.short : card.line}
          </Text>
          {large && !roomy ? null : (
            <View style={styles.cardEnd}>
              {count}
              {more}
            </View>
          )}
        </View>
      )}
    </>
  );
  const look = page ? styles.cardPage : styles.cardSheet;
  const testID = page ? 'cafe-page-card' : 'cafe-sheet-card';
  return card.held ? (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${card.spoken}${page ? ` ${card.givesSpoken}.` : ''} Opens the card`}
      onPress={onCard}
      style={look}
      testID={testID}
    >
      {inside}
    </PressableScale>
  ) : (
    <View accessible accessibilityLabel={card.spoken} style={look} testID={testID}>
      {inside}
    </View>
  );
}

/** "Ask for a punch card here", and the thanks that stay in its place (8.14 to 8.16). */
export function AskForCard({
  cafe,
  actions,
  page = false,
}: {
  cafe: MapCafe;
  actions: Pick<CafeActions, 'onAsk' | 'asked' | 'askError'>;
  /** The page has a card with a title; the sheet one box to tap. */
  page?: boolean;
}) {
  const { onAsk, asked, askError } = actions;
  const large = useLargeText();
  if (hasCard(cafe)) return null;
  const thanks = (
    <View style={styles.thanks} accessible testID="card-asked">
      <Icon icon={Check} size="inline" />
      <Text variant="small" style={styles.words}>
        {thanksForAsking(cafe.name)}
      </Text>
    </View>
  );
  const error = askError && !asked ? <ErrorLine text={askError} testID="ask-card-error" /> : null;
  if (page) {
    return (
      <View style={styles.cardPage}>
        <Heading level="section">{NO_CARD_HERE}</Heading>
        {asked ? (
          thanks
        ) : (
          <>
            {error}
            <Button
              variant="secondary"
              size="compact"
              label={ASK}
              onPress={onAsk}
              testID="ask-card"
            />
          </>
        )}
      </View>
    );
  }
  return (
    <>
      {error}
      {asked ? (
        <InnerBox style={styles.askBox}>
          {/* With the largest text the thanks alone fill the sheet. */}
          {large ? null : <Text variant="small">{NO_CARD_HERE}</Text>}
          {thanks}
        </InnerBox>
      ) : (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`${NO_CARD_HERE}. ${ASK}`}
          onPress={onAsk}
          style={[styles.askTap, styles.askBox]}
          testID="ask-card"
        >
          <Text variant="small">{NO_CARD_HERE}</Text>
          <Text variant="small" weight="semibold">
            {ASK}
          </Text>
        </PressableScale>
      )}
    </>
  );
}
const ASK = 'Ask for a punch card here';

export const styles = StyleSheet.create({
  // Level with the name as it looks: its letters stand low in their line.
  chip: {
    marginTop: space[2],
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  words: {
    flexShrink: 1,
  },
  rating: {
    minHeight: tapTarget.regular,
    justifyContent: 'center',
    gap: 2,
  },
  // On the sheet the line is as tall as its words, and the 48 of its target reach over the gaps.
  ratingAlone: {
    paddingVertical: 11,
    marginVertical: -11,
  },
  ratingNew: {
    gap: 2,
  },
  ratingRow: {
    minHeight: 26,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 6,
  },
  ratingPart: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  // Closer together at 360, so that all of it is on one line (8.26).
  close: {
    columnGap: 4,
  },
  gone: {
    opacity: 0,
  },
  location: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  buttons: {
    gap: 10,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  stacked: {
    flexDirection: 'column',
  },
  // Little side padding, so that both keep to one line at 360 (8.26).
  button: {
    flexGrow: 1,
    paddingHorizontal: space[1],
  },
  half: {
    flex: 1,
  },
  wider: {
    flex: 1.25,
  },
  narrow: {
    paddingHorizontal: 0,
  },
  cardSheet: {
    gap: space[2],
  },
  cardPage: {
    padding: space[4],
    gap: 14,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  cardUnder: {
    alignItems: 'flex-start',
    gap: space[1],
  },
  cardRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
    rowGap: space[1],
  },
  cardEnd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  thanks: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  askTap: {
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  askBox: {
    minHeight: tapTarget.regular,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 2,
  },
});
