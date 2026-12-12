// The glass hut drawn with React Native Skia (D21). Geometry from the canvas Hut board, in its
// 112 by 118 view box (x from -6 to 106). On the web this module loads only after CanvasKit
// (see HutCanvasLoader.web.tsx), because Skia's web build needs it at import time.
import { BlurMask, Canvas, DashPathEffect, Group, Oval, Path } from '@shopify/react-native-skia';

import type { HutLook } from './hutLook';

const VIEW_W = 112;
const VIEW_X = -6;
const VIEW_H = 118;

export type HutCanvasProps = {
  look: HutLook;
  width: number;
  height: number;
};

const BASE = 'M3 88L50 64.5L97 88L50 111.5Z';
const LEFT = 'M15 40L50 57.5L50 97.5L15 80Z';
const RIGHT = 'M50 57.5L85 40L85 80L50 97.5Z';
const TOP = 'M15 40L50 22.5L85 40L50 57.5Z';
const BACK = 'M50 22.5L50 62.5M15 80L50 62.5L85 80';
const STRIPS = 'M24 47.5V81.5M33 52V86M42 56.5V90.5M58 56.5V90.5M67 52V86M76 47.5V81.5';
const STACK = 'M15 53.3L50 70.8L85 53.3M15 66.6L50 84.1L85 66.6';
const CUP = [
  'M42 36.5h13v4.5a5 5 0 0 1-5 5h-3a5 5 0 0 1-5-5z',
  'M55 38h1.5a2.3 2.3 0 0 1 0 4.6H55',
  'M45.5 30.5v2.5M48.5 29.5v3.5M51.5 30.5v2.5',
].join('');
const SPARKLE = 'M90 2l2.2 6.3 6.3 2.2-6.3 2.2L90 19l-2.2-6.3-6.3-2.2 6.3-2.2z';

/** Halo room around the hut so the blur is not cut off, in view box units. */
export const HALO_PAD = 16;

export default function HutCanvas({ look, width, height }: HutCanvasProps) {
  const scale = width / VIEW_W;
  const pad = HALO_PAD * scale;
  const c = look.glass;
  return (
    <Canvas
      style={{
        position: 'absolute',
        left: -pad,
        top: -pad,
        width: width + pad * 2,
        height: height + pad * 2,
      }}
    >
      <Group
        transform={[{ translateX: pad }, { translateY: pad }, { scale }, { translateX: -VIEW_X }]}
      >
        {/* The soft halo under the hut: the one gradient-like effect allowed. */}
        <Oval
          x={VIEW_X + 0.06 * VIEW_W}
          y={0.6 * VIEW_H}
          width={0.88 * VIEW_W}
          height={0.32 * VIEW_H}
          color={c}
          opacity={look.haloOpacity}
        >
          <BlurMask blur={14} style="normal" />
        </Oval>
        <Path path={BASE} color={look.plate} opacity={0.55} />
        <Path
          path={BASE}
          color={c}
          opacity={look.baseStroke}
          style="stroke"
          strokeWidth={1.2}
          strokeJoin="round"
        />
        <Oval
          x={-3}
          y={65}
          width={106}
          height={50}
          color={c}
          opacity={look.ring}
          style="stroke"
          strokeWidth={1.6}
        >
          <DashPathEffect intervals={[4, 4]} />
        </Oval>
        <Path path={BACK} color={c} opacity={look.back} style="stroke" strokeWidth={1} />
        <Path path={LEFT} color={c} opacity={look.faceLeft} />
        <Path
          path={LEFT}
          color={c}
          opacity={look.edge}
          style="stroke"
          strokeWidth={1.4}
          strokeJoin="round"
        />
        <Path path={RIGHT} color={c} opacity={look.faceRight} />
        <Path
          path={RIGHT}
          color={c}
          opacity={look.edge}
          style="stroke"
          strokeWidth={1.4}
          strokeJoin="round"
        />
        <Path
          path={STRIPS}
          color={c}
          opacity={look.strips}
          style="stroke"
          strokeWidth={2}
          strokeCap="round"
        />
        <Path path={STACK} color={c} opacity={look.stack} style="stroke" strokeWidth={1.2} />
        <Path path={TOP} color={c} opacity={look.top} />
        <Path
          path={TOP}
          color={c}
          opacity={look.edge}
          style="stroke"
          strokeWidth={1.4}
          strokeJoin="round"
        />
        <Path
          path={CUP}
          color={look.cup}
          opacity={look.cupOpacity}
          style="stroke"
          strokeWidth={1.6}
          strokeCap="round"
          strokeJoin="round"
        />
        <Path path={SPARKLE} color={look.sparkle} opacity={look.sparkleOpacity} />
      </Group>
    </Canvas>
  );
}
