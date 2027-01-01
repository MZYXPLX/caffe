// The top of the full café page (board 8.6): the café lit up on its street, as the sheet left it
// on the map, so sheet and page read as one surface. Decorative: the page says everything.
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import type { MapCafe } from '../../data';
import { type DoorPeople } from '../../lib/beingHere';
import { hoursStatus } from '../../lib/cafe';
import { cafeIconHeight } from '../../lib/cafeIcon';
import { hutTone } from '../../lib/map/cafes';
import { colors } from '../../theme';
import { cafeSurface } from '../../theme/motion';
import { DoorBubbles } from '../map/Bubbles';
import { TRIAL } from '../../lib/trial';
import { StreetCanvasLoader } from '../map/StreetCanvasLoader';
import { fadedAtTop } from '../map/streets/fade';
import { sheetMap } from '../map/streets/sheetMap';
import type { StreetScene } from '../map/streets/types';
import { CafeIcon } from '../ui';
import { HeroPeople, HeroPicture } from './surface/Hero';

/** Board 8.6 draws the street 390 by 320, the café standing at the middle, low down. */
const BOARD = { width: 390, height: 320, ground: 250 };
/** The street scene of board 3.11, where the café in focus stands. */
const SCENE = { width: 390, height: 576, ground: { x: 147, y: 242 } };
const ICON = 96;
/** The board draws the street and the café 1.4 times the map's size, so they fill the width. */
const ZOOM = cafeSurface.zoom;

/** How tall the picture is on a screen this wide. */
export const cafeHeroHeight = (width: number) => (BOARD.height * width) / BOARD.width;

/** How tall it is, and where the café stands in it: for the drawing and for its outline. */
export function heroAt(width: number) {
  const scale = width / BOARD.width;
  // The café grows with its street, so it stands in step with it.
  const icon = ICON * scale * ZOOM;
  return {
    height: cafeHeroHeight(width),
    /** Where the café stands in it, and how much larger than on the map. */
    ground: { x: width / 2, y: BOARD.ground * scale },
    zoom: scale * ZOOM,
    icon: {
      width: icon,
      left: width / 2 - (56 / 112) * icon,
      top: BOARD.ground * scale - (88 / 118) * cafeIconHeight(icon),
    },
  };
}

/** The warm light in the 100 wide drawing of a café: an ellipse on the ground, soft at its edge. */
const LIGHT = { x: 50, y: 94, rx: 88, ry: 44, strength: 0.4, low: 0.15 };

/** The part of the street the page shows, faded at its top. Made once: it is the same on every phone. */
let street: StreetScene | null = null;
const heroStreet = () => {
  const top = SCENE.ground.y - BOARD.ground / ZOOM;
  const shown = SCENE.height - top;
  street ??= fadedAtTop({ view: [0, top, SCENE.width, shown], shapes: sheetMap.shapes });
  return street;
};

/** The soft light on the ground under a café (board 2.1): the app's one gradient. */
function GroundLight({
  at,
  low,
}: {
  at: { width: number; left: number; top: number };
  low: boolean;
}) {
  const unit = at.width / 112;
  const strength = low ? LIGHT.low : LIGHT.strength;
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
          <Stop offset="0" stopColor={colors.light} stopOpacity={strength} />
          <Stop offset="0.45" stopColor={colors.light} stopOpacity={strength * 0.7} />
          <Stop offset="1" stopColor={colors.light} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={1} cy={1} rx={1} ry={1} fill="url(#ground)" />
    </Svg>
  );
}

/** The café standing on its street: on its page, and with its warm light over "Show my card". */
export function CafeOnGround({
  cafe,
  tone,
  closed,
  light = false,
  low = false,
  rewardReady = false,
  icon,
}: {
  cafe: Pick<MapCafe, 'id' | 'name' | 'look'>;
  tone: ReturnType<typeof hutTone>;
  closed: boolean;
  /** The light on the ground: on "Show my card" (9.1) and Home (7.1), not on the page (8.6). */
  light?: boolean;
  /** A weaker light: an event that the café has not answered yet (13.17). */
  low?: boolean;
  /** Its reward is drawn into the scene (4.3): on Home, when that comes first. */
  rewardReady?: boolean;
  icon: { width: number; left: number; top: number };
}) {
  return (
    <>
      {light ? <GroundLight at={icon} low={low} /> : null}
      <CafeIcon
        cafe={cafe}
        tone={tone}
        closed={closed}
        rewardReady={rewardReady}
        focused
        width={icon.width}
        style={{ position: 'absolute', left: icon.left, top: icon.top }}
      />
    </>
  );
}

/** From where the café stands to the bubbles of who is there (8.22). */
const DOOR = { side: 41, top: -43 };

export function CafeHero({
  cafe,
  now,
  width,
  people = null,
}: {
  cafe: MapCafe;
  now: number;
  width: number;
  /** Friends who are there, and the person once friends can see them. */
  people?: DoorPeople | null;
}) {
  const scale = (width / BOARD.width) * ZOOM;
  const { height, icon } = heroAt(width);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height }}
      testID="cafe-hero"
    >
      <HeroPicture style={styles.hero} height={height}>
        <View style={{ position: 'absolute', top: 0, left: width / 2 - SCENE.ground.x * scale }}>
          {TRIAL === 2 ? null : (
            <StreetCanvasLoader scene={heroStreet()} width={SCENE.width * scale} height={height} />
          )}
        </View>
        <CafeOnGround
          cafe={cafe}
          tone={hutTone(cafe)}
          closed={hoursStatus(cafe, now) === 'closed'}
          icon={icon}
        />
      </HeroPicture>
      {people ? (
        <HeroPeople
          left={width / 2 + (DOOR.side * width) / BOARD.width}
          top={((BOARD.ground + DOOR.top) * width) / BOARD.width}
        >
          <DoorBubbles people={people} />
        </HeroPeople>
      ) : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  hero: {
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
});
