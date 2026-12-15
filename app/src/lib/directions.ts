// "Route" opens Google Maps with walking directions to the café (CLAUDE.md, Check-in, D57). The
// app's own map never draws a route. The link carries only the café's coordinates: no name, no
// customer and no phone data. Opening a web link needs no native package.
import { useCallback, useState } from 'react';
import { AccessibilityInfo, Linking } from 'react-native';

/** Where a café is, as the map has it. */
export type CafePlace = { lat: number; lon: number };

/** What Route says when Google Maps does not open. */
export const DIRECTIONS_ERROR = 'Google Maps did not open. Try again.';

/** The Google Maps link for walking directions to a place, from wherever the phone is. */
export function walkingDirectionsUrl({ lat, lon }: CafePlace): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error('A route needs the café’s coordinates');
  }
  // Six decimal places is about 10 cm: as near as a door needs.
  const at = `${lat.toFixed(6)},${lon.toFixed(6)}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${at}&travelmode=walking`;
}

/** Opens Google Maps (or the browser) with the walk; false if the phone could not open it. */
export async function openWalkingDirections(place: CafePlace): Promise<boolean> {
  try {
    await Linking.openURL(walkingDirectionsUrl(place));
    return true;
  } catch {
    return false;
  }
}

/** The card's Route button (canvas 8b): "Route to Grove in Google Maps". */
export const cardRouteLabel = (shortName: string) => `Route to ${shortName} in Google Maps`;

/**
 * The café sheet's and page's Route button (canvas 4a to 4f): "Route in Google Maps · 4 min".
 * A no-break space keeps "4 min" together when the button wraps on a narrow phone.
 */
export const routeLabel = (walkMinutes: number | null) =>
  walkMinutes === null ? 'Route in Google Maps' : `Route in Google Maps · ${walkMinutes}\u00A0min`;

/** What a screen reader says for Route: "Route to Grove Coffee, 4 min walk. Opens Google Maps". */
export function routeSpokenLabel(name: string, walkMinutes: number | null): string {
  const walk = walkMinutes === null ? '' : `, ${walkMinutes} min walk`;
  return `Route to ${name}${walk}. Opens Google Maps`;
}

/**
 * Route for a screen: `open` sends the phone to Google Maps, and `failed` is true after it could
 * not, until the next try, so the screen can say so in the danger colour.
 */
export function useWalkingDirections() {
  const [failed, setFailed] = useState(false);
  const open = useCallback(async (place: CafePlace) => {
    setFailed(false);
    const opened = await openWalkingDirections(place);
    if (!opened) {
      setFailed(true);
      AccessibilityInfo.announceForAccessibility(DIRECTIONS_ERROR);
    }
  }, []);
  return { open, failed };
}
