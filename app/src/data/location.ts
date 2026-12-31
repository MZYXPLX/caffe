// Where the phone is, for "nearest first" on Explore. Location is asked for only while the app is
// in use, never in the background. Refused, switched off or failing: null, and screens fall back
// to the ranked order (D58). It is the phone's own position, but for the one login of REVIEW_PLACE.
import * as Location from 'expo-location';

import { onReviewServer } from '../lib/reviewServer';
import type { Place } from './types';

/** allowed: nothing to ask. ask: never asked. refused: may be asked again. blocked: the phone no longer asks. */
export type LocationState = 'allowed' | 'ask' | 'refused' | 'blocked';

export async function phoneLocationState(): Promise<LocationState> {
  try {
    const { granted, status, canAskAgain } = await Location.getForegroundPermissionsAsync();
    if (granted) return 'allowed';
    if (canAskAgain === false) return 'blocked';
    return status === Location.PermissionStatus.UNDETERMINED ? 'ask' : 'refused';
  } catch {
    return 'refused';
  }
}

/** A fix this recent is good enough to order cafés by: no need to wait for a new one. */
export const RECENT_FIX_MS = 5 * 60 * 1000;

/**
 * Where everybody stands on the review database, beside three of its invented cafés (supabase/review/load.sql). The
 * people who review the app at Apple and Google are in another country, and "Check in" works within 150 m of a
 * café. Only the hidden login of a production build is ever on that database (lib/reviewServer), and nothing on it
 * is real, so no real café can be checked in to from afar. The notes for the reviewers say it.
 */
export const REVIEW_PLACE: Place = { lat: 31.512, lon: 74.344 };

/**
 * Where the phone is, once location is allowed. With `mayAsk` off, Android does not offer to turn
 * its better accuracy on either: that is a prompt too.
 */
async function readPosition(mayAsk: boolean): Promise<Place | null> {
  if (onReviewServer()) return REVIEW_PLACE;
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
 * After the customer taps "Turn on": the phone's prompt again. A phone that no longer asks is told
 * apart before this (18.2, lib/askLocation). Allowed, but with the phone's own location switched off,
 * Android offers to switch it on.
 */
export async function turnOnLocation(): Promise<Place | null> {
  try {
    const allowed = await Location.getForegroundPermissionsAsync();
    const permission = allowed.granted
      ? allowed
      : await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return null;
    if (!(await Location.hasServicesEnabledAsync())) await Location.enableNetworkProviderAsync();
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
