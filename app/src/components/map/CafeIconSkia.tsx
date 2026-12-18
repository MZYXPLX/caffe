// The café icon drawn with React Native Skia, for the map. Each look (building, paint, tone, open
// or closed) is recorded once into an SkPicture and reused, so forty cafés cost forty picture
// draws, not thousands of paths. The shapes are the same as the SVG icon's (lib/cafeIcon).
//
// Only import this where Skia is loaded: on native at once, on the web after CanvasKit (see
// CafeIconCanvasLoader.web.tsx).
import {
  createPicture,
  Group,
  PaintStyle,
  Picture,
  Skia,
  StrokeCap,
  StrokeJoin,
  type SkCanvas,
  type SkPicture,
} from '@shopify/react-native-skia';
import { memo } from 'react';

import {
  buildingShapes,
  cafeSilhouette,
  focusRingShape,
  ICON_VIEW,
  additionShapes,
  rewardSparkleShape,
  toneColor,
  type CafeIconStatus,
  type CafeLook,
  type IconShape,
} from '../../lib/cafeIcon';

function drawShapes(canvas: SkCanvas, shapes: readonly IconShape[]) {
  for (const shape of shapes) {
    const path = Skia.Path.MakeFromSVGString(shape.d);
    if (!path) continue;
    const alpha = shape.opacity ?? 1;
    if (shape.fill) {
      const paint = Skia.Paint();
      paint.setAntiAlias(true);
      paint.setColor(Skia.Color(shape.fill));
      paint.setAlphaf(alpha);
      canvas.drawPath(path, paint);
    }
    if (shape.stroke) {
      const paint = Skia.Paint();
      paint.setAntiAlias(true);
      paint.setStyle(PaintStyle.Stroke);
      paint.setColor(Skia.Color(shape.stroke));
      paint.setAlphaf(alpha * (shape.strokeOpacity ?? 1));
      paint.setStrokeWidth(shape.strokeWidth ?? 1);
      if (shape.round) {
        paint.setStrokeCap(StrokeCap.Round);
        paint.setStrokeJoin(StrokeJoin.Round);
      }
      if (shape.dash) paint.setPathEffect(Skia.PathEffect.MakeDash([...shape.dash], 0));
      canvas.drawPath(path, paint);
    }
  }
}

const pictures = new Map<string, SkPicture>();

function picture(key: string, shapes: () => readonly IconShape[]): SkPicture {
  let pic = pictures.get(key);
  if (!pic) {
    pic = createPicture(
      (canvas) => drawShapes(canvas, shapes()),
      Skia.XYWHRect(ICON_VIEW.x, ICON_VIEW.y, ICON_VIEW.width, ICON_VIEW.height),
    );
    pictures.set(key, pic);
  }
  return pic;
}

/** The recorded drawing of a café's building with its cup sign. */
export function buildingPicture(look: CafeLook, status: CafeIconStatus): SkPicture {
  const closed = status.closed ?? false;
  return picture(`${look.building}.${look.paint}.${status.tone}.${closed ? 1 : 0}`, () =>
    buildingShapes(look, status.tone, closed),
  );
}

/** A café's drawing: its building, then what is going on over it (ring, additions, spark). */
export function cafePictures(
  look: CafeLook,
  status: CafeIconStatus,
): [SkPicture, SkPicture | null] {
  const closed = status.closed ?? false;
  const extras: IconShape[] = [];
  if (status.focused) extras.push(focusRingShape(toneColor(status.tone), closed));
  // What is going on, drawn into the scene (4.3 to 4.5); else the reward's spark alone.
  const additions = status.additions;
  if (additions) extras.push(...additionShapes(look.building, additions, closed));
  else if (status.rewardReady) extras.push(rewardSparkleShape);
  const said = additions ? `${look.building}.${additions.join('+')}` : status.rewardReady ? 1 : 0;
  const extra = extras.length
    ? picture(
        `extra.${status.tone}.${closed ? 1 : 0}.${status.focused ? 1 : 0}.${said}`,
        () => extras,
      )
    : null;
  return [buildingPicture(look, status), extra];
}

export type CafeIconDrawingProps = CafeIconStatus & {
  look: CafeLook;
  /** Where the café stands, in the canvas. */
  x: number;
  y: number;
  /** Width in px. Default 96. */
  width?: number;
  /**
   * The whole café's strength, 0 to 1. Below 1 a flat dark copy goes underneath so streets do
   * not show through the faded café (cafés out of focus are drawn at 50%).
   */
  opacity?: number;
};

/**
 * A café standing at (x, y) inside a Skia canvas. Status changes only the cup sign, ring and
 * sparkle (board 4.2).
 */
export const CafeIconDrawing = memo(function CafeIconDrawing({
  look,
  x,
  y,
  width = 96,
  opacity = 1,
  ...status
}: CafeIconDrawingProps) {
  const scale = width / ICON_VIEW.width;
  const transform = [
    { translateX: x - ICON_VIEW.ground.x * scale },
    { translateY: y - ICON_VIEW.ground.y * scale },
    { scale },
  ];
  const under =
    opacity < 1
      ? picture(`under.${look.building}.${look.paint}`, () => cafeSilhouette(look))
      : null;
  const [building, extra] = cafePictures(look, status);
  return (
    <Group transform={transform}>
      {under ? <Picture picture={under} /> : null}
      <Group opacity={opacity}>
        <Picture picture={building} />
        {extra ? <Picture picture={extra} /> : null}
      </Group>
    </Group>
  );
});
