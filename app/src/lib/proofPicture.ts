// Makes a screenshot ready to send (D127): the whole picture as a JPEG inside the server's limits,
// drawn again with Skia so that nothing but the picture leaves the phone.
import { FilterMode, ImageFormat, MipmapMode, Skia } from '@shopify/react-native-skia';

import type { ReadyPhoto } from '../data/types/people';
import { proofSize } from './proofSize';

const JPEG_QUALITY = 82;

export async function proofPicture(uri: string): Promise<ReadyPhoto> {
  const picture = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri));
  if (!picture) throw new Error('The picture could not be read');
  const [width, height] = [picture.width(), picture.height()];
  const to = proofSize(width, height);
  const surface = Skia.Surface.Make(to.width, to.height);
  if (!surface) throw new Error('The picture could not be read');
  surface
    .getCanvas()
    .drawImageRectOptions(
      picture,
      Skia.XYWHRect(0, 0, width, height),
      Skia.XYWHRect(0, 0, to.width, to.height),
      FilterMode.Linear,
      MipmapMode.Linear,
    );
  const made = surface.makeImageSnapshot();
  return {
    uri: `data:image/jpeg;base64,${made.encodeToBase64(ImageFormat.JPEG, JPEG_QUALITY)}`,
    bytes: made.encodeToBytes(ImageFormat.JPEG, JPEG_QUALITY),
  };
}
