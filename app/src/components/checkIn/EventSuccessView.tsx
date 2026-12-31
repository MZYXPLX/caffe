// Checked in at an event: the barista's scan at the host café during an event. The
// event and its community, the punches (doubled when the café gives that), and the XP for the
// event and for drinks shown apart, in cyan. A scan with no drinks still counts as being there.
// In the frame of 9.3 and 9.4 until the tickets take its place (piece 5b): cups land one by one, then the
// XP counts up.
import { useEffect } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import type { CheckInVisit, EventCheckIn } from '../../data';
import {
  eventHeadline,
  eventPunchLine,
  eventXpLine,
  landPunches,
  noEventXpLine,
  type EventXpSplit,
} from '../../lib/checkIn';
import { clock } from '../../lib/dates';
import { LEADERBOARD_SHOWN } from '../../lib/firstVersion';
import { colors, radii, space, typeScale } from '../../theme';
import { Button, CommunityMark, CountUp, Heading, Text } from '../ui';
import {
  CardLanding,
  getRewardLabel,
  SuccessLayout,
  useSuccessMotion,
  xpAdded,
  xpLimitLine,
} from './SuccessView';

/** The visit's XP, split into the event's, the drinks' and a first visit's. */
export function splitEventXp(visit: CheckInVisit, check: EventCheckIn): EventXpSplit {
  const drinkCount = visit.xp.drinksCounted ?? visit.punches;
  const drinks = visit.xp.fromDrinks ?? 0;
  const event = check.xp;
  const challenges = visit.xp.fromChallenges ?? 0;
  return {
    event,
    drinks,
    drinkCount,
    firstVisit: Math.max(0, visit.xp.added - event - drinks - challenges),
    ...(challenges > 0 ? { challenges } : null),
  };
}

export function EventSuccessView({
  visit,
  check,
  onSeeCard,
  onSeeReward,
  onBackToEvent,
  onShare,
}: {
  visit: CheckInVisit;
  check: EventCheckIn;
  onSeeCard: () => void;
  onSeeReward: () => void;
  onBackToEvent: () => void;
  /** Given while punches of this order can be shared (D128). */
  onShare?: () => void;
}) {
  const { event } = check;
  const community = event.community.name;
  const added = visit.punches + check.bonusPunches;
  const land = landPunches(visit.card.punchesBefore, visit.card.slots, added, visit.card.nextSlots);
  const motion = useSuccessMotion(land.landed, land.rewards);
  const headline = eventHeadline(community, visit.cafe.name);
  const punchLine = eventPunchLine(visit.punches, check.bonusPunches);
  const { appear, settle } = motion;
  const arriving = useAnimatedStyle(() => ({
    opacity: appear.value,
    transform: [{ scale: settle.value }],
  }));

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(headline);
  }, [headline]);

  return (
    <Animated.View style={[styles.screen, arriving]} testID="check-in-event">
      <SuccessLayout
        visit={visit}
        pin={land.rewards > 0 ? 'star' : land.landed > 0 ? 'cup' : null}
        motion={motion}
        onClose={onBackToEvent}
        footer={
          <>
            {land.rewards > 0 ? (
              <Button
                label={getRewardLabel(visit.rewardItem)}
                onPress={onSeeReward}
                testID="see-reward"
              />
            ) : (
              <Button
                label={`See my ${visit.cafe.shortName} card`}
                onPress={onSeeCard}
                testID="see-card"
              />
            )}
            {onShare && land.rewards === 0 ? (
              <Button
                variant="quiet"
                label={land.landed === 1 ? 'Share it with a friend' : 'Share them with friends'}
                onPress={onShare}
                testID="success-share"
              />
            ) : null}
            <Button
              variant="quiet"
              label="Back to the event"
              onPress={onBackToEvent}
              testID="back-to-event"
            />
          </>
        }
      >
        <View style={styles.status} accessibilityRole="summary">
          <CommunityMark id={event.community.id} name={community} size="list" />
          <Heading level="cafeName" style={styles.centred}>
            {headline}
          </Heading>
          <Text variant="small" style={styles.centred}>
            {`Confirmed at the counter · ${clock(new Date(visit.at))}`}
          </Text>
        </View>

        <CardLanding
          visit={visit}
          land={land}
          motion={motion}
          note={
            punchLine ? (
              <Text variant="small" testID="event-punch-line">
                {punchLine}
              </Text>
            ) : null
          }
        />

        {LEADERBOARD_SHOWN ? (
          <>
            <EventXp
              visit={visit}
              check={check}
              start={motion.landed}
              reduceMotion={motion.reduceMotion}
            />
            <Text variant="label" color="textMuted">
              {`Counts toward ${community} on the community board.`}
            </Text>
          </>
        ) : null}
      </SuccessLayout>
    </Animated.View>
  );
}

/**
 * "+40 XP" counting up in cyan once the punches have landed, and where it came from beside it:
 * the event's and the drinks' apart. When the event paid none, the line under it says why.
 */
function EventXp({
  visit,
  check,
  start,
  reduceMotion,
}: {
  visit: CheckInVisit;
  check: EventCheckIn;
  start: boolean;
  reduceMotion: boolean | null;
}) {
  const split = splitEventXp(visit, check);
  const total = visit.xp.added;
  const from = eventXpLine(split);
  const why = noEventXpLine(check.noXp, check.event.community.name, visit.cafe.name);
  const limit = xpLimitLine(visit.punches, visit.xp.drinksCounted);
  // On the web the counting number is an input, which does not size to its text.
  const { fontScale } = useWindowDimensions();
  const width =
    Platform.OS === 'web'
      ? { width: Math.ceil(xpAdded(total).length * typeScale.body.fontSize * 0.62 * fontScale) }
      : undefined;
  const spoken = [`Plus ${total} XP`, from, why, limit].filter(Boolean).join('. ');
  return (
    <View style={styles.xp} testID="event-xp" accessible accessibilityLabel={spoken}>
      <CountUp
        from={0}
        to={total}
        start={start}
        reduceMotion={reduceMotion}
        format={xpAdded}
        color="cyan"
        style={width}
        testID="event-xp-added"
      />
      {from ? (
        <Text variant="small" color="cyan" tabular style={styles.xpFrom} testID="event-xp-split">
          {from}
        </Text>
      ) : null}
      {why ? (
        <Text variant="label" color="textMuted" style={styles.xpWhy} testID="event-no-xp">
          {why}
        </Text>
      ) : null}
      {limit ? (
        <Text variant="label" color="textMuted" style={styles.xpWhy} testID="event-xp-limit">
          {limit}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  status: {
    alignItems: 'center',
    gap: 6,
  },
  centred: {
    textAlign: 'center',
  },
  xp: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space[3],
    rowGap: space[1],
    paddingVertical: space[3],
    paddingHorizontal: 14,
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  xpFrom: {
    flexShrink: 1,
    flexGrow: 1,
    flexBasis: 160,
  },
  xpWhy: {
    flexBasis: '100%',
  },
});
