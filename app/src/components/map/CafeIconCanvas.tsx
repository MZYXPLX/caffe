// One café on its own layer. Its drawing is rendered once into a picture at the screen's pixel
// density and shown as a plain image, kept for every café that looks the same: an image moves
// with the map's layers in the same frame and costs no drawing surface of its own, where a live
// Skia canvas per café is a surface of its own that the phone redraws and composes apart. If
// Skia cannot render to an image here, the café falls back to its own canvas, drawn the same way.
// On the web this module loads only after CanvasKit (see CafeIconCanvasLoader.web.tsx), because
// Skia's web build needs it at import time. A map that draws many cafés into one canvas uses
// `CafeIconDrawing` directly.
import { Canvas } from '@shopify/react-native-skia';
import { Image } from 'react-native';

import { ICON_VIEW, type CafeIconStatus, type CafeLook } from '../../lib/cafeIcon';
import { CafeIconDrawing } from './CafeIconSkia';
import { cafeImage } from './cafeImage';

export type CafeIconCanvasProps = CafeIconStatus & {
  look: CafeLook;
  /** Width in px; the canvas is the icon's box, 112 by 118 at this scale. */
  width: number;
  opacity?: number;
};

export default function CafeIconCanvas({ width, opacity = 1, ...props }: CafeIconCanvasProps) {
  const scale = width / ICON_VIEW.width;
  const height = ICON_VIEW.height * scale;
  const { look, ...status } = props;
  const uri = opacity === 1 ? cafeImage(width, look, status) : null;
  if (uri) {
    return (
      <Image
        source={{ uri, width, height }}
        fadeDuration={0}
        style={{ position: 'absolute', left: 0, top: 0, width, height }}
      />
    );
  }
  return (
    <Canvas style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      <CafeIconDrawing
        {...props}
        opacity={opacity}
        width={width}
        x={(ICON_VIEW.ground.x - ICON_VIEW.x) * scale}
        y={ICON_VIEW.ground.y * scale}
      />
    </Canvas>
  );
}
