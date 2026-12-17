// A café lit up on its street: the picture at the top of Home's check-in card (7.1, 7.2) and, with
// StreetUnder alone, the street behind the counter invite's café (6.1). Decorative: the words beside
// it name the café.
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { CafeLook } from '../../lib/cafeIcon';
import { colors } from '../../theme';
import { StreetCanvasLoader } from '../map/StreetCanvasLoader';
import { sheetMap } from '../map/streets/sheetMap';
import { CafeIcon } from '../ui';

/** Where a café's ground sits on the street behind the café sheet (board 3.11), 390 by 576. */
const GROUND = { x: 147, y: 242 };
const SHEET = { width: 390, height: 576 };

/** How far below its top a café icon's ground is, as a share of its width (CafeScene: 88 of 112). */
export const GROUND_SHARE = 88 / 112;

/**
 * The street behind the café sheet, drawn at `scale` and moved so its empty café ground lands at
 * (`groundX`, `groundY`) of the box it fills. Put a café icon on that ground.
 */
export function StreetUnder({
  groundX,
  groundY,
  scale,
}: {
  groundX: number;
  groundY: number;
  scale: number;
}) {
  return (
    <View
      pointerEvents="none"
      style={[styles.street, { left: groundX - GROUND.x * scale, top: groundY - GROUND.y * scale }]}
    >
      <StreetCanvasLoader
        scene={sheetMap}
        width={SHEET.width * scale}
        height={SHEET.height * scale}
      />
    </View>
  );
}

export function CafeOnStreet({
  cafe,
  width,
  height,
  iconWidth = 72,
  iconTop = 24,
  tone = 'pink',
  children,
}: {
  cafe: { id: string; name: string; look?: CafeLook | null };
  width: number;
  height: number;
  iconWidth?: number;
  iconTop?: number;
  /** Pink where the person holds a card here; white elsewhere (D65). */
  tone?: 'pink' | 'white';
  children?: ReactNode;
}) {
  // The street keeps the map's proportion to the café: 112 wide on a street 1.26 times the board.
  // Never narrower than the box: the street reaches both sides of it.
  const reach = width / 2 / Math.min(GROUND.x, SHEET.width - GROUND.x);
  const scale = Math.max((iconWidth / 112) * 1.26, reach * 1.02);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.scene, { width, height }]}
    >
      <StreetUnder groundX={width / 2} groundY={iconTop + iconWidth * GROUND_SHARE} scale={scale} />
      <CafeIcon
        cafe={cafe}
        tone={tone}
        focused
        width={iconWidth}
        style={[styles.icon, { left: width / 2 - iconWidth / 2, top: iconTop }]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  scene: {
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
  street: {
    position: 'absolute',
  },
  icon: {
    position: 'absolute',
  },
});
