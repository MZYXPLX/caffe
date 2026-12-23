// Whether this version can no longer talk to the server (18.10). The server is to send the oldest
// version it accepts; until it does nobody calls `setOldestVersion` but the preview page's switch, so
// the screen never shows on real data.
import Constants from 'expo-constants';
import { useSyncExternalStore } from 'react';

let oldest: string | null = null;
const listeners = new Set<() => void>();

const parts = (version: string) => version.split('.').map((part) => Number.parseInt(part, 10) || 0);

/** Whether `version` came before `than`: "1.9.0" before "1.10.0". */
export function isOlder(version: string, than: string): boolean {
  const [a, b] = [parts(version), parts(than)];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const by = (a[i] ?? 0) - (b[i] ?? 0);
    if (by !== 0) return by < 0;
  }
  return false;
}

export function setOldestVersion(version: string | null): void {
  if (oldest === version) return;
  oldest = version;
  [...listeners].forEach((call) => call());
}

function subscribe(call: () => void) {
  listeners.add(call);
  return () => {
    listeners.delete(call);
  };
}

const needed = () => {
  const version = Constants.expoConfig?.version;
  return Boolean(oldest && version && isOlder(version, oldest));
};

export const useUpdateNeeded = (): boolean => useSyncExternalStore(subscribe, needed, needed);
