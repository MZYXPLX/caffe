// An empty lot on a quiet street (boards 8.9 and 8.19): where the café nobody could find would stand. The
// map's own streets, with the ring of the café in focus around nothing.
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';

import { columns } from '../../lib/map/scroll';
import { streetMap } from '../../lib/map/streets';
import { colors } from '../../theme';
import { StreetCanvasLoader } from '../map/StreetCanvasLoader';
import { fadedAtTop } from '../map/streets/fade';
import type { StreetScene } from '../map/streets/types';

/** Half the lot and half the ring, across and down, in the map's own units. */
const LOT = { x: 40, y: 20 };
const RING = { x: 45.5, y: 21.5, stroke: 1.6, dash: [4, 3] };

export type LotPlace = {
  width: number;
  height: number;
  /** How far down the picture the lot is: it stands in the middle across. */
  lotY: number;
  /** How large the streets are against the map's. */
  scale: number;
  quiet?: boolean;
};

/** The streets around the lot, cut to the picture. */
export function lotScene({ width, height, lotY, scale }: Omit<LotPlace, 'quiet'>): StreetScene {
  const w = width / scale;
  const h = height / scale;
  const above = lotY / scale;
  // Wide enough that the streets reach both edges with the front café's lot in the middle.
  const mapWidth = Math.ceil(w) + 400;
  const lotX = columns(mapWidth)[1]!;
  const { bands } = streetMap(mapWidth, 1, Math.ceil(Math.max(above, h - above)));
  return fadedAtTop({
    view: [lotX - w / 2, -above, w, h],
    shapes: bands.flatMap((band) => [...band.scene.shapes]),
  });
}

/**
 * The streets around a lot, for behind an empty one and behind the café of "Show my card". `quiet`: at
 * half their strength, where words stand on them (8.19, 9.1).
 */
export function LotStreets({ width, height, lotY, scale, quiet = false }: LotPlace) {
  const scene = useMemo(
    () => lotScene({ width, height, lotY, scale }),
    [width, height, lotY, scale],
  );
  return (
    <View style={[StyleSheet.absoluteFill, quiet ? styles.quiet : null]}>
      <StreetCanvasLoader scene={scene} width={width} height={height} />
    </View>
  );
}

export function EmptyLot({ width, height, lotY, scale, quiet }: LotPlace) {
  const x = width / 2;
  const [across, down] = [LOT.x * scale, LOT.y * scale];
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="An empty lot on a quiet street"
      pointerEvents="none"
      style={[styles.picture, { width, height }]}
    >
      <LotStreets width={width} height={height} lotY={lotY} scale={scale} quiet={quiet} />
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Path
          d={`M${x} ${lotY - down}L${x + across} ${lotY}L${x} ${lotY + down}L${x - across} ${lotY}Z`}
          fill={colors.surface}
          stroke={colors.line}
          strokeWidth={1}
        />
        <Ellipse
          cx={x}
          cy={lotY}
          rx={RING.x * scale}
          ry={RING.y * scale}
          fill="none"
          stroke={colors.text}
          strokeWidth={RING.stroke * scale}
          strokeDasharray={RING.dash.map((n) => n * scale)}
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  picture: {
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
  quiet: {
    opacity: 0.5,
  },
});
