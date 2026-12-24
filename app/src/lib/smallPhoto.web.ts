// Web previews: the same with the browser's own canvas, which needs no Skia download.
import { sizeToSend } from './photoSize';
import type { SmallPhoto } from './smallPhoto';

export async function smallPhoto(uri: string): Promise<SmallPhoto> {
  const photo = await createImageBitmap(await (await fetch(uri)).blob());
  const { width, height } = sizeToSend(photo.width, photo.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(photo, 0, 0, width, height);
  const made = await (await fetch(canvas.toDataURL('image/jpeg', 0.8))).arrayBuffer();
  return { bytes: new Uint8Array(made), width, height };
}
