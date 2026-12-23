import { useContext, useEffect, useState } from 'react';

import { isOnline, onBackOnline, watchConnection } from '../lib/connection';
import { OnScreen } from '../lib/onScreen';
import { dataSource } from './active';
import type { Topic } from './source';

export type Loaded<T> =
  | { status: 'loading' }
  | { status: 'error' }
  /** `asOf` is set while this may be old: when it was read, in milliseconds. Else it is current. */
  | { status: 'ready'; data: T; asOf?: number };

/** With nothing on screen and no answer by now, the screen says it did not load (18.7, 18.9). */
export const SLOW_MS = 10_000;

/** Whether two reads hold the same data, so an unchanged read does not draw the screen again. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

const again = new Set<() => void>();
/** Try again: every read on the screen that failed, or shows old data, runs once more. */
export const readAgain = (): void => [...again].forEach((call) => call());

/**
 * Runs `load` and follows it. Pass a memoised function: a new one starts over. When something in
 * `topics` changes, `load` runs again and the last result stays on screen until the new one is in.
 * With nothing on screen yet, the first read to answer shows, even when a newer one is running.
 *
 * A read that fails keeps what is on screen, marked with when it was read. With nothing on screen,
 * the copy the phone kept under `key` shows the same way; without one, the read has failed. Coming
 * back online reads again once: now if the screen shows, else when it shows next.
 */
export function useData<T>(
  load: () => Promise<T>,
  topics: readonly Topic[] = [],
  key?: string,
): Loaded<T> {
  const [state, setState] = useState<{ load: () => Promise<T>; result: Loaded<T> } | null>(null);
  const watched = topics.join(' ');
  const screen = useContext(OnScreen);

  useEffect(() => {
    const source = dataSource();
    let active = true;
    let run = 0;
    /** The run whose answer is on screen; 0 while there is none. */
    let shown = 0;
    /** When what is on screen was read; null while there is nothing. */
    let readAt: number | null = null;
    /** Nothing on screen, or something old. */
    let failed = false;
    /** Back online while the screen was away. */
    let owed = false;
    let slow: ReturnType<typeof setTimeout> | null = null;

    const show = (result: Loaded<T>) =>
      setState((before) =>
        before?.load === load &&
        before.result.status === 'ready' &&
        result.status === 'ready' &&
        before.result.asOf === result.asOf &&
        same(before.result.data, result.data)
          ? before
          : { load, result },
      );
    const markOld = () => {
      const at = readAt;
      if (at === null) return;
      setState((before) =>
        before?.load === load && before.result.status === 'ready' && before.result.asOf !== at
          ? { load, result: { ...before.result, asOf: at } }
          : before,
      );
    };
    const settled = () => {
      if (slow) clearTimeout(slow);
      slow = null;
    };

    const fail = () => {
      settled();
      failed = true;
      if (readAt !== null) return markOld();
      const kept = key ? source.saved?.read(key) : undefined;
      if (!kept) return show({ status: 'error' });
      void kept
        .catch(() => null)
        .then((copy) => {
          if (!active || readAt !== null) return;
          if (!copy) return show({ status: 'error' });
          readAt = copy.at;
          show({ status: 'ready', data: copy.data as T, asOf: copy.at });
        });
    };

    const read = () => {
      const mine = ++run;
      if (readAt === null && !slow) {
        slow = setTimeout(() => {
          slow = null;
          if (active && readAt === null) fail();
        }, SLOW_MS);
      }
      load().then(
        (data) => {
          // A newer read is still running: its result will replace this one. Until then this one
          // shows only if nothing does yet, and a failure waits for the newer read's answer.
          if (!active || (mine !== run && shown !== 0)) return;
          settled();
          shown = mine;
          readAt = source.now?.().getTime() ?? Date.now();
          failed = false;
          show({ status: 'ready', data });
          if (key && data !== null) void source.saved?.write(key, data).catch(() => {});
        },
        () => {
          if (active && mine === run) fail();
        },
      );
    };

    read();
    const stops = [
      watched ? source.watch(watched.split(' ') as Topic[], read) : () => {},
      watchConnection(() => {
        if (isOnline() || readAt === null) return;
        failed = true;
        markOld();
      }),
      onBackOnline((all) => {
        if (!all && !failed) return;
        if (screen && !screen.isFocused()) owed = true;
        else read();
      }),
      screen?.onFocus(() => {
        if (!owed) return;
        owed = false;
        read();
      }) ?? (() => {}),
    ];
    const retry = () => {
      if (!failed || (screen && !screen.isFocused())) return;
      // Nothing to keep: loading shows, so the tap is seen to do something.
      if (readAt === null) setState(null);
      read();
    };
    again.add(retry);
    return () => {
      active = false;
      settled();
      again.delete(retry);
      stops.forEach((stop) => stop());
    };
  }, [load, watched, key, screen]);

  // A result for an earlier `load` is not shown: that would flash the wrong thing.
  const result: Loaded<T> = state?.load === load ? state.result : { status: 'loading' };
  const asOf = result.status === 'ready' ? result.asOf : undefined;
  useEffect(() => (asOf === undefined ? undefined : screen?.markOld(asOf)), [screen, asOf]);
  return result;
}
