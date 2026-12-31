// The one place that opens the phone's own photo picker for the person page (7.26). The picker
// hands over the photo that was tapped and nothing else, so the app asks for no permission.
import * as ImagePicker from 'expo-image-picker';

import { openedOnce } from './overTheApp';

export type PickedPhoto = { uri: string; width: number; height: number };

/** Null when the person closed the picker. */
export const pickPhoto = openedOnce(async (): Promise<PickedPhoto | null> => {
  const found = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
    // iPhone: a photo kept as HEIC comes as a jpeg.
    preferredAssetRepresentationMode:
      'compatible' as ImagePicker.UIImagePickerPreferredAssetRepresentationMode,
  });
  const photo = found.canceled ? undefined : found.assets[0];
  return photo ? { uri: photo.uri, width: photo.width, height: photo.height } : null;
}, null);

/**
 * A picture taken now with the phone's own camera, the front one first. `refused` when the camera is
 * not allowed; null when the person closed the camera.
 */
export const takePhoto = openedOnce(async (): Promise<PickedPhoto | 'refused' | null> => {
  const { granted } = await ImagePicker.requestCameraPermissionsAsync();
  if (!granted) return 'refused';
  const taken = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    cameraType: ImagePicker.CameraType.front,
    quality: 1,
  });
  const photo = taken.canceled ? undefined : taken.assets[0];
  return photo ? { uri: photo.uri, width: photo.width, height: photo.height } : null;
}, null);

/** The photo between the picker and Add a photo. */
let waiting: PickedPhoto | null = null;
export const keepPicked = (photo: PickedPhoto | null): void => {
  waiting = photo;
};
export const pickedPhoto = (): PickedPhoto | null => waiting;
