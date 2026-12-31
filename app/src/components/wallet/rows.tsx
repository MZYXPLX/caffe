// The rows of the wallet and of a card (10.1, 10.3, 10.6, 10.7): a reward that waits, a card, an order whose
// punches can be shared. Home's own row, with a line between them and no box.
import { ChevronRight } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { ShareOrder } from '../../data';
import { walkText } from '../../lib/cafe';
import { punchesText } from '../../lib/friends';
import {
  brandAreas,
  cardRule,
  dayAndClock,
  expiresSoon,
  keepText,
  rewardTitle,
  type PlacedCard,
  type WaitingReward,
} from '../../lib/wallet';
import { borderWidth, colors, iconSize, space, type ColorToken } from '../../theme';
import { Row } from '../home/rows';
import { asOfText } from '../states';
import { CafeIcon, Icon, MiniPunchRow, PartsText, PressableScale, spokenCount, Text } from '../ui';

/** A café in a row: the boards crop its drawing to 60 wide. */
export const ROW_PICTURE = 60;
/** What stands beside a row's words: its picture, its arrow, and the room between them. */
const BESIDE = ROW_PICTURE + iconSize.inline + 2 * 14;

/** "You're here", "9 min walk"; null with no known walk. */
export const whereText = (card: PlacedCard): string | null =>
  card.here ? "You're here" : walkText(card.walkMinutes);

/**
 * How a reward stands. Ready in pink; in its last 7 days until when, in amber; from a kept copy only that it is
 * saved, for it may have been used since.
 */
export function rewardState(
  { reward, saved }: WaitingReward,
  now: Date,
  savedAt: number | null,
): { text: string; color: ColorToken } {
  if (saved) {
    const when = savedAt === null ? '' : `, ${asOfText(savedAt, now)}`;
    return { text: `Saved${when}`, color: 'textMuted' };
  }
  const ends = new Date(reward.expiresAt);
  if (expiresSoon(ends, now)) return { text: keepText(ends, now), color: 'caution' };
  return { text: 'Reward ready', color: 'pink' };
}

const spoken = (...parts: (string | null)[]) => parts.filter(Boolean).join(', ');

export function RewardRow({
  one,
  first,
  now,
  savedAt,
  withDay = false,
  onOpen,
}: {
  one: WaitingReward;
  first: boolean;
  now: Date;
  /** When the copy it is from was read; null once the server has answered. */
  savedAt: number | null;
  /** On its card (10.7): the day it ends in place of the walk. */
  withDay?: boolean;
  onOpen: () => void;
}) {
  const { card, reward, saved } = one;
  const title = rewardTitle(reward, card.brand);
  const state = rewardState(one, now, savedAt);
  const ends = keepText(new Date(reward.expiresAt), now);
  const under = withDay ? ends : whereText(card);
  return (
    <Row
      first={first}
      picture={
        <CafeIcon
          cafe={card.brand.cafes[0] ?? card.brand}
          tone="pink"
          width={ROW_PICTURE}
          rewardReady={!saved}
        />
      }
      label={spoken(title, state.text, under === state.text ? null : under)}
      onPress={onOpen}
      testID="wallet-reward"
    >
      <Text weight="semibold">{title}</Text>
      <Text variant="small" color={state.color} tabular testID="wallet-reward-state">
        {state.text}
      </Text>
      {under && under !== state.text ? (
        <Text variant="small" color="textMuted" tabular>
          {under}
        </Text>
      ) : null}
    </Row>
  );
}

/** One card: its cups, how far, and what a full one gives. A full card is never here: it is a reward. */
export function CardRow({
  card,
  first,
  onOpen,
}: {
  card: PlacedCard;
  first: boolean;
  onOpen: () => void;
}) {
  const { brand, slots, punches } = card;
  const area = brandAreas(brand);
  return (
    <Row
      first={first}
      picture={<CafeIcon cafe={brand.cafes[0] ?? brand} tone="pink" width={ROW_PICTURE} />}
      label={spoken(brand.name, spokenCount(punches, slots), cardRule(card), area)}
      onPress={onOpen}
      testID="wallet-card"
    >
      <Text weight="semibold">{brand.name}</Text>
      <MiniPunchRow punches={punches} slots={slots} oneLine />
      <PartsText beside={BESIDE} variant="small" color="textMuted" tabular>
        {[cardRule(card), area].filter(Boolean).join(' · ')}
      </PartsText>
    </Row>
  );
}

/** "Share 2 punches": one for each order, for 24 hours (10.3). */
export function ShareRow({
  order,
  first,
  now,
  onShare,
}: {
  order: ShareOrder;
  first: boolean;
  now: Date;
  onShare: () => void;
}) {
  const title = `Share ${punchesText(order.canShare)}`;
  const [from, until] = [order.at, order.until].map((at) => dayAndClock(new Date(at), now));
  const detail = `From ${from}. Until ${until}.`;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      onPress={onShare}
      style={[styles.share, first ? null : styles.divided]}
      testID="share-offer"
    >
      <View style={styles.words}>
        <Text weight="semibold">{title}</Text>
        <Text variant="small" color="textMuted" tabular>
          {detail}
        </Text>
      </View>
      <Icon icon={ChevronRight} size="inline" color="textMuted" />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  share: {
    minHeight: 64,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  divided: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  words: {
    flex: 1,
    minWidth: 0,
  },
});
