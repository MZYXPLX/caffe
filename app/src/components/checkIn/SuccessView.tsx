// Check-in success (canvas 7b): what the barista's scan added. Punches land on the card one by
// one; a full card turns into a reward and the rest go on a new card; XP counts up apart, in lime.
import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { CheckInVisit } from '../../data';
import { landPunches, type PunchLanding } from '../../lib/checkIn';
import { clock } from '../../lib/dates';
import { haptics } from '../../lib/haptics';
import { easing, fadeTo, springTo, timeTo } from '../../lib/motion';
import { useCountUp } from '../../lib/useCountUp';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { borderWidth, colors, duration, ICON_STROKE, moments, radii, space } from '../../theme';
import { FormScreen } from '../FormScreen';
import { Body, Button, Heading, Icon, MiniPunchRow, PunchCups, RewardLine, Text } from '../ui';

const punchWord = (n: number) => (n === 1 ? 'punch' : 'punches');

/** The headline: "2 punches added at Grove Coffee". */
export function successHeadline(visit: CheckInVisit): string {
  return `${visit.punches} ${punchWord(visit.punches)} added at ${visit.cafe.name}`;
}

/** "910 XP this season · 10 XP behind #46 on the leaderboard". */
export function seasonLine(total: number, ahead: CheckInVisit['xp']['ahead']): string {
  const season = `${total} XP this season`;
  return ahead ? `${season} · ${ahead.xp} XP behind #${ahead.rank} on the leaderboard` : season;
}

type Moves = {
  /** The screen fading in, 0 to 1. */
  appear: Animated.Value;
  /** The screen's size, settling from 96% to full. */
  settle: Animated.Value;
  /** One per punch landing on the shown card, 0 to 1. */
  cups: Animated.Value[];
  /** The reward appearing, 0 to 1. */
  reward: Animated.Value;
};

/**
 * The success moment (canvas Motion, "Punch moments"): the screen settles in on the page spring,
 * then each new cup lands, 240 ms each and 80 ms apart, then the line, the reward and the XP
 * follow. One success haptic when the punches have landed. When the phone asks for less motion:
 * a 120 ms fade in, all cups together in one 120 ms fade, and no growing or counting.
 */
export function useSuccessMotion(landed: number, rewards: number) {
  const reduceMotion = useReduceMotion();
  const [moves] = useState<Moves>(() => ({
    appear: new Animated.Value(0),
    settle: new Animated.Value(moments.successFromScale),
    cups: Array.from({ length: landed }, () => new Animated.Value(0)),
    reward: new Animated.Value(0),
  }));
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (reduceMotion === null) return;
    const { appear, settle, cups } = moves;
    let entrance: Animated.CompositeAnimation;
    let landing: Animated.CompositeAnimation;
    if (reduceMotion) {
      settle.setValue(1);
      entrance = fadeTo(appear, 1);
      landing = Animated.parallel(cups.map((cup) => fadeTo(cup, 1)));
    } else {
      entrance = Animated.parallel([timeTo(appear, 1, duration.fast), springTo(settle, 1, 'page')]);
      landing = Animated.sequence([
        Animated.delay(duration.standard),
        Animated.stagger(
          moments.punchStaggerMs,
          cups.map((cup) => timeTo(cup, 1, moments.punchCupMs, easing.out)),
        ),
      ]);
    }
    entrance.start();
    landing.start(({ finished }) => {
      if (!finished) return;
      haptics.success();
      setDone(true);
    });
    return () => {
      entrance.stop();
      landing.stop();
    };
  }, [reduceMotion, moves]);

  useEffect(() => {
    if (!done || rewards === 0) return;
    const showing = reduceMotion
      ? fadeTo(moves.reward, 1)
      : timeTo(moves.reward, 1, duration.standard, easing.out);
    showing.start();
    return () => showing.stop();
  }, [done, rewards, reduceMotion, moves]);

  return { ...moves, landed: done, reduceMotion };
}

export function SuccessView({
  visit,
  onSeeReward,
  onDone,
}: {
  visit: CheckInVisit;
  onSeeReward: () => void;
  onDone: () => void;
}) {
  const land = landPunches(visit.card.punchesBefore, visit.card.slots, visit.punches);
  const motion = useSuccessMotion(land.landed, land.rewards);
  const headline = successHeadline(visit);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(headline);
  }, [headline]);

  return (
    <Animated.View
      style={[styles.screen, { opacity: motion.appear, transform: [{ scale: motion.settle }] }]}
      testID="check-in-success"
    >
      <FormScreen
        footer={
          land.rewards > 0 ? (
            <View style={styles.actions}>
              <Button label="See my reward" onPress={onSeeReward} testID="see-reward" />
              <Button variant="quiet" label="Done" onPress={onDone} testID="success-done" />
            </View>
          ) : (
            <Button label="Done" onPress={onDone} testID="success-done" />
          )
        }
      >
        <View style={styles.page}>
          <View style={styles.status}>
            <View style={styles.tick}>
              <Icon icon={Check} color="onNeon" />
            </View>
            <Heading level="cafeName">{headline}</Heading>
            <Body small color="textMuted">
              {`Confirmed by ${visit.confirmedBy} at the counter · ${clock(new Date(visit.at))}`}
            </Body>
          </View>

          <CardLanding visit={visit} land={land} motion={motion} />

          {land.rewards > 0 ? <RewardReady visit={visit} land={land} motion={motion} /> : null}

          <XpEarned visit={visit} start={motion.landed} reduceMotion={motion.reduceMotion} />
        </View>
      </FormScreen>
    </Animated.View>
  );
}

type Motion = ReturnType<typeof useSuccessMotion>;

/** The card the punches landed on. The count and the pink line change once the last cup lands. */
function CardLanding({
  visit,
  land,
  motion,
}: {
  visit: CheckInVisit;
  land: PunchLanding;
  motion: Motion;
}) {
  const shown = motion.landed ? land.after : land.before;
  const full = land.after >= land.slots;
  return (
    <View
      style={styles.card}
      testID="success-card"
      accessible
      accessibilityLabel={`${visit.cafe.name} punch card, ${land.after} of ${land.slots}`}
    >
      <View style={styles.cardHeader}>
        <Heading level="section" style={styles.cafe} accessibilityRole="text">
          {visit.cafe.name}
        </Heading>
        <Text variant="small" weight="semibold" color="pink" tabular testID="success-count">
          {`${shown} of ${land.slots} punches`}
        </Text>
      </View>
      <PunchCups
        have={land.after}
        total={land.slots}
        cols={3}
        tile={56}
        now={land.landed}
        landing={motion.cups}
        grow={motion.reduceMotion === false}
      />
      {motion.landed && full ? (
        <Animated.View style={{ opacity: motion.reward }} testID="reward-ready-line">
          <RewardLine punches={land.after} slots={land.slots} />
        </Animated.View>
      ) : (
        <RewardLine punches={shown} slots={land.slots} />
      )}
    </View>
  );
}

/** The reward a full card made, and the new card the rest of the punches went on. */
function RewardReady({
  visit,
  land,
  motion,
}: {
  visit: CheckInVisit;
  land: PunchLanding;
  motion: Motion;
}) {
  const grow =
    motion.reduceMotion === false
      ? motion.reward.interpolate({
          inputRange: [0, 1],
          outputRange: [moments.sparkleFromScale, 1],
        })
      : 1;
  return (
    <Animated.View style={[styles.rewards, { opacity: motion.reward }]} testID="success-reward">
      <View style={styles.reward}>
        <Animated.View style={{ transform: [{ scale: grow }] }}>
          <Sparkle />
        </Animated.View>
        <Text variant="small" style={styles.rewardText}>
          {land.rewards === 1 ? (
            <>
              <Text variant="small" weight="semibold">
                {visit.rewardItem}
              </Text>
              {' for a full card'}
            </>
          ) : (
            <>
              <Text variant="small" weight="semibold">
                {`${land.rewards} rewards`}
              </Text>
              {`, ${visit.rewardItem} for each full card`}
            </>
          )}
        </Text>
      </View>
      {land.rest > 0 ? (
        <View style={styles.newCard} testID="success-new-card">
          <Text variant="small" weight="semibold">
            {`${land.rest} ${punchWord(land.rest)} on your new ${visit.cafe.shortName} card`}
          </Text>
          <MiniPunchRow punches={land.rest} slots={land.slots} />
        </View>
      ) : null}
    </Animated.View>
  );
}

/** "+20 XP" in lime, counting up once the punches have landed, and the season line. */
function XpEarned({
  visit,
  start,
  reduceMotion,
}: {
  visit: CheckInVisit;
  start: boolean;
  reduceMotion: boolean | null;
}) {
  const { added, seasonTotal, ahead } = visit.xp;
  const before = seasonTotal - added;
  const total = useCountUp({ from: before, to: seasonTotal, start, reduceMotion });
  return (
    <View
      style={styles.xp}
      testID="success-xp"
      accessible
      accessibilityLabel={`Plus ${added} XP. ${seasonLine(seasonTotal, ahead)}`}
    >
      <Text weight="semibold" color="lime" tabular testID="success-xp-added">
        {`+${total - before} XP`}
      </Text>
      <Text variant="label" color="textMuted" tabular style={styles.season}>
        {seasonLine(total, ahead)}
      </Text>
    </View>
  );
}

/** The four-point sparkle on a reward (canvas 7b). */
function Sparkle() {
  return (
    <Svg
      width={20}
      height={20}
      viewBox="0 0 24 24"
      fill="none"
      stroke={colors.pink}
      strokeWidth={ICON_STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  page: {
    // The canvas starts the tick 48 under the status bar; FormScreen already leaves 8.
    marginTop: space[10],
    gap: space[5],
  },
  status: {
    gap: 10,
  },
  tick: {
    width: 48,
    height: 48,
    borderRadius: radii.inner,
    backgroundColor: colors.pink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    padding: space[4],
    gap: space[3],
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.card,
  },
  cardHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    columnGap: space[3],
  },
  cafe: {
    flexShrink: 1,
  },
  rewards: {
    gap: space[2],
  },
  reward: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[3],
    paddingHorizontal: 14,
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.pink,
  },
  rewardText: {
    flex: 1,
  },
  newCard: {
    gap: space[2],
    paddingVertical: space[3],
    paddingHorizontal: 14,
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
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
  season: {
    flexShrink: 1,
    flexGrow: 1,
    flexBasis: 160,
  },
  actions: {
    gap: space[2],
  },
});
