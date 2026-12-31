// What stays under Home's scene, as quiet rows with a line between them and no box (7.1, 7.35): rewards, the
// next event, their cards.
import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { HomeEvent, PunchCard } from '../../data';
import { walkText } from '../../lib/cafe';
import { clock, daysBetween, shortDay } from '../../lib/dates';
import { hasTicket, type HomeReward } from '../../lib/homeFirst';
import { lahore } from '../../lib/lahore';
import { borderWidth, colors, space, tapTarget } from '../../theme';
import { shortWhen } from '../communities/format';
import {
  CafeIcon,
  CommunityMark,
  Heading,
  Icon,
  MiniPunchRow,
  NotYet,
  PressableScale,
  spokenCount,
  Text,
  useLargeText,
} from '../ui';

/** A café in a row: the boards crop its drawing to 60 wide. */
const PICTURE = 60;

export function Row({
  first,
  picture,
  label,
  onPress,
  children,
  end,
  testID,
}: {
  first: boolean;
  picture: ReactNode;
  /** What a screen reader says: the row's words in one sentence. */
  label: string;
  onPress: () => void;
  children: ReactNode;
  /** A second thing to tap, in place of the arrow; under the words with large text. */
  end?: ReactNode;
  testID: string;
}) {
  const large = useLargeText();
  return (
    <View style={[styles.line, first ? null : styles.divided, large ? styles.wraps : null]}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={[styles.row, large ? styles.whole : null]}
        testID={testID}
      >
        <View
          style={styles.picture}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {picture}
        </View>
        <View style={styles.words}>{children}</View>
        {end ? null : <Icon icon={ChevronRight} size="inline" color="textMuted" />}
      </PressableScale>
      {end}
    </View>
  );
}

/** "Tonight, 9 pm", "Sat 31 Oct, 9 pm", and once it began "On now, until 11 pm". */
export function whenText(event: HomeEvent, now: Date): string {
  const start = new Date(event.startsAt);
  if (event.dayOnly) return shortWhen(start, now, true);
  if (start <= now) return `On now, until ${clock(new Date(event.endsAt))}`;
  const days = daysBetween(now, start);
  const day =
    days === 0
      ? lahore(start).hour >= 17
        ? 'Tonight'
        : 'Today'
      : days === 1
        ? 'Tomorrow'
        : shortDay(start);
  return `${day}, ${clock(start)}`;
}

function RewardRow({
  reward,
  first,
  onOpen,
}: {
  reward: HomeReward;
  first: boolean;
  onOpen: () => void;
}) {
  const title = `${reward.item} at ${reward.cafe.name}`;
  const where = reward.here ? "You're here" : walkText(reward.walkMinutes);
  return (
    <Row
      first={first}
      picture={<CafeIcon cafe={reward.cafe} tone="pink" width={PICTURE} rewardReady />}
      label={[title, 'reward ready', where].filter(Boolean).join(', ')}
      onPress={onOpen}
      testID="home-reward"
    >
      <Text weight="semibold">{title}</Text>
      <Text variant="small" color="pink">
        Reward ready
      </Text>
      {where ? (
        <Text variant="small" color="textMuted" tabular>
          {where}
        </Text>
      ) : null}
    </Row>
  );
}

function EventRow({
  event,
  now,
  first,
  onOpen,
  onTicket,
}: {
  event: HomeEvent;
  now: Date;
  first: boolean;
  onOpen: () => void;
  onTicket: () => void;
}) {
  const large = useLargeText();
  const when = whenText(event, now);
  const where = event.verification ? 'Verify to see where' : event.cafe.shortName;
  const part = event.hosting ? "You're hosting" : event.checkedIn ? "You're in" : "You're going";
  return (
    <Row
      first={first}
      picture={<CommunityMark id={event.community.id} name={event.community.name} size="card" />}
      label={`${event.title}, ${event.community.name}, ${when.toLowerCase()}, ${
        event.verification ? where.toLowerCase() : `at ${event.cafe.name}`
      }. ${part}`}
      onPress={onOpen}
      end={
        hasTicket(event) ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`Open my ticket for ${event.title}`}
            onPress={onTicket}
            style={[styles.ticket, large ? styles.ticketUnder : null]}
            testID="home-event-ticket"
          >
            <Text variant="small" weight="semibold">
              Ticket
            </Text>
            <Icon icon={ChevronRight} size="small" />
          </PressableScale>
        ) : undefined
      }
      testID="home-event"
    >
      <Text weight="semibold">{event.title}</Text>
      <Text variant="small" tabular>{`${when} · ${where}`}</Text>
      <Text variant="small" color="textMuted">
        {part}
      </Text>
    </Row>
  );
}

/** Rewards, then the next event. Null for rewards: a kept copy cannot say whether they still wait. */
export function ComingUp({
  rewards,
  event,
  now,
  onReward,
  onEvent,
  onTicket,
}: {
  rewards: HomeReward[] | null;
  event: HomeEvent | null;
  now: Date;
  onReward: (reward: HomeReward) => void;
  onEvent: (event: HomeEvent) => void;
  onTicket: (eventId: string) => void;
}) {
  if (rewards?.length === 0 && !event) return null;
  return (
    <View testID="home-coming-up">
      {rewards ? (
        rewards.map((reward, i) => (
          <RewardRow
            key={reward.id}
            reward={reward}
            first={i === 0}
            onOpen={() => onReward(reward)}
          />
        ))
      ) : (
        <NotYet width="100%" height={ROW_HEIGHT - space[4]} style={styles.notYet} />
      )}
      {event ? (
        <EventRow
          event={event}
          now={now}
          first={rewards?.length === 0}
          onOpen={() => onEvent(event)}
          onTicket={() => onTicket(event.id)}
        />
      ) : null}
    </View>
  );
}

/**
 * Two cards at most; the rest are behind "All 4". A card whose reward waits is a new one at 0: the reward is a
 * row of its own (7.38).
 */
export function YourCards({
  cards,
  other,
  count,
  onOpen,
  onAll,
}: {
  cards: PunchCard[];
  other: boolean;
  /** Every card they have. */
  count: number;
  onOpen: (card: PunchCard) => void;
  onAll: () => void;
}) {
  const large = useLargeText();
  if (cards.length === 0) return null;
  return (
    <View testID="home-cards">
      <View style={styles.header}>
        <Heading level="section" style={styles.title}>
          {other ? 'Your other cards' : 'Your cards'}
        </Heading>
        {count > cards.length ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`All ${count} punch cards`}
            onPress={onAll}
            style={[styles.all, large ? styles.allLarge : null]}
            testID="home-all-cards"
          >
            <Text variant="small" weight="semibold">
              {`All ${count}`}
            </Text>
          </PressableScale>
        ) : null}
      </View>
      {cards.map((card, i) => {
        const punches = card.punches === card.slots ? 0 : card.punches;
        return (
          <Row
            key={card.cafe.id}
            first={i === 0}
            picture={<CafeIcon cafe={card.cafe} tone="pink" width={PICTURE} />}
            label={[card.cafe.name, punches === null ? null : spokenCount(punches, card.slots)]
              .filter(Boolean)
              .join(', ')}
            onPress={() => onOpen(card)}
            testID="home-card"
          >
            <Text weight="semibold">{card.cafe.name}</Text>
            <MiniPunchRow punches={punches} slots={card.slots} oneLine />
          </Row>
        );
      })}
    </View>
  );
}

const ROW_HEIGHT = 84;

export const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: space[2],
  },
  wraps: {
    flexWrap: 'wrap',
  },
  divided: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  row: {
    flex: 1,
    minWidth: 0,
    minHeight: ROW_HEIGHT,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  // The whole line, so that what comes after it goes under it.
  whole: {
    flex: 0,
    flexBasis: '100%',
  },
  picture: {
    width: PICTURE,
    alignItems: 'center',
  },
  words: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  ticket: {
    minWidth: tapTarget.regular,
    minHeight: tapTarget.regular,
    paddingLeft: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  ticketUnder: {
    width: '100%',
    marginTop: -space[2],
    paddingLeft: PICTURE + 14,
  },
  notYet: {
    marginVertical: space[2],
  },
  header: {
    marginBottom: space[1],
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  title: {
    flexShrink: 1,
  },
  all: {
    minWidth: tapTarget.regular,
    minHeight: tapTarget.regular,
    marginVertical: -11,
    paddingLeft: space[4],
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  // It can go under the title: level with it, and clear of it.
  allLarge: {
    marginVertical: 0,
    paddingLeft: 0,
    alignItems: 'flex-start',
  },
});
