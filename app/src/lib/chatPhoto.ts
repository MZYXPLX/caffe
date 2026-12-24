// A photo for a chat: from the camera or the gallery, then made small enough for the server and kept
// in a file until it is sent.
import * as ImagePicker from 'expo-image-picker';

import type { ChatPhotoFile } from '../data/types/chats';
import { keepWaitingPhoto } from './chatFiles';
import { pickPhoto, type PickedPhoto } from './pickPhoto';
import { smallPhoto } from './smallPhoto';

export type PhotoFrom = 'camera' | 'gallery';
/** `refused`: the phone does not let the app use the camera. `closed`: nothing was picked. */
export type Picked = PickedPhoto | 'refused' | 'closed';

export async function chatPhotoFrom(from: PhotoFrom): Promise<Picked> {
  if (from === 'gallery') return (await pickPhoto()) ?? 'closed';
  const { granted } = await ImagePicker.requestCameraPermissionsAsync();
  if (!granted) return 'refused';
  const taken = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  const photo = taken.canceled ? undefined : taken.assets[0];
  return photo ? { uri: photo.uri, width: photo.width, height: photo.height } : 'closed';
}

/** Makes the photo small and keeps it in a file until it is sent. */
export async function readyChatPhoto(uri: string, clientId: string): Promise<ChatPhotoFile> {
  const { bytes, width, height } = await smallPhoto(uri);
  return { uri: await keepWaitingPhoto(clientId, bytes), width, height };
}
