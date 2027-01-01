// A piece of night street in its own Skia canvas. The processor draws it once into an image, and the
// canvas shows that. Drawn straight into the canvas it is the phone's graphics chip that draws it,
// and the first time after an install the chip has to prepare for every kind of shape in it: that
// held the whole app still while it opened. On the web this module loads only after CanvasKit (see
// StreetCanvasLoader.web.tsx).
import {
  Canvas,
  createPicture,
  Group,
  Image,
  PaintStyle,
  Picture,
  Skia,
  StrokeCap,
  StrokeJoin,
  type CanvasRef,
  type SkImage,
  type SkPicture,
} from '@shopify/react-native-skia';
import { memo, useEffect, useMemo, useRef } from 'react';
import { PixelRatio, Platform } from 'react-native';

import { STREET_INK } from '../../theme';
import type { StreetScene } from './streets/types';

const pictures = new WeakMap<StreetScene, SkPicture>();

/** The scene recorded once into a picture, kept while the scene lives. */
export function streetPicture(scene: StreetScene): SkPicture {
  let pic = pictures.get(scene);
  if (!pic) {
    const [x, y, w, h] = scene.view;
    pic = createPicture(
      (canvas) => {
        for (const [d, fill, stroke, strokeWidth, opacity, strokeOpacity, round] of scene.shapes) {
          const path = Skia.Path.MakeFromSVGString(d);
          if (!path) continue;
          if (fill >= 0) {
            const paint = Skia.Paint();
            paint.setAntiAlias(true);
            paint.setColor(Skia.Color(STREET_INK[fill]!));
            paint.setAlphaf(opacity);
            canvas.drawPath(path, paint);
          }
          if (stroke >= 0) {
            const paint = Skia.Paint();
            paint.setAntiAlias(true);
            paint.setStyle(PaintStyle.Stroke);
            paint.setStrokeWidth(strokeWidth);
            paint.setColor(Skia.Color(STREET_INK[stroke]!));
            paint.setAlphaf(opacity * strokeOpacity);
            if (round) {
              paint.setStrokeCap(StrokeCap.Round);
              paint.setStrokeJoin(StrokeJoin.Round);
            }
            canvas.drawPath(path, paint);
          }
        }
      },
      Skia.XYWHRect(x, y, w, h),
    );
    pictures.set(scene, pic);
  }
  return pic;
}

/** The scene as an image, a pixel for each pixel of the screen; null where Skia cannot make one. */
function streetImage(scene: StreetScene, width: number, height: number): SkImage | null {
  try {
    const ratio = PixelRatio.get();
    const surface = Skia.Surface?.Make(Math.ceil(width * ratio), Math.ceil(height * ratio));
    if (!surface) return null;
    const [x, y, w] = scene.view;
    const scale = (width / w) * ratio;
    const canvas = surface.getCanvas();
    canvas.scale(scale, scale);
    canvas.translate(-x, -y);
    canvas.drawPicture(streetPicture(scene));
    surface.flush();
    return surface.makeImageSnapshot();
  } catch {
    return null;
  }
}

/**
 * A street is given to its canvas once and then stands still. Skia (2.14) forgets to draw what it is given
 * while it is drawing its first, empty picture: the café then stood in the dark until the page was left. So
 * the canvas is asked again, this long after the street came: it is one image, already made.
 */
const AGAIN_MS = [400, 1500] as const;

export type StreetCanvasProps = {
  scene: StreetScene;
  width: number;
  height: number;
};

/**
 * Draws the scene to cover the box: scaled to its width, anchored at the top left. Memoised: a
 * canvas that renders again is drawn again by the phone, also when nothing in it has changed.
 */
export default memo(function StreetCanvas({
  scene,
  width: boxWidth,
  height: boxHeight,
}: StreetCanvasProps) {
  // Whole pixels: on the web a canvas with a fractional size draws nothing (360 wide, for one).
  const width = Math.round(boxWidth);
  const height = Math.round(boxHeight);
  const [x, y, w] = scene.view;
  const scale = width / w;
  // Kept only while it is shown: an image as wide as the phone is some megabytes.
  const image = useMemo(() => streetImage(scene, width, height), [scene, width, height]);
  const ratio = PixelRatio.get();
  const canvas = useRef<CanvasRef>(null);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const again = AGAIN_MS.map((ms) => setTimeout(() => canvas.current?.redraw(), ms));
    return () => again.forEach(clearTimeout);
  }, [canvas, image]);
  return (
    <Canvas ref={canvas} style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      {image ? (
        <Image
          image={image}
          x={0}
          y={0}
          width={image.width() / ratio}
          height={image.height() / ratio}
          fit="fill"
        />
      ) : (
        <Group transform={[{ scale }, { translateX: -x }, { translateY: -y }]}>
          <Picture picture={streetPicture(scene)} />
        </Group>
      )}
    </Canvas>
  );
});
