// Until expo-image came, every picture from a link was also written to the phone, people's faces among
// them, and stayed there after signing out. Nothing writes there any more. This empties what is left,
// once, a little after the first start of this version.
//
// Android: `image_cache` in the app's cache folder, the one place where React Native's own pictures go
// (Fresco's DiskCacheConfig).
// iPhone: `fsCachedData` in the system's cache of web answers, which holds the larger answers as files.
// The list beside it (Cache.db) stays: the system has it open. Both folders stay too, empty.
import Constants from 'expo-constants';
import { Directory, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { getSecureItem, setSecureItem } from './secureStorage';

const DONE = 'caffe.oldPicturesGone';
/** After the first screen, so that it is not slower for it. */
const LATER_MS = 5000;

/** The exact folder, or null where there is none to empty. */
export function oldPictureFolder(): Directory | null {
  if (Platform.OS === 'android') return new Directory(Paths.cache, 'image_cache');
  const appId = Constants.expoConfig?.ios?.bundleIdentifier;
  if (Platform.OS === 'ios' && appId) return new Directory(Paths.cache, appId, 'fsCachedData');
  return null;
}

export async function emptyOldPictures(): Promise<void> {
  try {
    if (await getSecureItem(DONE)) return;
    const folder = oldPictureFolder();
    if (!folder) return;
    if (folder.exists) for (const old of folder.list()) old.delete();
    await setSecureItem(DONE, 'yes');
  } catch {
    // Some of it may still be there: the next start goes on.
  }
}

export function clearOldPictures(): void {
  if (Platform.OS !== 'web') setTimeout(() => void emptyOldPictures(), LATER_MS);
}
