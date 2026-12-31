// What the barista's scan added (9.3), or that it filled the card (9.4): the café in its warm light on the
// street of the map, with a pin that says what is new. Punches land on the card one by one; a full card is
// a reward, and the rest go on a new card. XP, while it shows, counts up apart, in cyan.
import { X } from 'lucide-react-native';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import type { CheckInVisit } from '../../data';
import { landPunches, type PunchLanding } from '../../lib/checkIn';
import { clock } from '../../lib/dates';
import { LEADERBOARD_SHOWN } from '../../lib/firstVersion';
import { haptics } from '../../lib/haptics';
import { easing, fadeTo, springTo, timeTo } from '../../lib/motion';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { getLabel, REWARD_LIFETIME_DAYS as REWARD_DAYS } from '../../lib/wallet';
import {
  colors,
  duration,
  moments,
  punchCup,
  radii,
  screenGutter,
  space,
  tapTarget,
  typeScale,
} from '../../theme';
import { CafeOnGround } from '../cafe/CafeHero';
import { LotStreets } from '../explore/EmptyLot';
import { ScreenScroll } from '../ScreenScroll';
import {
  Button,
  CountUp,
  Heading,
  Icon,
  MiniPunchRow,
  PressableScale,
  PunchCups,
  Text,
  useLargeText,
} from '../ui';
import { CardCount, rewardLine } from './CardCount';
import { pinHeight, PunchPin } from './PunchPin';

const punchWord = (n: number) => (n === 1 ? 'punch' : 'punches');

/** The headline: "2 punches added". */
export function successHeadline(visit: CheckInVisit): string {
  const punches = visit.punches + (visit.perkPunches ?? 0);
  return `${punches} ${punchWord(punches)} added`;
}

/** The café's words for a reward, for one or more: "1 free drink", "2 free drinks". */
export function rewardsText(item: string, count: number): string {
  if (count === 1) return item;
  const one = /^1 (\D+)$/.exec(item)?.[1];
  return one ? `${count} ${one}s` : `${count} rewards`;
}

/** "Get my free drink", in the café's words where they start with how many. */
export function getRewardLabel(item: string): string {
  return getLabel(item.replace(/^an? /i, '1 '));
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
  /** The full card's star and headline appearing, 0 to 1. */
  reward: SharedValue<number>;
  /** After that the free drink and its two buttons, 0 to 1. */
  offer: SharedValue<number>;
};

/** Should the phone cut a landing short, what comes after it comes this long after it was due. */
const LATE = 1000;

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
    offer: makeMutable(0),
  }));
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (reduceMotion === null) return;
    const { appear, settle, cups } = moves;
    let over = false;
    const finish = () => {
      if (over) return;
      over = true;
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
    const due = reduceMotion
      ? duration.fast
      : duration.standard + cups.length * moments.punchStaggerMs + moments.punchCupMs;
    const late = setTimeout(finish, due + LATE);
    return () => {
      over = true;
      clearTimeout(late);
      [appear, settle, ...cups].forEach((value) => cancelAnimation(value));
    };
  }, [reduceMotion, moves]);

  useEffect(() => {
    if (!done || rewards === 0) return;
    moves.reward.set(reduceMotion ? fadeTo(1) : timeTo(1, duration.standard, easing.out));
    moves.offer.set(
      reduceMotion ? fadeTo(1) : timeTo(1, duration.standard, easing.out, duration.standard),
    );
  }, [done, rewards, reduceMotion, moves]);

  return { ...moves, landed: done, reduceMotion };
}

/**
 * Board 9.3 on a phone 390 wide: how large the street and the café are against the map's, where the café
 * stands, and the pin beside it. The two together stand in the middle.
 */
const SCENE = {
  street: 1.9 / 390,
  icon: 192 / 390,
  /** How far down its icon a café stands. */
  ground: 88 / 112,
  /** From the middle of the screen to the café, and from the café to the pin's side. */
  left: 20 / 390,
  pin: 55 / 390,
  pinWide: 84.6 / 390,
  /** The pin's point is this far under the ground of the café. */
  pinTip: 16 / 390,
  /** The café stands this far down the room over the words, which is at least so tall. */
  down: 0.72,
  least: 250,
  /** With large text, or with more to say on a short phone, everything is smaller: the words stay in view. */
  small: 0.65,
  room: 740,
};

/**
 * The frame of 9.3 and 9.4: the street over the whole screen, the café with the pin, Close, and at the
 * foot the words and the buttons. Everything scrolls when large text makes it taller than the phone.
 */
export function SuccessLayout({
  visit,
  pin,
  motion,
  onClose,
  footer,
  more = false,
  children,
}: {
  visit: CheckInVisit;
  /** A cup for punches, a star for a full card; none when nothing landed. */
  pin: 'cup' | 'star' | null;
  motion: SuccessMotion;
  onClose: () => void;
  footer: ReactNode;
  /** More than one line of cups under the words. */
  more?: boolean;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const size = useLargeText() || (more && height < SCENE.room) ? SCENE.small : 1;
  const [stage, setStage] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const pad = { paddingHorizontal: screenGutter(width) };
  return (
    <ScreenScroll
      bounces={false}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space[6] }]}
      onContentSizeChange={(_, height) => setPage(Math.round(height))}
      testID="success-scroll"
    >
      {stage !== null && page > 0 ? (
        <Scene
          visit={visit}
          pin={pin}
          motion={motion}
          width={width}
          height={page}
          ground={Math.round(Math.max(insets.top, stage * SCENE.down))}
          size={size}
        />
      ) : null}
      <View
        style={[styles.stage, { minHeight: insets.top + SCENE.least * size }]}
        onLayout={(event) => setStage(event.nativeEvent.layout.height)}
        testID="success-stage"
      >
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          style={[styles.close, { marginTop: insets.top }]}
          testID="success-close"
        >
          <Icon icon={X} />
        </PressableScale>
      </View>
      <View style={[styles.page, pad]}>{children}</View>
      <View style={[styles.actions, pad]}>{footer}</View>
    </ScreenScroll>
  );
}

/** The café on its street, in its warm light, with the pin. Decorative: the words say it all. */
function Scene({
  visit,
  pin,
  motion,
  width,
  height,
  ground,
  size,
}: {
  visit: CheckInVisit;
  pin: 'cup' | 'star' | null;
  motion: SuccessMotion;
  width: number;
  height: number;
  ground: number;
  size: number;
}) {
  const scale = width * size;
  const icon = SCENE.icon * scale;
  const x = width / 2 - SCENE.left * scale;
  const pinWide = SCENE.pinWide * scale;
  const pinTall = pinHeight(pinWide);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.scene]}
      testID="success-street"
    >
      <LotStreets width={width} height={height} lotY={ground} scale={SCENE.street * scale} quiet />
      <CafeOnGround
        cafe={visit.cafe}
        tone="pink"
        closed={false}
        light
        icon={{ width: icon, left: x - icon / 2, top: ground - SCENE.ground * icon }}
      />
      {pin ? (
        <Pin
          kind={pin}
          motion={motion}
          wide={pinWide}
          tall={pinTall}
          left={x + SCENE.pin * scale}
          top={ground + SCENE.pinTip * scale - pinTall}
        />
      ) : null}
    </View>
  );
}

/** The map's bubble, grown: with a cup as the first punch lands, or a star once the card is full. */
function Pin({
  kind,
  motion,
  wide,
  tall,
  left,
  top,
}: {
  kind: 'cup' | 'star';
  motion: SuccessMotion;
  wide: number;
  tall: number;
  left: number;
  top: number;
}) {
  const value = kind === 'star' ? motion.reward : (motion.cups[0] ?? motion.appear);
  const grows = motion.reduceMotion === false;
  const arrive = useAnimatedStyle(() => {
    const from = interpolate(value.value, [0, 1], [moments.sparkleFromScale, 1]);
    return { opacity: value.value, transform: [{ scale: grows ? from : 1 }] };
  });
  return (
    <Animated.View
      style={[styles.pin, { left, top, width: wide, height: tall }, arrive]}
      testID={`success-pin-${kind}`}
    >
      <PunchPin kind={kind} wide={wide} />
    </Animated.View>
  );
}

export function SuccessView({
  visit,
  onSeeReward,
  onDone,
  onLater,
  onShare,
}: {
  visit: CheckInVisit;
  onSeeReward: () => void;
  /** Back to where they were. */
  onDone: () => void;
  /** The reward is kept: to Home, where it waits (7.38). */
  onLater: () => void;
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
  const full = land.rewards > 0;
  const headline = full ? 'Your card is full' : successHeadline(visit);
  const where = full
    ? `${rewardsText(visit.rewardItem, land.rewards)} at ${visit.cafe.name}`
    : visit.cafe.name;
  const { appear, settle } = motion;
  const arriving = useAnimatedStyle(() => ({
    opacity: appear.value,
    transform: [{ scale: settle.value }],
  }));

  const spoken = `${headline}${full ? ', ' : ' at '}${where}`;
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(spoken);
  }, [spoken]);

  return (
    <Animated.View style={[styles.screen, arriving]} testID="check-in-success">
      <SuccessLayout
        visit={visit}
        pin={full ? 'star' : 'cup'}
        motion={motion}
        onClose={onDone}
        more={land.rest > 0 || land.slots > punchCup.perRow}
        footer={
          full ? (
            <OnceLanded
              value={motion.offer}
              landed={motion.landed}
              style={styles.offer}
              testID="full-buttons"
            >
              <Button
                label={getRewardLabel(visit.rewardItem)}
                onPress={onSeeReward}
                testID="see-reward"
              />
              <Button
                variant="quiet"
                label={`Keep ${land.rewards === 1 ? 'it' : 'them'} for later`}
                onPress={onLater}
                testID="success-done"
              />
            </OnceLanded>
          ) : (
            <>
              <Button
                variant="secondary"
                label="Done"
                onPress={onDone}
                style={styles.onStreet}
                testID="success-done"
              />
              {onShare ? (
                <Button
                  variant="quiet"
                  label={land.landed === 1 ? 'Share it with a friend' : 'Share them with friends'}
                  onPress={onShare}
                  testID="success-share"
                />
              ) : null}
            </>
          )
        }
      >
        {full ? (
          <View style={styles.status}>
            <OnceLanded value={motion.reward} landed={motion.landed} testID="full-headline">
              <Heading level="headline" style={styles.centred}>
                {headline}
              </Heading>
            </OnceLanded>
            <OnceLanded
              value={motion.offer}
              landed={motion.landed}
              style={styles.about}
              testID="full-reward"
            >
              <Text weight="semibold" style={styles.centred} testID="success-where">
                {where}
              </Text>
              <Text variant="small" style={styles.centred}>
                {`Get ${land.rewards === 1 ? 'it' : 'them'} now, or keep ${land.rewards === 1 ? 'it' : 'them'} for ${REWARD_DAYS} days.`}
              </Text>
            </OnceLanded>
          </View>
        ) : (
          <View style={styles.status}>
            <Heading level="headline" style={styles.centred}>
              {headline}
            </Heading>
            <Text weight="semibold" style={styles.centred} testID="success-where">
              {where}
            </Text>
            <Text variant="small" style={styles.centred}>
              {`Added by ${visit.confirmedBy}, ${clock(new Date(visit.at))}`}
            </Text>
          </View>
        )}

        <CardLanding visit={visit} land={land} motion={motion} />

        {LEADERBOARD_SHOWN ? (
          <XpEarned visit={visit} start={motion.landed} reduceMotion={motion.reduceMotion} />
        ) : null}
      </SuccessLayout>
    </Animated.View>
  );
}

export type SuccessMotion = ReturnType<typeof useSuccessMotion>;

/**
 * The card the punches landed on, as cups over the street. The count and the pink line change once the
 * last cup lands; the punches of the order that went past its end are on a new card, and the line under it
 * says so. `note` sits between the cups and the line: an event's perk.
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
  const count = <CardCount punches={shown} slots={land.slots} testID="success-count" />;
  return (
    <View
      style={styles.card}
      testID="success-card"
      accessible
      accessibilityLabel={`${visit.cafe.name} punch card, ${land.after} of ${land.slots}, ${rewardLine(land.after, land.slots)}`}
    >
      <PunchCups
        have={land.after}
        total={land.slots}
        tile={48}
        now={full ? 0 : land.landed}
        landing={motion.cups}
        grow={motion.reduceMotion === false}
      />
      {note}
      {motion.landed && full ? (
        <FadeIn value={motion.reward} testID="reward-ready-line">
          {count}
        </FadeIn>
      ) : (
        count
      )}
      {land.rest > 0 ? (
        <FadeIn value={motion.reward} style={styles.newCard} testID="success-new-card">
          <Text variant="small" weight="semibold" style={styles.newCardText}>
            {`${land.rest} ${punchWord(land.rest)} on your new ${visit.cafe.shortName} card`}
          </Text>
          <MiniPunchRow punches={land.rest} slots={land.restSlots ?? land.slots} />
        </FadeIn>
      ) : null}
    </View>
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

/**
 * What a full card brings, once the last cup has landed (canvas Motion, "The card is full"). It has its room
 * from the start, so nothing moves aside for it, but neither a finger nor a screen reader finds it before.
 */
function OnceLanded({
  value,
  landed,
  style,
  testID,
  children,
}: {
  value: SharedValue<number>;
  landed: boolean;
  style?: StyleProp<ViewStyle>;
  testID: string;
  children: ReactNode;
}) {
  const look = useAnimatedStyle(() => ({ opacity: value.value }));
  return (
    <Animated.View
      pointerEvents={landed ? 'auto' : 'none'}
      accessibilityElementsHidden={!landed}
      importantForAccessibility={landed ? 'auto' : 'no-hide-descendants'}
      style={[style, look]}
      testID={testID}
    >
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
  content: {
    flexGrow: 1,
    overflow: 'hidden',
  },
  scene: {
    overflow: 'hidden',
  },
  stage: {
    flexGrow: 1,
  },
  close: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    marginLeft: space[2],
    alignItems: 'center',
    justifyContent: 'center',
  },
  pin: {
    position: 'absolute',
    // It grows from its point, at the café.
    transformOrigin: 'bottom',
  },
  page: {
    gap: space[8],
  },
  status: {
    gap: 6,
  },
  about: {
    gap: 6,
  },
  offer: {
    gap: space[1],
  },
  centred: {
    textAlign: 'center',
  },
  card: {
    gap: space[3],
  },
  newCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
    rowGap: space[1],
  },
  newCardText: {
    flexShrink: 1,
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
    marginTop: space[8],
    gap: space[1],
  },
  // An outlined button with the street behind it keeps its words on the night.
  onStreet: {
    backgroundColor: colors.bg,
  },
});
