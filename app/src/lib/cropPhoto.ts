// Cuts a photo to its frame and makes it 1080 wide before it is sent (7.26), with Skia, which
// the app has already. The file that comes out holds the picture only: where and when it was taken
// stays on the phone.
import {
  FilterMode,
  ImageFormat,
  MipmapMode,
  Skia,
  type SkImage,
} from '@shopify/react-native-skia';

import type { ReadyPhoto } from '../data/types/people';
import { PHOTO_SHAPE, PHOTO_WIDTH, type Crop } from './photoCrop';

const JPEG_QUALITY = 82;

const WHOLE: Crop = { left: 0, top: 0, width: 1, height: 1 };

function cut(photo: SkImage, crop: Crop, wide: number, high: number): SkImage | null {
  const surface = Skia.Surface.Make(wide, high);
  const [width, height] = [photo.width(), photo.height()];
  surface
    ?.getCanvas()
    .drawImageRectOptions(
      photo,
      Skia.XYWHRect(crop.left * width, crop.top * height, crop.width * width, crop.height * height),
      Skia.XYWHRect(0, 0, wide, high),
      FilterMode.Linear,
      MipmapMode.Linear,
    );
  return surface?.makeImageSnapshot() ?? null;
}

/** With `smallWidth` a small copy of what comes out is made as well. */
export async function cropPhoto(
  uri: string,
  crop: Crop,
  shape = PHOTO_SHAPE,
  photoWidth = PHOTO_WIDTH,
  smallWidth = 0,
): Promise<ReadyPhoto> {
  const photo = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri));
  const made = photo && cut(photo, crop, photoWidth, Math.round(photoWidth / shape));
  if (!made) throw new Error('The photo could not be read');
  const small = smallWidth > 0 && cut(made, WHOLE, smallWidth, Math.round(smallWidth / shape));
  return {
    uri: `data:image/jpeg;base64,${made.encodeToBase64(ImageFormat.JPEG, JPEG_QUALITY)}`,
    bytes: made.encodeToBytes(ImageFormat.JPEG, JPEG_QUALITY),
    ...(small ? { small: small.encodeToBytes(ImageFormat.JPEG, JPEG_QUALITY) } : {}),
  };
}
