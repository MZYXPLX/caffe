// A reward ready (canvas 8c): how many, where it is used (D48), the card that made it, and the way
// to redeem it. Nothing here redeems a reward: only a barista's scan of the code on 8d does.
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { KnownCard, WalletReward } from '../../data';
import { haptics } from '../../lib/haptics';
import { useReduceMotion } from '../../lib/useReduceMotion';
import {
  cardFace,
  filledText,
  firstSight,
  redeemLabel,
  rewardDetail,
  rewardPlace,
} from '../../lib/wallet';
import { borderWidth, colors, radii, screenGutter, space } from '../../theme';
import { ScreenScroll } from '../ScreenScroll';
import { Arrive, Button, Heading, PunchCups, Text } from '../ui';
import { ActionBar, BackToWallet, CafeScene, RewardRow } from './parts';

/** The street inside the reward's card, as board 10.4 draws it. */
export const SCENE_HEIGHT = 128;
export const SCENE_ICON_TOP = 10;

export function RewardReady({
  card,
  now,
  onBack,
  onRedeem,
}: {
  /** The card with only its ready rewards: at least one. */
  card: KnownCard;
  now: Date;
  onBack: () => void;
  onRedeem: (reward: WalletReward) => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const reduceMotion = useReduceMotion();
  const { brand, slots, rewards } = card;
  const face = cardFace(card);
  const first = rewards[0]!;
  const latest = rewards[rewards.length - 1]!;
  const count = rewards.length;
  const filled = filledText(new Date(latest.earnedAt), now);
  // Every café of the brand closed: the reward waits, and Redeem is off (board 10.5).
  const closed = card.open === false;

  // A reward ready is a success (canvas Motion, "Reward ready"): once for each reward, the first
  // time it shows, not each time the page opens.
  const ids = rewards.map((reward) => reward.id).join(' ');
  useEffect(() => {
    const fresh = ids.split(' ').filter((id) => id && firstSight(id));
    if (fresh.length) haptics.success();
  }, [ids]);

  return (
    <View style={styles.screen} testID="reward-ready">
      <ScreenScroll
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space[2], paddingHorizontal: gutter },
        ]}
      >
        <BackToWallet onPress={onBack} />

        <Arrive>
          <View style={styles.ready} testID="reward-ready-card">
            <CafeScene
              cafe={brand.cafes[0] ?? brand}
              width={width - 2 * gutter - 2 * borderWidth.hairline}
              height={SCENE_HEIGHT}
              iconTop={SCENE_ICON_TOP}
              rewardReady
            />
            <View style={styles.readyWords}>
              <Heading level="cafeName">
                {`${count} ${count === 1 ? 'reward' : 'rewards'} ready`}
              </Heading>
              <Text variant="small" color="textMuted" testID="reward-place">
                {`${rewardPlace(brand)} Show your code at the counter to redeem.`}
              </Text>
            </View>
          </View>
        </Arrive>

        <View
          style={styles.grid}
          accessible
          accessibilityLabel={
            face.full
              ? `${brand.name} punch card, full. ${filled}`
              : `${brand.name}, new card, ${face.punches} of ${slots}. ${filled}`
          }
          testID="reward-card"
        >
          <View style={styles.gridHead}>
            <Heading level="section" accessibilityRole="none" style={styles.shrink}>
              {brand.name}
            </Heading>
            <Text variant="small" weight="semibold" color="pink" tabular>
              {face.full ? `${slots} of ${slots} · full` : `${face.punches} of ${slots} · new card`}
            </Text>
          </View>
          <PunchCups have={face.punches} total={slots} cols={6} tile={32} />
          <Text variant="label" color="textMuted">
            {face.full
              ? filled
              : `${filled}. Your reward is kept, and new punches go on this card.`}
          </Text>
        </View>

        <View style={styles.section}>
          <Heading level="section">{count === 1 ? 'Your reward' : 'Your rewards'}</Heading>
          {rewards.map((reward) => (
            <RewardRow
              key={reward.id}
              reward={reward}
              detail={rewardDetail(card, reward, now)}
              now={now}
              grow={reduceMotion === null ? null : !reduceMotion}
              onPress={() => onRedeem(reward)}
            />
          ))}
          {card.rewardNote ? (
            <Text variant="label" color="textMuted">
              {card.rewardNote}
            </Text>
          ) : null}
        </View>
      </ScreenScroll>

      <ActionBar gutter={gutter}>
        {closed ? (
          <Text variant="small" color="textMuted" style={styles.closed} testID="redeem-closed">
            {`${brand.name} is closed now. Redeem when it opens.`}
          </Text>
        ) : null}
        <Button
          label={redeemLabel(first.item)}
          onPress={() => onRedeem(first)}
          disabled={closed}
          testID="redeem"
        />
      </ActionBar>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    gap: 18,
    paddingBottom: space[8],
  },
  ready: {
    overflow: 'hidden',
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.pink,
  },
  readyWords: {
    // 16 between the street and the headline (board 10.4).
    paddingTop: space[4],
    paddingHorizontal: space[4] - borderWidth.hairline,
    paddingBottom: space[4] - borderWidth.hairline,
    gap: space[1],
  },
  grid: {
    paddingVertical: 14 - borderWidth.hairline,
    paddingHorizontal: space[4] - borderWidth.hairline,
    gap: 10,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  gridHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    columnGap: space[3],
  },
  shrink: {
    flexShrink: 1,
  },
  section: {
    gap: 10,
  },
  closed: {
    marginBottom: space[2],
    textAlign: 'center',
  },
});
