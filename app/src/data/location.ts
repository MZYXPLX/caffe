// Where the phone is, for "nearest first" on Explore. Location is asked for only while the app is
// in use, never in the background. Refused, switched off or failing: null, and screens fall back
// to the ranked order (D58). Nothing here is invented: it is the phone's own position.
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

import type { Place } from './types';

/** A fix this recent is good enough to order cafés by: no need to wait for a new one. */
export const RECENT_FIX_MS = 5 * 60 * 1000;

/**
 * Asks for location "while in use" (the phone shows its own prompt the first time) and returns
 * where the phone is, or null when location is refused, off or cannot be read.
 */
export async function phonePosition(): Promise<Place | null> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return null;
    if (!(await Location.hasServicesEnabledAsync())) return null;
    const fix =
      (await Location.getLastKnownPositionAsync({ maxAge: RECENT_FIX_MS })) ??
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return { lat: fix.coords.latitude, lon: fix.coords.longitude };
  } catch {
    return null;
  }
}

/** The phone's position: undefined while asking, then a place or null. */
export function usePhonePosition(asking = true): Place | null | undefined {
  const [position, setPosition] = useState<Place | null | undefined>(undefined);
  useEffect(() => {
    if (!asking) return;
    let alive = true;
    phonePosition().then((place) => {
      if (alive) setPosition(place);
    });
    return () => {
      alive = false;
    };
  }, [asking]);
  return asking ? position : null;
}
