// The top of the full café page (board 8.6): the café lit up on its street, as the sheet left it
// on the map, so sheet and page read as one surface. Decorative: the page says everything.
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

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

/** The warm light in the 100 wide drawing of a café: an ellipse on the ground, soft at its edge. */
const LIGHT = { x: 50, y: 94, rx: 88, ry: 44, strength: 0.4 };

/** The soft light on the ground under a café that is open (board 2.1): the app's one gradient. */
export function GroundLight({ at }: { at: { width: number; left: number; top: number } }) {
  const unit = at.width / 112;
  const width = LIGHT.rx * 2 * unit;
  const height = LIGHT.ry * 2 * unit;
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 2 2"
      preserveAspectRatio="none"
      style={{
        position: 'absolute',
        left: at.left + (LIGHT.x + 6 - LIGHT.rx) * unit,
        top: at.top + (LIGHT.y - LIGHT.ry) * unit,
      }}
      testID="ground-light"
    >
      <Defs>
        <RadialGradient id="ground" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={colors.light} stopOpacity={LIGHT.strength} />
          <Stop offset="0.45" stopColor={colors.light} stopOpacity={LIGHT.strength * 0.7} />
          <Stop offset="1" stopColor={colors.light} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={1} cy={1} rx={1} ry={1} fill="url(#ground)" />
    </Svg>
  );
}

/**
 * The night street with the café standing on it at `ground`, for the page and for "Show my card".
 * Without a café the street is there alone.
 */
export function CafeOnGround({
  cafe,
  tone,
  closed,
  ground,
  scale,
  icon,
}: {
  cafe: Pick<MapCafe, 'id' | 'name' | 'look'> | null;
  tone: ReturnType<typeof hutTone>;
  closed: boolean;
  /** Where the café stands, in the picture. */
  ground: { x: number; y: number };
  /** The street's size against board 3.11. */
  scale: number;
  icon: { width: number; left: number; top: number };
}) {
  const width = SCENE.width * scale;
  return (
    <>
      <View
        style={{
          position: 'absolute',
          left: ground.x - SCENE.ground.x * scale,
          top: ground.y - SCENE.ground.y * scale,
        }}
      >
        <StreetCanvasLoader
          scene={sheetMap}
          width={width}
          height={(SCENE.height * width) / SCENE.width}
        />
      </View>
      {cafe ? (
        <>
          {closed ? null : <GroundLight at={icon} />}
          <CafeIcon
            cafe={cafe}
            tone={tone}
            closed={closed}
            focused
            width={icon.width}
            style={{ position: 'absolute', left: icon.left, top: icon.top }}
          />
        </>
      ) : null}
    </>
  );
}

export function CafeHero({ cafe, now, width }: { cafe: MapCafe; now: number; width: number }) {
  const scale = width / BOARD.width;
  const { height, icon } = heroAt(width);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.hero, { height }]}
      testID="cafe-hero"
    >
      <CafeOnGround
        cafe={cafe}
        tone={hutTone(cafe)}
        closed={hoursStatus(cafe, now) === 'closed'}
        ground={{ x: width / 2, y: BOARD.ground * scale }}
        scale={scale * ZOOM}
        icon={icon}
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
