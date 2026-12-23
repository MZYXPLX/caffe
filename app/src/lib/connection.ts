// The one place the app asks whether it has internet (page 18). The phone says through
// expo-network; in the simulated world the preview page's Connection switch says instead. Three
// kinds of phone connection matter: none at all; "weak", joined to a network the phone has not seen
// the internet through; and online. Only none at all stops the app from trying: some networks look
// weak for good and still work.
import * as Network from 'expo-network';
import { useSyncExternalStore } from 'react';

type Phone = 'online' | 'weak' | 'offline';

/** A connection must hold this long before the screens read again: signal at the edge comes and goes. */
export const SETTLE_MS = 600;
/** The same while the phone has not seen the internet through its network yet. */
export const WEAK_SETTLE_MS = 4000;

/** Thrown in place of a request the phone cannot send. */
export class NoInternet extends Error {
  constructor() {
    super('No internet');
  }
}

let phone: Phone = 'online';
/** The simulated world's switch; null while the phone's own connection counts. */
let world: boolean | null = null;
/** What the screens show: off at once, on again once it holds. */
let online = true;
let backAt = 0;
let settling: ReturnType<typeof setTimeout> | null = null;

const listeners = new Set<() => void>();
const backListeners = new Set<(all: boolean) => void>();
const tell = () => [...listeners].forEach((call) => call());

const joined = () => world ?? phone !== 'offline';

/** `all`: the connection was gone, so everything on screen may be old. Else only what failed is. */
function cameBack(all: boolean) {
  backAt = Date.now();
  [...backListeners].forEach((call) => call(all));
}

function settle() {
  if (settling) clearTimeout(settling);
  settling = null;
  if (!joined()) {
    online = false;
    tell();
    return;
  }
  if (online) return;
  const land = () => {
    settling = null;
    online = true;
    tell();
    cameBack(true);
  };
  if (world !== null) land();
  else settling = setTimeout(land, phone === 'weak' ? WEAK_SETTLE_MS : SETTLE_MS);
}

function hear({ isConnected, isInternetReachable }: Network.NetworkState) {
  const before = phone;
  phone = isConnected === false ? 'offline' : isInternetReachable === false ? 'weak' : 'online';
  if (phone === before) return;
  if (world !== null) return;
  settle();
  if (online) tell();
  if (online && before === 'weak' && phone === 'online') cameBack(false);
}

async function start() {
  try {
    Network.addNetworkStateListener(hear);
    hear((await Network.getNetworkStateAsync()) ?? {});
  } catch {
    // Unknown: go on as if online, and let each request say.
  }
}
// As the app loads, so the first screen already knows.
void start();

/** The simulated world's connection, or null to go by the phone's own. */
export function setWorldConnection(on: boolean | null): void {
  if (world === on) return;
  world = on;
  settle();
}

/** Whether the app has a connection to try, as the screens show it. */
export const isOnline = (): boolean => online && joined();
/** Whether the phone itself can send a request at all. */
export const phoneConnected = (): boolean => phone !== 'offline';
/** Whether a failure is the connection's: none, or a network with no internet behind it. */
export const noInternet = (): boolean => !isOnline() || (world === null && phone === 'weak');
/** Back online a moment ago: the screens have just read, and need not for another reason. */
export const backJustNow = (ms: number): boolean => Date.now() - backAt < ms;

export function watchConnection(call: () => void): () => void {
  listeners.add(call);
  return () => {
    listeners.delete(call);
  };
}

/** Calls once each time the connection is back and holds. */
export function onBackOnline(call: (all: boolean) => void): () => void {
  backListeners.add(call);
  return () => {
    backListeners.delete(call);
  };
}

export const useOnline = (): boolean => useSyncExternalStore(watchConnection, isOnline, isOnline);
export const useNoInternet = (): boolean =>
  useSyncExternalStore(watchConnection, noInternet, noInternet);

/** What a change that could not be sent says without internet. */
export const NOT_SENT = 'No internet. Nothing was sent. Try again when you are back online.';
/** Why something did not save: the internet, or the screen's own words. */
export const failedText = (otherwise: string): string => (noInternet() ? NOT_SENT : otherwise);

/** Tests only. */
export function forgetConnectionForTests(): void {
  if (settling) clearTimeout(settling);
  settling = null;
  phone = 'online';
  world = null;
  online = true;
  backAt = 0;
  listeners.clear();
  backListeners.clear();
}
