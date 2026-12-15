import { useEffect, useState } from 'react';

import { dataSource } from './active';
import type { Topic } from './source';

export type Loaded<T> = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: T };

/** Whether two reads hold the same data, so an unchanged read does not draw the screen again. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/**
 * Runs `load` and follows it. Pass a memoised function: a new one starts over. When something in
 * `topics` changes, `load` runs again and the last result stays on screen until the new one is in.
 */
export function useData<T>(load: () => Promise<T>, topics: readonly Topic[] = []): Loaded<T> {
  const [state, setState] = useState<{ load: () => Promise<T>; result: Loaded<T> } | null>(null);
  const watched = topics.join(' ');

  useEffect(() => {
    let active = true;
    let run = 0;
    const read = () => {
      const mine = ++run;
      const keep = (result: Loaded<T>) => {
        if (!active || mine !== run) return;
        setState((before) =>
          before?.load === load &&
          before.result.status === 'ready' &&
          result.status === 'ready' &&
          same(before.result.data, result.data)
            ? before
            : { load, result },
        );
      };
      load().then(
        (data) => keep({ status: 'ready', data }),
        () => keep({ status: 'error' }),
      );
    };
    read();
    const stop = watched ? dataSource().watch(watched.split(' ') as Topic[], read) : () => {};
    return () => {
      active = false;
      stop();
    };
  }, [load, watched]);

  // A result for an earlier `load` is not shown: that would flash the wrong thing.
  return state?.load === load ? state.result : { status: 'loading' };
}
