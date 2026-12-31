// Cuts a photo to its frame and makes it 1080 wide before it is sent (7.26), with Skia, which
// the app has already. The file that comes out holds the picture only: where and when it was taken
// stays on the phone.
import { FilterMode, ImageFormat, MipmapMode, Skia } from '@shopify/react-native-skia';

import type { ReadyPhoto } from '../data/types/people';
import { PHOTO_SHAPE, PHOTO_WIDTH, type Crop } from './photoCrop';

const JPEG_QUALITY = 82;

export async function cropPhoto(
  uri: string,
  crop: Crop,
  shape = PHOTO_SHAPE,
  photoWidth = PHOTO_WIDTH,
): Promise<ReadyPhoto> {
  const photoHeight = Math.round(photoWidth / shape);
  const photo = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri));
  const surface = Skia.Surface.Make(photoWidth, photoHeight);
  if (!photo || !surface) throw new Error('The photo could not be read');
  const [width, height] = [photo.width(), photo.height()];
  surface
    .getCanvas()
    .drawImageRectOptions(
      photo,
      Skia.XYWHRect(crop.left * width, crop.top * height, crop.width * width, crop.height * height),
      Skia.XYWHRect(0, 0, photoWidth, photoHeight),
      FilterMode.Linear,
      MipmapMode.Linear,
    );
  const made = surface.makeImageSnapshot();
  return {
    uri: `data:image/jpeg;base64,${made.encodeToBase64(ImageFormat.JPEG, JPEG_QUALITY)}`,
    bytes: made.encodeToBytes(ImageFormat.JPEG, JPEG_QUALITY),
  };
}
