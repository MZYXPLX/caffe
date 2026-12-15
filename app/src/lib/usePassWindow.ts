import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { codeExpired, msLeftInWindow, secondsLeftInWindow, windowAt } from './checkIn';

export type PassWindow = {
  /** The code window whose code is on screen. */
  window: number;
  /** Whole seconds until the next code, 30 to 1; 0 once expired. */
  secondsLeft: number;
  /** The code on screen went stale while the app was away (canvas 7c). */
  expired: boolean;
  /** Goes up each time the countdown starts again, so the bar can start from where it is. */
  run: number;
  /** Shows a fresh code again: 7c's "Show a new code". */
  renew: () => void;
};

/**
 * The pass's code window. While the pass is showing, the countdown ticks on each second and a new
 * window brings a new code, every 30 seconds. When the app comes back from the background, or the
 * phone is unlocked, after the code's window has passed, the pass is expired instead of showing a
 * new code by itself (a working default for the PM to confirm). `showing` false stops it all,
 * once a barista has scanned the pass.
 */
export function usePassWindow({
  startExpired = false,
  showing = true,
}: { startExpired?: boolean; showing?: boolean } = {}): PassWindow {
  const [state, setState] = useState(() => {
    const now = Date.now();
    return {
      window: windowAt(now),
      secondsLeft: startExpired ? 0 : secondsLeftInWindow(now),
      expired: startExpired,
      run: 0,
    };
  });
  // What the effects need without starting over: the window on screen, and whether the app is away.
  const shown = useRef(state.window);
  // The pass opens from a tap, so the app is in front; only a change of state says otherwise.
  const away = useRef(false);

  useEffect(() => {
    if (state.expired || !showing) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      // Away, the countdown waits; coming back decides between expired and going on.
      if (away.current) return;
      const now = Date.now();
      const window = windowAt(now);
      const secondsLeft = secondsLeftInWindow(now);
      shown.current = window;
      setState((s) =>
        s.window === window && s.secondsLeft === secondsLeft ? s : { ...s, window, secondsLeft },
      );
      // Next on the second, so the countdown and the code change on time.
      timer = setTimeout(tick, msLeftInWindow(now) % 1000 || 1000);
    };
    tick();
    return () => clearTimeout(timer);
  }, [state.expired, state.run, showing]);

  useEffect(() => {
    if (!showing) return;
    const changes = AppState.addEventListener('change', (next) => {
      if (next !== 'active') {
        away.current = true;
        return;
      }
      if (!away.current) return;
      away.current = false;
      setState((s) => {
        if (s.expired) return s;
        if (codeExpired(shown.current, Date.now())) return { ...s, expired: true, secondsLeft: 0 };
        return { ...s, run: s.run + 1 };
      });
    });
    return () => changes.remove();
  }, [showing]);

  const renew = useCallback(() => {
    const now = Date.now();
    shown.current = windowAt(now);
    setState((s) => ({
      window: windowAt(now),
      secondsLeft: secondsLeftInWindow(now),
      expired: false,
      run: s.run + 1,
    }));
  }, []);

  return { ...state, renew };
}
