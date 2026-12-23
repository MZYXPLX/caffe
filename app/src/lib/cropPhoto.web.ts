// Web previews: the same cut with the browser's own canvas, which needs no Skia download.
import type { ReadyPhoto } from '../data/types/people';
import { PHOTO_SHAPE, PHOTO_WIDTH, type Crop } from './photoCrop';

export async function cropPhoto(
  uri: string,
  crop: Crop,
  shape = PHOTO_SHAPE,
): Promise<ReadyPhoto> {
  const photoHeight = Math.round(PHOTO_WIDTH / shape);
  const photo = await createImageBitmap(await (await fetch(uri)).blob());
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_WIDTH;
  canvas.height = photoHeight;
  const { width, height } = photo;
  canvas
    .getContext('2d')!
    .drawImage(
      photo,
      crop.left * width,
      crop.top * height,
      crop.width * width,
      crop.height * height,
      0,
      0,
      PHOTO_WIDTH,
      photoHeight,
    );
  const made = canvas.toDataURL('image/jpeg', 0.82);
  return { uri: made, bytes: new Uint8Array(await (await fetch(made)).arrayBuffer()) };
}
