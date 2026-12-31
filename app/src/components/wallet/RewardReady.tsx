// A reward that waits (10.4): what it is and where, in warm light on its street, until when it is kept, Route
// when they are not there, and the way to its code. Nothing here uses it up: only the barista's scan does.
import { Navigation, X } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  DIRECTIONS_ERROR,
  routeLabel,
  routeSpokenLabel,
  useWalkingDirections,
} from '../../lib/directions';
import { haptics } from '../../lib/haptics';
import {
  dayAndClock,
  expiresSoon,
  firstSight,
  getLabel,
  keepText,
  rewardName,
  worksAt,
  type PlacedCard,
  type WaitingReward,
} from '../../lib/wallet';
import { colors, screenGutter, space, tapTarget } from '../../theme';
import { CafeOnGround } from '../cafe/CafeHero';
import { ErrorLine } from '../ErrorLine';
import { LotStreets } from '../explore/EmptyLot';
import { ROOMY_HEIGHT } from '../counter/PinnedActions';
import { ScreenScroll } from '../ScreenScroll';
import { Button, Heading, Icon, PressableScale, Text } from '../ui';
import { rewardState } from './rows';

/** The board: 390 wide, the café 330 down at 1.9 times the map's size, the words from 470. */
const BOARD = { width: 390, words: 470, ground: 330, scale: 1.9, icon: 96, stands: 88 / 112 };
/** Under the street: the words, the two buttons, and the tabs. On a shorter phone the street gives way. */
const UNDER = 340;
const LEAST = 210;
/** And the line that says why there is no code now. */
const WHY = 56;
/** At a chain, the line that says where else it works: on a low phone the street makes room for it too. */
const WHERE = 28;

/** Where the café stands on this screen, and where the words begin. */
export function rewardStreet(width: number, height: number, more = 0) {
  const words = Math.round(
    Math.max(LEAST, Math.min((BOARD.words * width) / BOARD.width, height - UNDER - more)),
  );
  const scale = (BOARD.scale * words) / BOARD.words;
  const icon = BOARD.icon * scale;
  const ground = Math.round((BOARD.ground * words) / BOARD.words);
  return {
    words,
    scale,
    ground,
    icon: { width: icon, left: (width - icon) / 2, top: ground - BOARD.stands * icon },
  };
}

/** The whole page: the café on its street, what is said under it, and the buttons at the bottom. */
export function RewardPage({
  testID,
  card,
  ready,
  title,
  children,
  footer,
  more = 0,
  onClose,
}: {
  testID: string;
  card: Pick<PlacedCard, 'brand' | 'open'>;
  /** The reward is drawn into the scene. */
  ready: boolean;
  title: string;
  children: ReactNode;
  footer: ReactNode;
  /** How much more than usual there is under the street. */
  more?: number;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const at = rewardStreet(width, height, more);
  const closed = card.open === false;
  // The street goes on to the end of the page: under the phone's bottom edge, and below words that need more
  // room than the screen has.
  const [page, setPage] = useState(0);
  const tall = Math.max(height, page);
  return (
    <View style={styles.screen} testID={testID}>
      <ScreenScroll
        onContentSizeChange={(_, end) => setPage(Math.floor(end))}
        testID="reward-scroll"
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: screenGutter(width), paddingBottom: space[6] + insets.bottom },
        ]}
      >
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.street, { height: tall }]}
          testID="reward-street"
        >
          <LotStreets width={width} height={tall} lotY={at.ground} scale={at.scale} quiet />
          <CafeOnGround
            cafe={card.brand.cafes[0] ?? card.brand}
            tone="pink"
            closed={closed}
            light={!closed}
            rewardReady={ready}
            icon={at.icon}
          />
        </View>
        <View style={[styles.words, { marginTop: at.words }]}>
          <Heading style={styles.centred}>{title}</Heading>
          {children}
        </View>
        <View style={styles.footer}>{footer}</View>
      </ScreenScroll>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Close"
        onPress={onClose}
        style={[styles.close, { top: insets.top }]}
        testID="reward-close"
      >
        <Icon icon={X} />
      </PressableScale>
    </View>
  );
}

/** "1 free drink", and under it where: the board breaks the line there. */
export const rewardHeading = (item: string, brand: { name: string }): string =>
  `${item}\nat ${brand.name}`;

export function RewardReady({
  one,
  now,
  savedAt,
  offline,
  onClose,
  onGet,
}: {
  one: WaitingReward;
  now: Date;
  /** When the copy it is from was read. */
  savedAt: number | null;
  offline: boolean;
  onClose: () => void;
  onGet: () => void;
}) {
  const { card, reward, saved } = one;
  const { brand, place } = card;
  const nearest = brand.cafes[0] ?? brand;
  const directions = useWalkingDirections();
  const ends = new Date(reward.expiresAt);
  const anywhere = worksAt(brand);
  const low = useWindowDimensions().height < ROOMY_HEIGHT;
  // The hours are only what is listed. Somebody who is there can be served.
  const closed = card.open === false && !card.here;
  const label = getLabel(reward.item);
  const route = !card.here && place;
  const why = saved
    ? offline
      ? `No internet. You need it to get your ${rewardName(reward.item)}.`
      : 'Checking that your reward is still there.'
    : closed
      ? `${brand.name} is closed now. Get your ${rewardName(reward.item)} when it opens.`
      : null;

  // A reward ready is a success: once for each, the first time it shows, not each time the page opens.
  useEffect(() => {
    if (!saved && firstSight(reward.id)) haptics.success();
  }, [saved, reward.id]);

  return (
    <RewardPage
      testID="reward-ready"
      card={card}
      ready={!saved}
      title={rewardHeading(reward.item, brand)}
      onClose={onClose}
      // Not while it is only being checked: the café would move when the answer comes.
      more={((saved ? offline : closed) ? WHY : 0) + (anywhere && low ? WHERE : 0)}
      footer={
        <>
          {directions.failed ? <ErrorLine text={DIRECTIONS_ERROR} testID="route-error" /> : null}
          {why ? (
            <Text variant="small" color="textMuted" style={styles.why} testID="redeem-off">
              {why}
            </Text>
          ) : null}
          {route ? (
            <Button
              label={routeLabel(card.walkMinutes)}
              accessibilityLabel={routeSpokenLabel(nearest.name, card.walkMinutes)}
              icon={Navigation}
              onPress={() => directions.open({ ...place, name: nearest.name })}
              testID="reward-route"
            />
          ) : null}
          {route ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ disabled: saved || closed }}
              disabled={saved || closed}
              onPress={onGet}
              style={styles.get}
              testID="redeem"
            >
              <Text weight="semibold" color={saved || closed ? 'textMuted' : 'text'}>
                {label}
              </Text>
            </PressableScale>
          ) : (
            <Button label={label} onPress={onGet} disabled={saved || closed} testID="redeem" />
          )}
        </>
      }
    >
      <Text
        weight="semibold"
        color={saved ? rewardState(one, now, savedAt).color : 'pink'}
        style={styles.centred}
        testID="reward-state"
      >
        {saved ? rewardState(one, now, savedAt).text : 'Reward ready'}
      </Text>
      <Text
        variant="small"
        weight={expiresSoon(ends, now) ? 'semibold' : undefined}
        color={expiresSoon(ends, now) ? 'caution' : 'text'}
        tabular
        style={styles.centred}
        testID="reward-keep"
      >
        {keepText(ends, now)}
      </Text>
      {anywhere ? (
        <Text variant="small" color="textMuted" style={styles.centred} testID="reward-place">
          {anywhere}
        </Text>
      ) : null}
    </RewardPage>
  );
}

/** Why a reward waits no more. `gone`: it is not on the card, and that is all that is known. */
export type RewardGone = 'used' | 'ended' | 'takenBack' | 'gone';

/** `usedAt`: for one that was used before now. */
export const goneText = (how: RewardGone, now: Date, usedAt = now): string =>
  ({
    used: `Used ${dayAndClock(usedAt, now)}`,
    ended: 'Its 90 days are over',
    takenBack: 'The order that filled this card was taken back at the counter',
    gone: 'It is not on your card any more',
  })[how];

/**
 * The reward left the card while its code was open: scanned here, or used from another phone. Also for one that was
 * gone before they opened it, from an older notice.
 */
export function RewardUsed({
  card,
  item,
  how,
  now,
  usedAt,
  onDone,
}: {
  card: Pick<PlacedCard, 'brand' | 'open'>;
  item: string;
  how: RewardGone;
  now: Date;
  usedAt?: Date;
  onDone: () => void;
}) {
  return (
    <RewardPage
      testID="reward-used"
      card={{ ...card, open: undefined }}
      ready={false}
      title={rewardHeading(item, card.brand)}
      onClose={onDone}
      footer={<Button label="Done" onPress={onDone} testID="reward-used-done" />}
    >
      <Text
        weight="semibold"
        color={how === 'used' ? 'pink' : 'textMuted'}
        style={styles.centred}
        accessibilityLiveRegion="polite"
        testID="reward-gone"
      >
        {goneText(how, now, usedAt)}
      </Text>
    </RewardPage>
  );
}

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flexGrow: 1,
  },
  street: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    overflow: 'hidden',
  },
  words: {
    gap: 6,
  },
  centred: {
    textAlign: 'center',
  },
  /** For the outline, whose lines are no text. */
  middle: {
    alignSelf: 'center',
  },
  footer: {
    marginTop: 'auto',
    paddingTop: space[6],
    gap: space[1],
  },
  // Clear of the button under it.
  why: {
    marginBottom: space[2],
    textAlign: 'center',
  },
  get: {
    minHeight: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  close: {
    position: 'absolute',
    left: space[2],
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
