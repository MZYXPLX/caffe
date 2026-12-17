// A reward ready (canvas 8c): how many, where it is used (D48), the card that made it, and the way
// to redeem it. Nothing here redeems a reward: only a barista's scan of the code on 8d does.
import { useEffect } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { WalletCard, WalletReward } from '../../data';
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
import { CafeIcon } from '../ui/CafeIcon';
import { Arrive, Button, Heading, PunchCups, Text } from '../ui';
import { TITLE_HUT } from './CardDetail';
import { ActionBar, BackToWallet, RewardRow } from './parts';

export function RewardReady({
  card,
  now,
  onBack,
  onRedeem,
}: {
  /** The card with only its ready rewards: at least one. */
  card: WalletCard;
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

  // A reward ready is a success (canvas Motion, "Reward ready"): once for each reward, the first
  // time it shows, not each time the page opens.
  const ids = rewards.map((reward) => reward.id).join(' ');
  useEffect(() => {
    const fresh = ids.split(' ').filter((id) => id && firstSight(id));
    if (fresh.length) haptics.success();
  }, [ids]);

  return (
    <View style={styles.screen} testID="reward-ready">
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space[2], paddingHorizontal: gutter },
        ]}
      >
        <BackToWallet onPress={onBack} />

        <Arrive>
          <View style={styles.ready} testID="reward-ready-card">
            <View
              style={styles.hut}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <CafeIcon cafe={brand.cafes[0] ?? brand} tone="pink" width={TITLE_HUT} rewardReady />
            </View>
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
      </ScrollView>

      <ActionBar gutter={gutter}>
        <Button label={redeemLabel(first.item)} onPress={() => onRedeem(first)} testID="redeem" />
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    gap: 18,
    paddingBottom: space[8],
  },
  ready: {
    padding: space[4] - borderWidth.hairline,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.pink,
  },
  hut: {
    marginTop: -6,
  },
  readyWords: {
    flex: 1,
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
});
