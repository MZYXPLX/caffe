// What ends by itself, for the screens: a check-in, a friend at a café, a hangout that is on now.
import { useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { OnScreen } from '../lib/onScreen';
import { dataSource } from './active';

/** How often what is on at this moment is asked for again while a screen shows it. */
export const NOW_AGAIN_MS = 60_000;
/** An answer older than this is not shown any more: the next one is late, or did not come. */
export const NOW_OLD_MS = 2.5 * NOW_AGAIN_MS;

export const dataTime = () => dataSource().now().getTime();

/** The time now, and again at each of these times and when the app comes to the front. */
export function useTimeAt(times: number[]): number {
  const [now, setNow] = useState(dataTime);
  const next = Math.min(...times.filter((t) => t > now));
  useEffect(() => {
    const front = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(dataTime());
    });
    return () => front.remove();
  }, []);
  useEffect(() => {
    if (next === Infinity) return;
    // A step at a time: the clock of the invented world can be moved.
    const wait = Math.min(Math.max(next - dataTime(), 0) + 1, NOW_AGAIN_MS);
    const timer = setTimeout(() => setNow(dataTime()), wait);
    return () => clearTimeout(timer);
  }, [next, now]);
  return now;
}

/** Asks again every minute while the screen shows, and when the app comes to the front. */
export function useEachMinute(on: boolean, ask: () => void): void {
  const screen = useContext(OnScreen);
  useEffect(() => {
    if (!on) return;
    const look = () => {
      if (AppState.currentState === 'active' && (!screen || screen.isFocused())) ask();
    };
    const timer = setInterval(look, NOW_AGAIN_MS);
    const front = AppState.addEventListener('change', look);
    return () => {
      clearInterval(timer);
      front.remove();
    };
  }, [on, screen, ask]);
}
