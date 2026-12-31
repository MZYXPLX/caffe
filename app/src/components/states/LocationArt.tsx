// The top of 18.1 and 18.2: three cafés on a piece of the night map, the nearest in front with the ring
// of the café in focus. The streets are the map's own, so the cafés stand on its lots.
import { useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { cafeIconHeight, type CafeLook } from '../../lib/cafeIcon';
import { columns, ROW } from '../../lib/map/scroll';
import { streetMap } from '../../lib/map/streets';
import { screenGutter } from '../../theme';
import { StreetCanvasLoader } from '../map/StreetCanvasLoader';
import { fadedAtTop } from '../map/streets/fade';
import { CafeIcon } from '../ui';

/** On the board, 390 wide: the nearest café stands here, on a street this much larger than the map. */
const BOARD = { width: 390, height: 330, left: 150, ground: 242, street: 1.15, icon: 96 };
/** On a low phone everything is smaller, so that the words under it stay in view: they and the buttons take this. */
const MOST = 0.34;
const BELOW = 514;
/** Its lower edge goes down into the dark over this much of the street, gone before the part that is cut off. */
const FADE = { below: 96, gone: 30 };
/** How far down its icon a café stands. */
const GROUND = 88 / 118;

/** From the nearest: how many of the map's columns to its right, how many rows up, and how much it shows. */
const CAFES: { look: CafeLook; right: number; up: number; opacity: number }[] = [
  { look: { building: 'cornerShop', paint: 'brick' }, right: -1, up: 2, opacity: 0.2 },
  { look: { building: 'roundCafe', paint: 'mustard' }, right: 1, up: 1, opacity: 0.55 },
  { look: { building: 'cornerShop', paint: 'bottle' }, right: 0, up: 0, opacity: 1 },
];

/** `fromTop` is how far below the top of the screen the page's own content starts: this reaches up to it. */
export function LocationArt({ fromTop }: { fromTop: number }) {
  const { width, height: screen } = useWindowDimensions();
  const height = Math.round(
    Math.min((width * BOARD.height) / BOARD.width, screen * MOST, screen - BELOW),
  );
  const size = height / BOARD.height;
  const zoom = BOARD.street * size;
  const [left, ground] = [(width * BOARD.left) / BOARD.width, BOARD.ground * size];
  // Wide enough that the streets reach both edges.
  const mapWidth = Math.ceil(width / zoom) + 400;
  const column = columns(mapWidth);
  const scene = useMemo(() => {
    const lot = columns(mapWidth)[1]!;
    const { bands } = streetMap(mapWidth, CAFES.length, Math.ceil(height / zoom));
    return fadedAtTop(
      {
        view: [lot - left / zoom, -ground / zoom, width / zoom, height / zoom - FADE.gone],
        shapes: bands.flatMap((band) => [...band.scene.shapes]),
      },
      { below: FADE.below },
    );
  }, [mapWidth, height, zoom, left, ground, width]);
  const icon = BOARD.icon * zoom;
  return (
    <View
      style={[styles.art, { height, marginTop: -fromTop, marginHorizontal: -screenGutter(width) }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Three cafés lit up on the night map"
    >
      <StreetCanvasLoader scene={scene} width={width} height={height} />
      {CAFES.map(({ look, right, up, opacity }) => (
        <CafeIcon
          key={up}
          cafe={{ id: look.building, name: '', look }}
          tone={up === 0 ? 'pink' : 'white'}
          focused={up === 0}
          width={icon}
          style={[
            styles.cafe,
            {
              left: left + (column[1 + right]! - column[1]!) * zoom - icon / 2,
              top: ground - up * ROW * zoom - GROUND * cafeIconHeight(icon),
              opacity,
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  art: { overflow: 'hidden' },
  cafe: { position: 'absolute' },
});
