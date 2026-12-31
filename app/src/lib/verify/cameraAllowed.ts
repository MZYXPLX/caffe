// Whether the app may use the camera, asking when it can still be asked. The same permission as for a
// picture taken with the camera; no microphone is ever asked for.
import * as ImagePicker from 'expo-image-picker';

import type { CameraScene } from '../../data/types/verification';

export async function cameraAllowed(scene: CameraScene, ask: boolean): Promise<boolean> {
  if (scene !== 'phone') return scene !== 'refused';
  try {
    const now = await ImagePicker.getCameraPermissionsAsync();
    if (now.granted || !ask || !now.canAskAgain) return now.granted;
    return (await ImagePicker.requestCameraPermissionsAsync()).granted;
  } catch {
    return false;
  }
}
