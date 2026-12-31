// Web previews: the same with the browser's own canvas, which needs no Skia download.
import type { ReadyPhoto } from '../data/types/people';
import { proofSize } from './proofSize';

export async function proofPicture(uri: string): Promise<ReadyPhoto> {
  const picture = await createImageBitmap(await (await fetch(uri)).blob());
  const to = proofSize(picture.width, picture.height);
  const canvas = document.createElement('canvas');
  canvas.width = to.width;
  canvas.height = to.height;
  canvas.getContext('2d')!.drawImage(picture, 0, 0, to.width, to.height);
  const made = canvas.toDataURL('image/jpeg', 0.82);
  return { uri: made, bytes: new Uint8Array(await (await fetch(made)).arrayBuffer()) };
}
