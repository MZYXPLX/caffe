// A piece of night street in its own Skia canvas, recorded once into an SkPicture. On the web
// this module loads only after CanvasKit (see StreetCanvasLoader.web.tsx).
import {
  Canvas,
  createPicture,
  Group,
  PaintStyle,
  Picture,
  Skia,
  StrokeCap,
  StrokeJoin,
  type SkPicture,
} from '@shopify/react-native-skia';
import { memo } from 'react';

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
  return (
    <Canvas style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      <Group transform={[{ scale }, { translateX: -x }, { translateY: -y }]}>
        <Picture picture={streetPicture(scene)} />
      </Group>
    </Canvas>
  );
});
