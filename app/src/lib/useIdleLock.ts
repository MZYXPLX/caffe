import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import type { CounterSource } from './counterSource';

/** The counter phone locks back to the name list after this long without a touch (D44). */
export const COUNTER_IDLE_MS = 10 * 60 * 1000;

/** The clock idle time is counted on: the phone's, or the counter's own (lib/counterSource). */
export type IdleClock = Pick<CounterSource, 'now' | 'watchClock'>;

const PHONE_CLOCK: IdleClock = { now: () => Date.now(), watchClock: () => () => {} };

export type IdleLockOptions = {
  /** Count idle time only while true, for example while a shift is open. */
  active: boolean;
  onIdle: () => void;
  timeoutMs?: number;
  /** A moment on the clock that ends it however recent the last touch: a shift's 12 hours (D47). */
  endsAt?: number | null;
  onEnd?: () => void;
  clock?: IdleClock;
};

/**
 * Calls `onIdle` once `timeoutMs` has passed with no activity while `active`, or `onEnd` at
 * `endsAt`. Call the returned function on every touch. JavaScript timers stop while the app is in
 * the background, so coming back to the front checks the time that passed in the meantime; so does
 * a clock that jumps, as the preview page's can.
 */
export function useIdleLock({
  active,
  onIdle,
  timeoutMs = COUNTER_IDLE_MS,
  endsAt = null,
  onEnd,
  clock = PHONE_CLOCK,
}: IdleLockOptions): () => void {
  const lastActivity = useRef(0);
  const callbacks = useRef({ onIdle, onEnd });

  useEffect(() => {
    callbacks.current = { onIdle, onEnd };
  }, [onIdle, onEnd]);

  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout> | null = null;

    // Wakes when the time could be up; if there was a touch since, sleeps for the rest.
    const check = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      const now = clock.now();
      if (endsAt !== null && now >= endsAt) {
        callbacks.current.onEnd?.();
        return;
      }
      // A clock that went back must not make the last touch look like it is still to come.
      lastActivity.current = Math.min(lastActivity.current, now);
      const idleLeft = timeoutMs - (now - lastActivity.current);
      if (idleLeft <= 0) {
        callbacks.current.onIdle();
        return;
      }
      timer = setTimeout(check, endsAt === null ? idleLeft : Math.min(idleLeft, endsAt - now));
    };

    lastActivity.current = clock.now();
    check();
    const stopClock = clock.watchClock(check);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      if (timer) clearTimeout(timer);
      stopClock();
      subscription.remove();
    };
  }, [active, timeoutMs, endsAt, clock]);

  return useCallback(() => {
    lastActivity.current = clock.now();
  }, [clock]);
}
