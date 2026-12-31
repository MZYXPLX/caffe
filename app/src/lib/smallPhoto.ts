// A photo as the chat's server takes it (docs/contracts/chat.md): a JPEG of at most 2,048 pixels on
// the long side, made with Skia, which the app has already. What comes out holds the picture only.
import { FilterMode, ImageFormat, MipmapMode, Skia } from '@shopify/react-native-skia';

import { sizeToSend } from './photoSize';

export type SmallPhoto = { bytes: Uint8Array; width: number; height: number };

const JPEG_QUALITY = 80;

export async function smallPhoto(uri: string): Promise<SmallPhoto> {
  const photo = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri));
  if (!photo) throw new Error('The photo could not be read');
  const from = { width: photo.width(), height: photo.height() };
  const { width, height } = sizeToSend(from.width, from.height);
  const surface = Skia.Surface.Make(width, height);
  if (!surface) throw new Error('The photo could not be read');
  surface
    .getCanvas()
    .drawImageRectOptions(
      photo,
      Skia.XYWHRect(0, 0, from.width, from.height),
      Skia.XYWHRect(0, 0, width, height),
      FilterMode.Linear,
      MipmapMode.Linear,
    );
  const bytes = surface.makeImageSnapshot().encodeToBytes(ImageFormat.JPEG, JPEG_QUALITY);
  return { bytes, width, height };
}
