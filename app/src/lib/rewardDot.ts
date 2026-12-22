// Whether a reward is ready, as Home or the wallet last read it, for the dot on the ticket in the
// other tabs' top bars (3.13).
import { useSyncExternalStore } from 'react';

let ready = false;
const listeners = new Set<() => void>();

export function setRewardReady(next: boolean): void {
  if (next === ready) return;
  ready = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const read = () => ready;
export const useRewardReady = (): boolean => useSyncExternalStore(subscribe, read, read);
