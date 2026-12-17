import { StyleSheet, View } from 'react-native';

import { cafeIconHeight, type CafeLook, type CafeTone } from '../../lib/cafeIcon';
import { borderWidth, colors, radii, space } from '../../theme';
import { Text } from '../ui/Text';
import { CafeIcon } from '../ui/CafeIcon';
import { sheetMap } from './streets/sheetMap';
import { StreetCanvasLoader } from './StreetCanvasLoader';

/** Board 3.11 draws the map 390 wide, with the café in focus standing here. */
const BOARD = { width: 390, height: 576, ground: { x: 147, y: 242 } };
const ICON = 96;

export type SheetMapProps = {
  /** The café in focus. */
  cafe: { id: string; name: string; look?: CafeLook | null };
  tone: CafeTone;
  closed?: boolean;
  rewardReady?: boolean;
  /** A café where you hold a card that also counts for a challenge: a cyan diamond on its label. */
  inChallenge?: boolean;
  /** The map's size: the room between the screen's header and its tab bar. */
  width: number;
  height: number;
  /**
   * Where the sheet's top edge is, from the top of the map. The café stands clear above it;
   * by default where the board has it.
   */
  sheetTop?: number;
  testID?: string;
};

/**
 * The map as it looks behind the café sheet at peek (board 3.11): the night streets, and the
 * café in focus with its ring and filled label, kept clear of the sheet. The live Explore map
 * (N2) moves its own rows; this is the same picture for a sheet opened anywhere else.
 * Decorative: the sheet says everything.
 */
export function SheetMap({
  cafe,
  tone,
  closed = false,
  rewardReady = false,
  inChallenge = false,
  width,
  height,
  sheetTop,
  testID,
}: SheetMapProps) {
  const scale = width / BOARD.width;
  const boardGround = BOARD.ground.y * scale;
  // Keep the café's ring and lot 24 above the sheet, and its label under the top of the map.
  const lowest = sheetTop === undefined ? boardGround : sheetTop - 24 - (ICON * 30) / 118;
  const groundY = Math.max(ICON, Math.min(boardGround, lowest));
  const groundX = BOARD.ground.x * scale;
  const iconHeight = cafeIconHeight(ICON);
  const iconTop = groundY - (88 / 118) * iconHeight;
  const iconLeft = groundX - (56 / 112) * ICON;
  const fill = closed ? 'surfaceInner' : tone;
  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.map, { width, height }]}
    >
      <StreetCanvasLoader
        scene={sheetMap}
        width={width}
        height={(BOARD.height * width) / BOARD.width}
      />
      <CafeIcon
        cafe={cafe}
        tone={tone}
        closed={closed}
        rewardReady={rewardReady}
        focused
        width={ICON}
        style={{ position: 'absolute', left: iconLeft, top: iconTop }}
      />
      <View style={[styles.labelRow, { top: iconTop + 6 - 32, left: groundX - 120, width: 240 }]}>
        <View
          style={[
            styles.label,
            { backgroundColor: colors[fill], borderColor: colors[closed ? 'line' : tone] },
          ]}
        >
          {inChallenge && !closed ? <View style={styles.diamond} /> : null}
          <Text
            variant="label"
            weight="semibold"
            color={closed ? 'textMuted' : 'onNeon'}
            maxFontSizeMultiplier={1.5}
            numberOfLines={1}
          >
            {closed ? `${cafe.name} · Closed` : cafe.name}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  map: {
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
  labelRow: {
    position: 'absolute',
    alignItems: 'center',
  },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space[1],
    paddingHorizontal: 10,
    borderWidth: borderWidth.hairline,
    borderRadius: radii.chip,
  },
  // As on the map's labels (ScrollMap): a 7px cyan square turned 45 degrees, edged on the fill.
  diamond: {
    width: 7,
    height: 7,
    marginRight: space[2],
    backgroundColor: colors.cyan,
    borderWidth: borderWidth.hairline,
    borderColor: colors.onNeon,
    transform: [{ rotate: '45deg' }],
  },
});
