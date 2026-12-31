import { useContext, useEffect, useState } from 'react';

import { isOnline, onBackOnline, watchConnection } from '../lib/connection';
import { OnScreen } from '../lib/onScreen';
import { dataSource } from './active';
import { fromCopy, type CopyKey } from './copies';
import type { Topic } from './source';

export type Loaded<T> =
  | { status: 'loading' }
  | { status: 'error' }
  /**
   * `asOf` is set while this may be old: when it was read, in milliseconds. `updating` is set while a
   * kept copy shows and the first fresh answer is on its way: what may have changed is null in it
   * (copies.ts). Else it is current.
   *
   * `at` is when the answer was read, for who asked for it with `timed`.
   *
   * `savedAt`: how old what shows is while it is `updating`, for a line that says it is saved.
   */
  | {
      status: 'ready';
      data: T;
      asOf?: number;
      updating?: true;
      at?: number;
      savedAt?: number;
    };

/** With nothing on screen and no answer by now, the screen says it did not load (18.7, 18.9). */
export const SLOW_MS = 10_000;

/** A copy older than this does not show first: too much of it would change under the person's eyes. */
export const COPY_FIRST_MS = 7 * 24 * 60 * 60_000;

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

const reads = new Map<unknown, Set<() => void>>();
/** Runs `load` again where it is on screen: what it reads moved in a way that no topic tells. */
export const refresh = (load: () => Promise<unknown>): void =>
  [...(reads.get(load) ?? [])].forEach((read) => read());

/**
 * Runs `load` and follows it. Pass a memoised function: a new one starts over. When something in
 * `topics` changes, `load` runs again and the last result stays on screen until the new one is in.
 * With nothing on screen yet, the first read to answer shows, even when a newer one is running.
 *
 * With a `key`, the copy the phone kept shows first and the first answer replaces it quietly.
 *
 * A read that fails keeps what is on screen, marked with when it was read. With nothing on screen, or
 * only the copy, the copy shows the same way; without one, the read has failed. Coming back online
 * reads again once: now if the screen shows, else when it shows next.
 *
 * `timed` is for what is true for a moment only: the result says when it was read, also when the same
 * was read again.
 *
 * `holds` is for what changes seldom: whether an answer of that moment is still the answer. While it is,
 * the kept copy is shown as current and nothing is asked. It asks only while the screen shows, and looks
 * again each time it does.
 */
export function useData<T>(
  load: () => Promise<T>,
  topics: readonly Topic[] = [],
  key?: CopyKey<T>,
  timed = false,
  holds?: (at: number, now: number) => boolean,
): Loaded<T> {
  const [state, setState] = useState<{ load: () => Promise<T>; result: Loaded<T> } | null>(null);
  const watched = topics.join(' ');
  const screen = useContext(OnScreen);

  useEffect(() => {
    const source = dataSource();
    const saved = key ? source.saved : undefined;
    const now = () => source.now?.().getTime() ?? Date.now();
    let active = true;
    let run = 0;
    /** The run whose answer is on screen; 0 while there is none. */
    let shown = 0;
    /** When what is on screen was read; null while there is nothing, or a copy still updating. */
    let readAt: number | null = null;
    /** A copy shows, and nothing has answered or failed yet. */
    let updating = false;
    /** Nothing on screen, or something old. */
    let failed = false;
    /** Back online while the screen was away. */
    let owed = false;
    let slow: ReturnType<typeof setTimeout> | null = null;

    const show = (result: Loaded<T>) =>
      setState((before) => {
        if (before?.load !== load || before.result.status !== 'ready' || result.status !== 'ready')
          return { load, result };
        const old = before.result;
        if (!same(old.data, result.data)) return { load, result };
        // The same object as before, so what is drawn from it stays as it is.
        return old.asOf === result.asOf && old.updating === result.updating && old.at === result.at
          ? before
          : { load, result: { ...result, data: old.data } };
      });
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
    const copy = async () => (key && (await saved?.read(key).catch(() => null))) || null;

    const fail = () => {
      settled();
      failed = true;
      updating = false;
      if (readAt !== null) return markOld();
      if (!saved) return show({ status: 'error' });
      void copy().then((kept) => {
        if (!active || readAt !== null) return;
        if (!kept) return show({ status: 'error' });
        readAt = kept.at;
        show({ status: 'ready', data: fromCopy(kept.data as T, true), asOf: kept.at });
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
      const ticket = saved?.ticket().catch(() => null);
      load().then(
        (data) => {
          // A newer read is still running: its result will replace this one. Until then this one
          // shows only if nothing does yet, and a failure waits for the newer read's answer.
          if (!active || (mine !== run && shown !== 0)) return;
          settled();
          shown = mine;
          readAt = now();
          failed = false;
          updating = false;
          show({ status: 'ready', data, ...(timed ? { at: readAt } : {}) });
          if (!key || !saved || data === null) return;
          void ticket
            ?.then((whose) => (whose ? saved.write(key, data, whose) : undefined))
            .catch(() => {});
        },
        () => {
          if (active && mine === run) fail();
        },
      );
    };

    /** Reads, unless the kept answer still holds. */
    const start = () => {
      if (!holds) return read();
      if (screen && !screen.isFocused()) {
        owed = true;
        return;
      }
      const mine = ++run;
      void (isOnline() ? copy() : Promise.resolve(null)).then((kept) => {
        if (!active || mine !== run) return;
        if (!kept || !holds(kept.at, now())) return read();
        settled();
        shown = mine;
        readAt = kept.at;
        failed = false;
        updating = false;
        show({ status: 'ready', data: fromCopy(kept.data as T, true) });
      });
    };

    start();
    if (saved) {
      void copy().then((kept) => {
        if (!kept || !active || shown !== 0 || failed || !isOnline()) return;
        if (now() - kept.at > COPY_FIRST_MS) return;
        updating = true;
        show({
          status: 'ready',
          data: fromCopy(kept.data as T, false),
          updating: true,
          savedAt: kept.at,
        });
      });
    }
    const stops = [
      watched ? source.watch(watched.split(' ') as Topic[], start) : () => {},
      watchConnection(() => {
        if (isOnline()) return;
        // The copy goes on without its answer: the line says how old it is.
        if (updating) return fail();
        if (readAt === null) return;
        failed = true;
        markOld();
      }),
      onBackOnline((all) => {
        if (!all && !failed) return;
        if (screen && !screen.isFocused()) owed = true;
        else start();
      }),
      screen?.onFocus(() => {
        const old = holds !== undefined && readAt !== null && !holds(readAt, now());
        if (!owed && !old) return;
        owed = false;
        start();
      }) ?? (() => {}),
    ];
    const retry = () => {
      if (!failed || (screen && !screen.isFocused())) return;
      // Nothing to keep: loading shows, so the tap is seen to do something.
      if (readAt === null) setState(null);
      read();
    };
    again.add(retry);
    const running = reads.get(load) ?? new Set();
    reads.set(load, running.add(read));
    return () => {
      active = false;
      settled();
      again.delete(retry);
      running.delete(read);
      if (running.size === 0) reads.delete(load);
      stops.forEach((stop) => stop());
    };
  }, [load, watched, key, timed, holds, screen]);

  // A result for an earlier `load` is not shown: that would flash the wrong thing.
  const result: Loaded<T> = state?.load === load ? state.result : { status: 'loading' };
  const asOf = result.status === 'ready' ? result.asOf : undefined;
  useEffect(() => (asOf === undefined ? undefined : screen?.markOld(asOf)), [screen, asOf]);
  return result;
}
