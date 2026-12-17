// A café lit up on its street: the picture at the top of Home's check-in card (7.1, 7.2).
// Decorative: the words beside it name the café.
import { StyleSheet, View } from 'react-native';

import type { CafeLook } from '../../lib/cafeIcon';
import { colors } from '../../theme';
import { StreetCanvasLoader } from '../map/StreetCanvasLoader';
import { homeStreet } from '../map/streets/homeStreet';
import { CafeIcon } from '../ui';

/** The board draws the picture 350 by 136, the café 96 wide (the map's size) with its top 21 down. */
const BOARD = { width: 350, height: 136 };
const HUT = { top: 21, width: 96 };

/** How tall the picture is at `width`: the board's shape. */
export function cafeOnStreetHeight(width: number): number {
  return Math.round((BOARD.height * width) / BOARD.width);
}

export function CafeOnStreet({
  cafe,
  width,
  tone = 'pink',
}: {
  cafe: { id: string; name: string; look?: CafeLook | null };
  width: number;
  /** Pink where the person holds a card here; white elsewhere (D65). */
  tone?: 'pink' | 'white';
}) {
  const scale = width / BOARD.width;
  const height = cafeOnStreetHeight(width);
  const iconWidth = HUT.width * scale;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.scene, { width, height }]}
      testID="home-street"
    >
      <StreetCanvasLoader scene={homeStreet} width={width} height={height} />
      <CafeIcon
        cafe={cafe}
        tone={tone}
        focused
        width={iconWidth}
        style={[styles.icon, { left: width / 2 - iconWidth / 2, top: HUT.top * scale }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scene: {
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
  icon: {
    position: 'absolute',
  },
});
