// One café on its own layer. Its drawing is rendered once into a picture at the screen's pixel
// density and shown as a plain image, kept for every café that looks the same: an image moves
// with the map's layers in the same frame and costs no drawing surface of its own, where a live
// Skia canvas per café is a surface of its own that the phone redraws and composes apart. If
// Skia cannot render to an image here, the café falls back to its own canvas, drawn the same way.
// On the web this module loads only after CanvasKit (see CafeIconCanvasLoader.web.tsx), because
// Skia's web build needs it at import time. A map that draws many cafés into one canvas uses
// `CafeIconDrawing` directly.
import { Canvas, Skia } from '@shopify/react-native-skia';
import { Image, PixelRatio } from 'react-native';

import { ICON_VIEW, type CafeIconStatus, type CafeLook } from '../../lib/cafeIcon';
import { CafeIconDrawing, cafePictures } from './CafeIconSkia';

export type CafeIconCanvasProps = CafeIconStatus & {
  look: CafeLook;
  /** Width in px; the canvas is the icon's box, 112 by 118 at this scale. */
  width: number;
  opacity?: number;
};

/** Each look's image, by look, status, width and density; null where Skia cannot make one. */
const images = new Map<string, string | null>();

function iconImage(width: number, look: CafeLook, status: CafeIconStatus): string | null {
  const ratio = PixelRatio.get();
  const additions = status.additions ? status.additions.join('+') : '-';
  const key = [
    look.building,
    look.paint,
    status.tone,
    status.closed ? 1 : 0,
    status.focused ? 1 : 0,
    status.rewardReady ? 1 : 0,
    additions,
    width,
    ratio,
  ].join('.');
  const known = images.get(key);
  if (known !== undefined) return known;
  let uri: string | null = null;
  try {
    const scale = width / ICON_VIEW.width;
    const surface = Skia.Surface?.Make(
      Math.ceil(width * ratio),
      Math.ceil(ICON_VIEW.height * scale * ratio),
    );
    if (surface) {
      const canvas = surface.getCanvas();
      // The same place and scale as the canvas below draws the café at.
      canvas.scale(ratio, ratio);
      canvas.translate(-ICON_VIEW.x * scale, 0);
      canvas.scale(scale, scale);
      for (const picture of cafePictures(look, status)) {
        if (picture) canvas.drawPicture(picture);
      }
      surface.flush();
      uri = `data:image/png;base64,${surface.makeImageSnapshot().encodeToBase64()}`;
    }
  } catch {
    uri = null;
  }
  images.set(key, uri);
  return uri;
}

export default function CafeIconCanvas({ width, opacity = 1, ...props }: CafeIconCanvasProps) {
  const scale = width / ICON_VIEW.width;
  const height = ICON_VIEW.height * scale;
  const { look, ...status } = props;
  const uri = opacity === 1 ? iconImage(width, look, status) : null;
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
