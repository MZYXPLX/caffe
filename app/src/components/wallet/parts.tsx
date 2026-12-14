// Pieces the Wallet pages share (canvas 8a to 8c): the way back to Wallet, a reward's row with its
// sparkle, the expiry notice, and the box that keeps one action above the tab bar.
import { ChevronLeft, ChevronRight, Clock } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import type { WalletReward } from '../../data';
import { easing, fadeTo, timeTo } from '../../lib/motion';
import { expiryNotice } from '../../lib/wallet';
import { borderWidth, colors, duration, moments, radii, space, tapTarget } from '../../theme';
import { Icon, PressableScale, Sparkle, Text } from '../ui';

/** Back to Wallet: the chevron and the word, as boards 8b and 8c draw them. */
export function BackToWallet({ onPress }: { onPress: () => void }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="Back to wallet"
      onPress={onPress}
      style={styles.back}
      testID="back-to-wallet"
    >
      <View style={styles.chevron}>
        <Icon icon={ChevronLeft} />
      </View>
      <Text weight="semibold">Wallet</Text>
    </PressableScale>
  );
}

/** When a reward expires, from 7 days before, in the caution colour. No motion: it is just there. */
export function ExpiryLine({ text, testID }: { text: string; testID?: string }) {
  return (
    <View style={styles.expiry} testID={testID}>
      <Icon icon={Clock} size="small" color="caution" />
      <Text variant="small" weight="semibold" color="caution" style={styles.expiryText}>
        {text}
      </Text>
    </View>
  );
}

/**
 * The sparkle on a ready reward. It grows from 80% to full once, standard and ease out (canvas
 * Motion, "Reward ready"); with less motion it fades in over 120 ms.
 */
function GrowingSparkle({ grow }: { grow: boolean | null }) {
  const [shown] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (grow === null) return;
    const showing = grow
      ? timeTo(shown, 1, duration.standard, easing.out, duration.standard)
      : fadeTo(shown, 1);
    showing.start();
    return () => showing.stop();
  }, [grow, shown]);
  const scale = grow
    ? shown.interpolate({ inputRange: [0, 1], outputRange: [moments.sparkleFromScale, 1] })
    : 1;
  // Growing, it is there from the start; fading, it arrives.
  const opacity = grow ? 1 : shown;
  return (
    <Animated.View style={{ opacity, transform: [{ scale }] }} testID="reward-sparkle">
      <Sparkle />
    </Animated.View>
  );
}

/**
 * A ready reward as a row that opens its redeem code (canvas 8c, "Your reward"): pink sparkle,
 * what it gives, a line under it, and, from 7 days before, when it expires.
 */
export function RewardRow({
  reward,
  detail,
  now,
  grow,
  onPress,
}: {
  reward: WalletReward;
  /** The line under the reward: "For a full card · card starts again after". */
  detail: string;
  now: Date;
  /** Whether the sparkle grows (null until the phone says whether it wants less motion). */
  grow: boolean | null;
  onPress: () => void;
}) {
  const notice = expiryNotice(new Date(reward.expiresAt), now);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[reward.item, detail, notice].filter(Boolean).join('. ')}
      accessibilityHint="Shows the code to redeem it"
      onPress={onPress}
      style={styles.reward}
      testID="reward-row"
    >
      <GrowingSparkle grow={grow} />
      <View style={styles.rewardWords}>
        <Text weight="semibold">{reward.item}</Text>
        <Text variant="label" color="textMuted">
          {detail}
        </Text>
        {notice ? <ExpiryLine text={notice} testID="reward-expiry" /> : null}
      </View>
      <Icon icon={ChevronRight} size="inline" color="pink" />
    </PressableScale>
  );
}

/** The one main action, kept above the tab bar with a line over it (canvas 8b, 8c). */
export function ActionBar({ children, gutter }: { children: ReactNode; gutter: number }) {
  return <View style={[styles.action, { paddingHorizontal: gutter }]}>{children}</View>;
}

const styles = StyleSheet.create({
  back: {
    minHeight: tapTarget.regular,
    marginHorizontal: -space[3],
    paddingRight: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space[1],
  },
  chevron: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expiry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  expiryText: {
    flexShrink: 1,
  },
  reward: {
    paddingVertical: 14,
    paddingHorizontal: space[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
    borderWidth: borderWidth.strong,
    borderColor: colors.pink,
  },
  rewardWords: {
    flex: 1,
    gap: 2,
  },
  action: {
    paddingVertical: space[3],
    gap: space[2],
    backgroundColor: colors.bg,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
});
