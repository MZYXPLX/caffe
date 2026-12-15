// One glass hut in its own Skia canvas. On the web this module loads only after CanvasKit
// (see HutCanvasLoader.web.tsx), because Skia's web build needs it at import time.
import { Canvas, Group } from '@shopify/react-native-skia';

import type { HutLook } from './hutLook';
import { HutShapes } from './HutShapes';
import { HUT_VIEW } from './hutView';

export type HutCanvasProps = {
  look: HutLook;
  width: number;
  height: number;
};

/** Halo room around the hut so the blur is not cut off, in view box units. */
export const HALO_PAD = 16;

export default function HutCanvas({ look, width, height }: HutCanvasProps) {
  const scale = width / HUT_VIEW.width;
  const pad = HALO_PAD * scale;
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
        transform={[
          { translateX: pad },
          { translateY: pad },
          { scale },
          { translateX: -HUT_VIEW.x },
        ]}
      >
        <HutShapes look={look} />
      </Group>
    </Canvas>
  );
}
