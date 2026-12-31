// How many people have left this phone since the app started: signed out, deleted their account, or gave way to
// somebody else. A screen of the tabs starts afresh with each (Afresh), so that nothing of theirs is left open.
import { useSyncExternalStore } from 'react';

let count = 0;
const listeners = new Set<() => void>();

export function somebodyLeft(): void {
  count += 1;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const read = () => count;
export const useDepartures = (): number => useSyncExternalStore(subscribe, read, read);
