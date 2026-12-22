// Where the phone is, for "nearest first" on Explore. Location is asked for only while the app is
// in use, never in the background. Refused, switched off or failing: null, and screens fall back
// to the ranked order (D58). Nothing here is invented: it is the phone's own position.
import * as Location from 'expo-location';
import { Linking } from 'react-native';

import type { Place } from './types';

/** A fix this recent is good enough to order cafés by: no need to wait for a new one. */
export const RECENT_FIX_MS = 5 * 60 * 1000;

/**
 * Where the phone is, once location is allowed. With `mayAsk` off, Android does not offer to turn
 * its better accuracy on either: that is a prompt too.
 */
async function readPosition(mayAsk: boolean): Promise<Place | null> {
  if (!(await Location.hasServicesEnabledAsync())) return null;
  const fix =
    (await Location.getLastKnownPositionAsync({ maxAge: RECENT_FIX_MS })) ??
    (await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
      mayShowUserSettingsDialog: mayAsk,
    }));
  return { lat: fix.coords.latitude, lon: fix.coords.longitude };
}

/**
 * Asks for location "while in use" if it is not allowed yet and the phone may still ask (it shows
 * its own prompt), and returns where the phone is, or null when location is refused, off or cannot
 * be read. Requesting what is already allowed is not free: Android opens and closes a prompt
 * nobody sees, and the app goes away and comes back with it.
 */
export async function phonePosition(): Promise<Place | null> {
  try {
    let permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted) {
      if (permission.canAskAgain === false) return null;
      permission = await Location.requestForegroundPermissionsAsync();
    }
    return permission.granted ? await readPosition(true) : null;
  } catch {
    return null;
  }
}

/**
 * After the customer taps "Turn on": the phone's prompt again, or, once the phone will not ask
 * any more, the app's settings, where location can be allowed.
 */
export async function turnOnLocation(): Promise<Place | null> {
  try {
    const allowed = await Location.getForegroundPermissionsAsync();
    const permission = allowed.granted
      ? allowed
      : await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      if (!permission.canAskAgain) await Linking.openSettings();
      return null;
    }
  } catch {
    return null;
  }
  return phonePosition();
}

/** Where the phone is if location is already allowed; never shows a prompt. */
export async function positionIfAllowed(): Promise<Place | null> {
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    return permission.granted ? await readPosition(false) : null;
  } catch {
    return null;
  }
}
