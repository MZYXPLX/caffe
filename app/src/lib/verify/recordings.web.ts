// Web previews have only the simulated camera, which makes no file.
export const newRecordingPath = (): string => '';
export const recordingUri = (path: string): string => path;
export const deleteRecording = (_uri: string): void => {};
export const clearRecordings = (): void => {};
export async function uploadRecording(): Promise<{ status: number; body: string }> {
  throw new Error('No camera on the web');
}
