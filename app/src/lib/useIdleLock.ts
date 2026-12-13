import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/** The counter phone locks back to the name list after this long without a touch (D44). */
export const COUNTER_IDLE_MS = 10 * 60 * 1000;

export type IdleLockOptions = {
  /** Count idle time only while true, for example while a shift is open. */
  active: boolean;
  onIdle: () => void;
  timeoutMs?: number;
};

/**
 * Calls `onIdle` once `timeoutMs` has passed with no activity while `active`. Call the returned
 * function on every touch. JavaScript timers stop while the app is in the background, so coming
 * back to the front checks the time that passed in the meantime.
 */
export function useIdleLock({
  active,
  onIdle,
  timeoutMs = COUNTER_IDLE_MS,
}: IdleLockOptions): () => void {
  const lastActivity = useRef(0);
  const onIdleRef = useRef(onIdle);

  useEffect(() => {
    onIdleRef.current = onIdle;
  }, [onIdle]);

  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout> | null = null;

    // Wakes when the time could be up; if there was a touch since, sleeps for the rest.
    const check = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      const left = timeoutMs - (Date.now() - lastActivity.current);
      if (left <= 0) {
        onIdleRef.current();
        return;
      }
      timer = setTimeout(check, left);
    };

    lastActivity.current = Date.now();
    check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      if (timer) clearTimeout(timer);
      subscription.remove();
    };
  }, [active, timeoutMs]);

  return useCallback(() => {
    lastActivity.current = Date.now();
  }, []);
}
