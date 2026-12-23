// Pieces the Wallet pages share (canvas 8a to 8c): the way back to Wallet, a reward's row with its
// sparkle, the expiry notice, and the box that keeps one action above the tab bar.
import { ChevronLeft, ChevronRight, Clock } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import type { WalletReward } from '../../data';
import type { CafeLook } from '../../lib/cafeIcon';
import { easing, fadeTo, timeTo } from '../../lib/motion';
import { expiryNotice } from '../../lib/wallet';
import { borderWidth, colors, duration, moments, radii, space, tapTarget } from '../../theme';
import { StreetCanvasLoader } from '../map/StreetCanvasLoader';
import { sheetMap } from '../map/streets/sheetMap';
import { CafeIcon, Icon, PressableScale, Sparkle, Text } from '../ui';

/**
 * A piece of the night streets with the café standing in the middle, its pink ring round it
 * (boards 10.3 and 10.4). The street is cut to `height`, keeping the board's scale.
 * Decorative: the title under it names the café.
 */
/** Where the café stands in the scene, for the drawing and for its outline. */
export const cafeIconIn = (width: number, height: number, top = height - 150) => ({
  width: 112,
  left: width / 2 - 56,
  top,
});

export function CafeScene({
  cafe,
  width,
  height,
  rewardReady = false,
  iconTop,
}: {
  cafe: { id: string; name: string; look?: CafeLook | null };
  width: number;
  height: number;
  rewardReady?: boolean;
  /** Where the top of the café stands; by default low in the scene, as board 10.3 draws it. */
  iconTop?: number;
}) {
  // The street behind the café sheet (board 3.11) is tall enough to run on below the café. It is
  // drawn 1.4 times wider than the scene so the café's ground on it (147, 242 of 390 by 576)
  // can sit under the café in the middle, with street on both sides.
  const icon = cafeIconIn(width, height, iconTop);
  const streetWidth = width * 1.4;
  const scale = streetWidth / 390;
  const streetLeft = width / 2 - 147 * scale;
  const streetTop = icon.top + 88 - 242 * scale;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.scene, { width, height }]}
    >
      <View style={[styles.sceneStreet, { left: streetLeft, top: streetTop }]}>
        <StreetCanvasLoader scene={sheetMap} width={streetWidth} height={576 * scale} />
      </View>
      <CafeIcon
        cafe={cafe}
        tone="pink"
        focused
        rewardReady={rewardReady}
        width={icon.width}
        style={[styles.sceneIcon, { left: icon.left, top: icon.top }]}
      />
    </View>
  );
}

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
  const shown = useSharedValue(0);
  useEffect(() => {
    if (grow === null) return;
    shown.set(grow ? timeTo(1, duration.standard, easing.out, duration.standard) : fadeTo(1));
  }, [grow, shown]);
  const look = useAnimatedStyle(() => ({
    // Growing, it is there from the start; fading, it arrives.
    opacity: grow ? 1 : shown.value,
    transform: [
      { scale: grow ? interpolate(shown.value, [0, 1], [moments.sparkleFromScale, 1]) : 1 },
    ],
  }));
  return (
    <Animated.View style={look} testID="reward-sparkle">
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

export const styles = StyleSheet.create({
  scene: {
    overflow: 'hidden',
  },
  sceneStreet: {
    position: 'absolute',
  },
  sceneIcon: {
    position: 'absolute',
  },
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
