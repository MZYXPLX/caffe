// The night scene under the labels, in one Skia canvas: the ground grid, the walking route, the
// ring where you stand and every hut. On the web this module loads only after CanvasKit (see
// MapCanvasLoader.web.tsx).
import { Canvas, DashPathEffect, Group, Oval, Path } from '@shopify/react-native-skia';
import { StyleSheet } from 'react-native';

import type { Point } from '../../lib/map/geo';
import { borderWidth, colors, explore } from '../../theme';
import type { HutLook } from './hutLook';
import { HutShapes } from './HutShapes';
import { HUT_VIEW } from './hutView';

export type MapCanvasProps = {
  grid: { lines: string; tiles: string };
  /** The walk to the selected café; `progress` from 0 to 1 draws it from you. */
  route: { points: Point[]; progress: number } | null;
  you: Point | null;
  /** Back to front. */
  huts: { id: string; left: number; top: number; scale: number; look: HutLook }[];
};

const svgLine = (points: Point[]) =>
  points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');

export default function MapCanvas({ grid, route, you, huts }: MapCanvasProps) {
  return (
    <Canvas style={StyleSheet.absoluteFill}>
      <Path path={grid.lines} color={colors.line} opacity={0.6} style="stroke" strokeWidth={1} />
      <Path path={grid.tiles} color={colors.mapTile} />
      <Path path={grid.tiles} color={colors.line} opacity={0.5} style="stroke" strokeWidth={1} />
      {route ? (
        <Path
          path={svgLine(route.points)}
          end={route.progress}
          color={colors.pink}
          style="stroke"
          strokeWidth={explore.routeWidth}
          strokeCap="round"
          strokeJoin="round"
        >
          <DashPathEffect intervals={[...explore.routeDash]} />
        </Path>
      ) : null}
      {you ? (
        <Group>
          <Oval
            x={you.x - explore.youWidth / 2}
            y={you.y - explore.youHeight / 2}
            width={explore.youWidth}
            height={explore.youHeight}
            color={colors.surfaceInner}
          />
          <Oval
            x={you.x - explore.youWidth / 2}
            y={you.y - explore.youHeight / 2}
            width={explore.youWidth}
            height={explore.youHeight}
            color={colors.line}
            style="stroke"
            strokeWidth={borderWidth.hairline}
          />
          <Oval
            x={you.x - explore.youDot / 2}
            y={you.y - explore.youDot / 2}
            width={explore.youDot}
            height={explore.youDot}
            color={colors.text}
          />
        </Group>
      ) : null}
      {huts.map(({ id, left, top, scale, look }) => (
        <Group
          key={id}
          transform={[
            { translateX: left },
            { translateY: top },
            { scale },
            { translateX: -HUT_VIEW.x },
          ]}
        >
          <HutShapes look={look} />
        </Group>
      ))}
    </Canvas>
  );
}
