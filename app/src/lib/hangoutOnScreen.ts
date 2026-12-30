// Whose hangout's own screen shows (21.28 to 21.31). Whoever asks to join it comes up there by themselves,
// so no banner says it a second time, over the way back to the map.
import { useFocusEffect } from 'expo-router';
import { useCallback, useSyncExternalStore } from 'react';

import type { NoticeTarget } from '../data/types/notifications';

let shown: string | null = null;
const listeners = new Set<() => void>();
export function showsHangout(id: string | null): void {
  shown = id;
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** For that screen, while it is the one in front. */
export function useShowsHangout(id: string | null): void {
  useFocusEffect(
    useCallback(() => {
      showsHangout(id);
      return () => showsHangout(null);
    }, [id]),
  );
}

/** Whether this is somebody asking to join the hangout in front. */
export const isAskedThere = (target: NoticeTarget | null | undefined): boolean =>
  target?.screen === 'hangoutRequests' && target.hangoutId === shown;

export function useIsAskedThere(target: NoticeTarget | null | undefined): boolean {
  const is = () => isAskedThere(target);
  return useSyncExternalStore(subscribe, is, is);
}
