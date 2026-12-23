// The top of the full café page (board 8.6): the café lit up on its street, as the sheet left it
// on the map, so sheet and page read as one surface. Decorative: the page says everything.
import { StyleSheet, View } from 'react-native';

import type { MapCafe } from '../../data';
import { hoursStatus } from '../../lib/cafe';
import { cafeIconHeight } from '../../lib/cafeIcon';
import { hutTone } from '../../lib/map/cafes';
import { colors } from '../../theme';
import { StreetCanvasLoader } from '../map/StreetCanvasLoader';
import { sheetMap } from '../map/streets/sheetMap';
import { CafeIcon } from '../ui';

/** Board 8.6 draws the street 390 by 320, the café standing at the middle, low down. */
const BOARD = { width: 390, height: 320, ground: 250 };
/** The street scene of board 3.11, where the café in focus stands. */
const SCENE = { width: 390, height: 576, ground: { x: 147, y: 242 } };
const ICON = 96;
/** The board draws the street and the café 1.4 times the map's size, so they fill the width. */
const ZOOM = 1.4;

/** How tall the picture is on a screen this wide. */
export const cafeHeroHeight = (width: number) => (BOARD.height * width) / BOARD.width;

/** How tall it is, and where the café stands in it: for the drawing and for its outline. */
export function heroAt(width: number) {
  const scale = width / BOARD.width;
  // The café grows with its street, so it stands in step with it.
  const icon = ICON * scale * ZOOM;
  return {
    height: cafeHeroHeight(width),
    icon: {
      width: icon,
      left: width / 2 - (56 / 112) * icon,
      top: BOARD.ground * scale - (88 / 118) * cafeIconHeight(icon),
    },
  };
}

export function CafeHero({ cafe, now, width }: { cafe: MapCafe; now: number; width: number }) {
  const scale = width / BOARD.width;
  const { height, icon } = heroAt(width);
  const groundX = width / 2;
  const groundY = BOARD.ground * scale;
  const sceneScale = scale * ZOOM;
  const sceneWidth = SCENE.width * sceneScale;
  const closed = hoursStatus(cafe, now) === 'closed';
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.hero, { height }]}
      testID="cafe-hero"
    >
      <View
        style={{
          position: 'absolute',
          left: groundX - SCENE.ground.x * sceneScale,
          top: groundY - SCENE.ground.y * sceneScale,
        }}
      >
        <StreetCanvasLoader
          scene={sheetMap}
          width={sceneWidth}
          height={(SCENE.height * sceneWidth) / SCENE.width}
        />
      </View>
      <CafeIcon
        cafe={cafe}
        tone={hutTone(cafe)}
        closed={closed}
        focused
        width={icon.width}
        style={{ position: 'absolute', left: icon.left, top: icon.top }}
      />
    </View>
  );
}

export const styles = StyleSheet.create({
  hero: {
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
});
