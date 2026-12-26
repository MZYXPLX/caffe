// Check-in success (canvas 7b): what the barista's scan added. Punches land on the card one by
// one; a full card turns into a reward and the rest go on a new card; XP counts up apart, in cyan.
import { Check, Users } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation,
  interpolate,
  makeMutable,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { CheckInVisit } from '../../data';
import { landPunches, type PunchLanding } from '../../lib/checkIn';
import { clock } from '../../lib/dates';
import { LEADERBOARD_SHOWN } from '../../lib/firstVersion';
import { haptics } from '../../lib/haptics';
import { easing, fadeTo, springTo, timeTo } from '../../lib/motion';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  borderWidth,
  colors,
  duration,
  moments,
  radii,
  screenGutter,
  space,
  typeScale,
} from '../../theme';
import { FormScreen } from '../FormScreen';
import { BlockTop } from '../map/BlockTop';
import { useLargeText } from '../ui/textScale';
import {
  Body,
  Button,
  CafeIcon,
  CountUp,
  Heading,
  Icon,
  MiniPunchRow,
  PunchCups,
  RewardLine,
  Sparkle,
  Text,
} from '../ui';

const punchWord = (n: number) => (n === 1 ? 'punch' : 'punches');

/** The headline: "2 punches added at Grove Coffee". */
export function successHeadline(visit: CheckInVisit): string {
  const punches = visit.punches + (visit.perkPunches ?? 0);
  return `${punches} ${punchWord(punches)} added at ${visit.cafe.name}`;
}

/**
 * When the daily XP limit held some drinks back: "XP counts 3 drinks a day here, so 2 of your 5
 * drinks added XP. Every drink still punched your card." Null when every drink counted.
 */
export function xpLimitLine(drinks: number, counted: number | undefined): string | null {
  if (counted === undefined || counted >= drinks) return null;
  const tail = 'Every drink still punched your card.';
  if (counted === 0)
    return `You have had 3 drinks here today, so this visit added no drink XP. ${tail}`;
  return `XP counts 3 drinks a day at each café, so ${counted} of your ${drinks} drinks added XP. ${tail}`;
}

/** "910 XP this season · 10 XP behind #46 on the leaderboard". */
export function seasonLine(total: number, ahead: CheckInVisit['xp']['ahead']): string {
  const season = `${total} XP this season`;
  return ahead ? `${season} · ${ahead.xp} XP behind #${ahead.rank} on the leaderboard` : season;
}

type Moves = {
  /** The screen fading in, 0 to 1. */
  appear: SharedValue<number>;
  /** The screen's size, settling from 96% to full. */
  settle: SharedValue<number>;
  /** One per punch landing on the shown card, 0 to 1. */
  cups: SharedValue<number>[];
  /** The reward appearing, 0 to 1. */
  reward: SharedValue<number>;
};

/**
 * The success moment (canvas Motion, "Punch moments"): the screen settles in on the page spring,
 * then each new cup lands, 240 ms each and 80 ms apart, then the line, the reward and the XP
 * follow. One success haptic when the punches have landed. When the phone asks for less motion:
 * a 120 ms fade in, all cups together in one 120 ms fade, and no growing or counting. All of it
 * runs on the UI thread.
 */
export function useSuccessMotion(landed: number, rewards: number) {
  const reduceMotion = useReduceMotion();
  // One value per landing cup; the count is fixed for as long as the screen shows.
  const [moves] = useState<Moves>(() => ({
    appear: makeMutable(0),
    settle: makeMutable<number>(moments.successFromScale),
    cups: Array.from({ length: landed }, () => makeMutable(0)),
    reward: makeMutable(0),
  }));
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (reduceMotion === null) return;
    const { appear, settle, cups } = moves;
    const finish = () => {
      haptics.success();
      setDone(true);
    };
    const landedAll = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(finish);
    };
    if (reduceMotion) {
      settle.set(1);
      appear.set(fadeTo(1));
      cups.forEach((cup) => {
        cup.set(fadeTo(1));
      });
      // Nothing to land: the fade in is the moment.
      const last = cups[cups.length - 1] ?? appear;
      last.set(timeTo(1, duration.fast, easing.out, 0, landedAll));
    } else {
      appear.set(timeTo(1, duration.fast));
      settle.set(springTo(1, 'page'));
      cups.forEach((cup, i) => {
        const delay = duration.standard + i * moments.punchStaggerMs;
        const last = i === cups.length - 1;
        cup.set(timeTo(1, moments.punchCupMs, easing.out, delay, last ? landedAll : undefined));
      });
      if (cups.length === 0) appear.set(timeTo(1, duration.fast, easing.out, 0, landedAll));
    }
    return () => {
      [appear, settle, ...cups].forEach((value) => cancelAnimation(value));
    };
  }, [reduceMotion, moves]);

  useEffect(() => {
    if (!done || rewards === 0) return;
    moves.reward.set(reduceMotion ? fadeTo(1) : timeTo(1, duration.standard, easing.out));
  }, [done, rewards, reduceMotion, moves]);

  return { ...moves, landed: done, reduceMotion };
}

/**
 * The success screens' frame (boards 9.3 and 9.4): the street edge to edge from the top of the
 * screen, under the status bar, with the café beside the status; the page under it; the actions
 * at the foot. The status starts 48 under the status bar.
 */
export function SuccessLayout({
  visit,
  rewardReady,
  footer,
  children,
}: {
  visit: CheckInVisit;
  rewardReady: boolean;
  footer: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const large = useLargeText();
  // The board leaves 44 for the status bar; a phone with less still keeps the status clear of the café.
  const top = {
    height: Math.round((width * 220) / 390),
    // Large text makes the headline reach under the café: it then starts below it.
    pageTop: Math.max(insets.top, 44) + 48 + (large ? space[8] : 0),
    // The café stands above the headline's words, as on the board: 24 from the top there.
    cafe: Math.max(insets.top, 44) - 20,
  };
  return (
    <FormScreen footer={footer} headerHeight={top.pageTop}>
      <View
        style={{
          height: top.height,
          marginTop: -(insets.top + space[2]),
          marginHorizontal: -screenGutter(width),
        }}
      >
        <BlockTop width={width} />
        <CafeIcon
          cafe={visit.cafe}
          tone="pink"
          focused
          rewardReady={rewardReady}
          width={112}
          style={[styles.icon, { top: top.cafe }]}
        />
      </View>
      <View style={[styles.page, { marginTop: top.pageTop - top.height - space[6] }]}>
        {children}
      </View>
    </FormScreen>
  );
}

export function SuccessView({
  visit,
  onSeeReward,
  onDone,
  onShare,
}: {
  visit: CheckInVisit;
  onSeeReward: () => void;
  onDone: () => void;
  /** Given while punches of this order can be shared (D128). */
  onShare?: () => void;
}) {
  const land = landPunches(
    visit.card.punchesBefore,
    visit.card.slots,
    visit.punches + (visit.perkPunches ?? 0),
    visit.card.nextSlots,
  );
  const motion = useSuccessMotion(land.landed, land.rewards);
  const headline = successHeadline(visit);
  const { appear, settle } = motion;
  const arriving = useAnimatedStyle(() => ({
    opacity: appear.value,
    transform: [{ scale: settle.value }],
  }));

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(headline);
  }, [headline]);

  return (
    <Animated.View style={[styles.screen, arriving]} testID="check-in-success">
      <SuccessLayout
        visit={visit}
        rewardReady={land.rewards > 0}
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
        <View style={styles.status}>
          <View style={styles.tick}>
            <Icon icon={Check} color="onNeon" />
          </View>
          <Heading level="cafeName">{headline}</Heading>
          <Body small color="textMuted">
            {`${visit.printed ? 'From a printed card' : `Confirmed by ${visit.confirmedBy} at the counter`} · ${clock(new Date(visit.at))}`}
          </Body>
        </View>

        <CardLanding visit={visit} land={land} motion={motion} />

        {land.rewards > 0 ? <RewardReady visit={visit} land={land} motion={motion} /> : null}

        {LEADERBOARD_SHOWN ? (
          <XpEarned visit={visit} start={motion.landed} reduceMotion={motion.reduceMotion} />
        ) : null}

        {onShare ? (
          <Button
            variant="secondary"
            icon={Users}
            label="Share punches with friends"
            onPress={onShare}
            testID="success-share"
          />
        ) : null}
      </SuccessLayout>
    </Animated.View>
  );
}

export type SuccessMotion = ReturnType<typeof useSuccessMotion>;

/**
 * The card the punches landed on. The count and the pink line change once the last cup lands.
 * `note` sits between the cups and the line: the event's perk on 9.4.
 */
export function CardLanding({
  visit,
  land,
  motion,
  note,
}: {
  visit: CheckInVisit;
  land: PunchLanding;
  motion: SuccessMotion;
  note?: ReactNode;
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
        cols={land.slots > 6 ? 4 : 3}
        tile={56}
        now={land.landed}
        landing={motion.cups}
        grow={motion.reduceMotion === false}
      />
      {note}
      {motion.landed && full ? (
        <FadeIn value={motion.reward} testID="reward-ready-line">
          <RewardLine punches={land.after} slots={land.slots} />
        </FadeIn>
      ) : (
        <RewardLine punches={shown} slots={land.slots} />
      )}
    </View>
  );
}

/** The reward a full card made, and the new card the rest of the punches went on. */
export function RewardReady({
  visit,
  land,
  motion,
}: {
  visit: CheckInVisit;
  land: PunchLanding;
  motion: SuccessMotion;
}) {
  const { reward } = motion;
  const grows = motion.reduceMotion === false;
  const sparkle = useAnimatedStyle(() => ({
    transform: [
      { scale: grows ? interpolate(reward.value, [0, 1], [moments.sparkleFromScale, 1]) : 1 },
    ],
  }));
  return (
    <FadeIn value={reward} style={styles.rewards} testID="success-reward">
      <View style={styles.reward}>
        <Animated.View style={sparkle}>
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
          <MiniPunchRow punches={land.rest} slots={land.restSlots ?? land.slots} />
        </View>
      ) : null}
    </FadeIn>
  );
}

/** Its children at the opacity of `value`, 0 to 1, on the UI thread. */
function FadeIn({
  value,
  style,
  testID,
  children,
}: {
  value: SharedValue<number>;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: ReactNode;
}) {
  const look = useAnimatedStyle(() => ({ opacity: value.value }));
  return (
    <Animated.View style={[style, look]} testID={testID}>
      {children}
    </Animated.View>
  );
}

/** "+20 XP" in a worklet, for the counting number. */
export function xpAdded(value: number): string {
  'worklet';
  return `+${value} XP`;
}

/**
 * "+20 XP" in cyan, counting up on the UI thread once the punches have landed, and the season
 * line, which shows the new total once the count is done.
 */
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
  const [counted, setCounted] = useState(false);
  const total = counted ? seasonTotal : before;
  const limit = xpLimitLine(visit.punches, visit.xp.drinksCounted);
  // On the web the counting number is an input, which does not size to its text.
  const { fontScale } = useWindowDimensions();
  const width =
    Platform.OS === 'web'
      ? { width: Math.ceil(xpAdded(added).length * typeScale.body.fontSize * 0.62 * fontScale) }
      : undefined;
  return (
    <View
      style={styles.xp}
      testID="success-xp"
      accessible
      accessibilityLabel={`Plus ${added} XP. ${seasonLine(seasonTotal, ahead)}${limit ? ` ${limit}` : ''}`}
    >
      <CountUp
        from={0}
        to={added}
        start={start}
        reduceMotion={reduceMotion}
        format={xpAdded}
        onDone={() => setCounted(true)}
        color="cyan"
        style={width}
        testID="success-xp-added"
      />
      <Text variant="label" color="textMuted" tabular style={styles.season}>
        {seasonLine(total, ahead)}
      </Text>
      {limit ? (
        <Text variant="label" color="textMuted" style={styles.limit} testID="success-xp-limit">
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
  icon: {
    position: 'absolute',
    right: 32,
  },
  page: {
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
  limit: {
    flexBasis: '100%',
  },
  actions: {
    gap: space[2],
  },
});
