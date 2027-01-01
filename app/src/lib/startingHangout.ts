// Which café has "Start a hangout" open on its sheet over the map (21.27). It is asked for on the sheet, on the
// café's page and on Home, and shows in one place: the sheet looks here.
import { useSyncExternalStore } from 'react';

import type { Hangout } from '../data/types/hangouts';
import { hangoutPath } from './hangouts';

/** The page of the person's own hangout that is on (21.28, 21.30, 21.31). */
export const HANGOUT_NOW_PATH = '/hangouts/now';
/** The same, opened from the map, which is what its cross leads back to. */
export const HANGOUT_FROM_MAP = `${HANGOUT_NOW_PATH}?from=map`;
/**
 * The page of a hangout the phone knows something of: your own that is on has its own screen, and one of
 * somebody else that is on opens with the outline of that page, and not of a planned one's.
 */
export function openHangoutPath({
  id,
  now,
  status,
  mine,
}: Pick<Hangout, 'id' | 'now' | 'status' | 'mine'>): string {
  if (!now) return hangoutPath(id);
  return status === 'on' && mine === 'starter'
    ? `${HANGOUT_NOW_PATH}?id=${encodeURIComponent(id)}`
    : `${hangoutPath(id)}?now=1`;
}

type Starting = { cafeId: string; n: number } | null;

let now: Starting = null;
let count = 0;
const listeners = new Set<() => void>();
function set(next: Starting) {
  now = next;
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const read = () => now;

/** Each opening is a new one: it has its own words, and its own hangout. */
export const startAt = (cafeId: string) => set({ cafeId, n: ++count });
/** Closes it, when it is this café's. */
export function stopStarting(cafeId: string) {
  if (now?.cafeId === cafeId) set(null);
}

/** Closes it, whichever café's it is. */
export const forgetStarting = () => set(null);

/** Which opening it is, for this café's sheet; null while it is closed. */
export function useStarting(cafeId: string): number | null {
  const starting = useSyncExternalStore(subscribe, read, read);
  return starting?.cafeId === cafeId ? starting.n : null;
}

const sheets = new Map<string, number>();
/**
 * A sheet of this café is up. Give what comes back when it goes: with it goes the start of a hangout, unless
 * another sheet of the café took its place, as when the map starts afresh.
 */
export function sheetIsUp(cafeId: string): () => void {
  sheets.set(cafeId, (sheets.get(cafeId) ?? 0) + 1);
  return () => {
    sheets.set(cafeId, sheets.get(cafeId)! - 1);
    // Once whatever takes its place is there.
    void Promise.resolve().then(() => {
      if (!sheets.get(cafeId)) stopStarting(cafeId);
    });
  };
}
