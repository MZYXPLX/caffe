// A café's drawing as a plain image, made once for every café that looks the same. A drawing is
// some forty shapes: as an image it is one view on the phone, and as an SVG it was forty.
import { Skia } from '@shopify/react-native-skia';
import { PixelRatio } from 'react-native';

import { ICON_VIEW, type CafeIconStatus, type CafeLook } from '../../lib/cafeIcon';
import { cafePictures } from './CafeIconSkia';

/** Each look's image, by look, status, width and density; null where Skia cannot make one. */
const images = new Map<string, string | null>();

export function cafeImage(width: number, look: CafeLook, status: CafeIconStatus): string | null {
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
      // The same place and scale as the live canvas draws the café at.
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
