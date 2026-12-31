// The verification video on this phone: one file in the app's own cache, which neither the gallery nor
// a backup sees. It is deleted once it is sent, taken again or left, and whatever a closed app left
// behind goes at the next start.
import { Directory, File, Paths, UploadType } from 'expo-file-system';

import type { Recording } from '../../data/types/verification';

const folder = () => new Directory(Paths.cache, 'verification');

/** Where the next video goes, as a plain path: the camera takes no file:// address. */
export function newRecordingPath(ending: 'mp4' | 'mov'): string {
  const dir = folder();
  if (!dir.exists) dir.create({ intermediates: true });
  const { uri } = new File(dir, `${Date.now()}.${ending}`);
  return decodeURI(uri.replace(/^file:\/\//, ''));
}

export const recordingUri = (path: string): string =>
  path.startsWith('file://') ? path : `file://${encodeURI(path)}`;

/** For the test builds' report (trace.ts), in words. */
export function recordingSize(uri: string): string {
  try {
    return `${Math.round(new File(uri).size / 1024)} KB`;
  } catch {
    return 'size not said';
  }
}

export function deleteRecording(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // The next start clears the whole folder.
  }
}

/** Every video still here. Nothing is ever kept for later. */
export function clearRecordings(): void {
  try {
    const dir = folder();
    if (dir.exists) dir.delete();
  } catch {
    // Tried again at the next start.
  }
}

/** Sends the file as it is, and tells how much of it has gone. */
export async function uploadRecording(
  { uri, type }: Recording,
  url: string,
  headers: Record<string, string>,
  onProgress: (share: number) => void,
): Promise<{ status: number; body: string }> {
  return new File(uri).upload(url, {
    httpMethod: 'POST',
    uploadType: UploadType.BINARY_CONTENT,
    mimeType: type,
    headers: { ...headers, 'content-type': type },
    onProgress: ({ bytesSent, totalBytes }) => {
      if (totalBytes > 0) onProgress(Math.min(1, bytesSent / totalBytes));
    },
  });
}
