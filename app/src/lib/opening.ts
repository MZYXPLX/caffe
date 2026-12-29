// The opening screen (6.17) shows once, from the first frame of a cold start until the app can show
// its first screen. This is where it stands, and where the logo on 6.9 is, so the one can move into
// the other's place.
import { useSyncExternalStore } from 'react';

export type OpeningPhase =
  /** Over the app, which has nothing to show yet. */
  | 'up'
  /** The first screen is there: fading away. */
  | 'leaving'
  /** The app opened on 6.9: the logo is on its way to its place there. */
  | 'landing'
  | 'gone';

/** The middle of the picture on the screen, and its side. */
export type LogoPlace = { x: number; y: number; size: number };

let phase: OpeningPhase = 'up';
let place: LogoPlace | null = null;
const listeners = new Set<() => void>();
const watch = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const tell = () => listeners.forEach((listener) => listener());

/** Once gone it stays gone until the next cold start. */
export function setOpening(next: OpeningPhase) {
  if (phase === next || phase === 'gone') return;
  phase = next;
  tell();
}

/** 6.9 says where its logo stands. */
export function setLogoPlace(next: LogoPlace) {
  if (phase === 'gone') return;
  if (place && place.x === next.x && place.y === next.y && place.size === next.size) return;
  place = next;
  tell();
}

const phaseNow = () => phase;
const placeNow = () => place;
export const useOpening = (): OpeningPhase => useSyncExternalStore(watch, phaseNow, phaseNow);
export const useLogoPlace = (): LogoPlace | null => useSyncExternalStore(watch, placeNow, placeNow);

/** A cold start again, for the tests. */
export function forgetOpeningForTests() {
  phase = 'up';
  place = null;
}
