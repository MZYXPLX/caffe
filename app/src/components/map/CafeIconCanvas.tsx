// One café in its own Skia canvas, for a café drawn on its own layer. On the web this module
// loads only after CanvasKit (see CafeIconCanvasLoader.web.tsx), because Skia's web build needs it
// at import time. A map that draws many cafés into one canvas uses `CafeIconDrawing` directly.
import { Canvas } from '@shopify/react-native-skia';

import { ICON_VIEW, type CafeIconStatus, type CafeLook } from '../../lib/cafeIcon';
import { CafeIconDrawing } from './CafeIconSkia';

export type CafeIconCanvasProps = CafeIconStatus & {
  look: CafeLook;
  /** Width in px; the canvas is the icon's box, 112 by 118 at this scale. */
  width: number;
  opacity?: number;
};

export default function CafeIconCanvas({ width, ...props }: CafeIconCanvasProps) {
  const scale = width / ICON_VIEW.width;
  const height = ICON_VIEW.height * scale;
  return (
    <Canvas style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      <CafeIconDrawing
        {...props}
        width={width}
        x={(ICON_VIEW.ground.x - ICON_VIEW.x) * scale}
        y={ICON_VIEW.ground.y * scale}
      />
    </Canvas>
  );
}
