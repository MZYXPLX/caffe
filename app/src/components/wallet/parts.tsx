// Pieces the wallet's pages share (10.1 to 10.7): the café on its street over a card, the ways back, and the
// box that keeps one action at the bottom.
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CafeLook } from '../../lib/cafeIcon';
import { borderWidth, colors, space, tapTarget } from '../../theme';
import { StreetCanvasLoader } from '../map/StreetCanvasLoader';
import { sheetMap } from '../map/streets/sheetMap';
import { CafeIcon, Icon, PressableScale, Text } from '../ui';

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

/** The way back at the top of a page that says its own name under it (10.1). */
export function BackArrow({ onPress }: { onPress: () => void }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="Back"
      onPress={onPress}
      style={[styles.chevron, styles.arrow]}
      testID="top-bar-back"
    >
      <Icon icon={ChevronLeft} />
    </PressableScale>
  );
}

/** The one main action, kept at the bottom with a line over it (10.2, 10.3). */
export function ActionBar({ children, gutter }: { children: ReactNode; gutter: number }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.action,
        { paddingHorizontal: gutter, paddingBottom: space[3] + insets.bottom },
      ]}
      testID="wallet-action"
    >
      {children}
    </View>
  );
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
  arrow: {
    marginHorizontal: -space[3],
  },
  action: {
    paddingTop: space[3],
    gap: space[2],
    backgroundColor: colors.bg,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
});
