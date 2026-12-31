// Time in the simulated world. It counts days and seasons on Lahore's clock, as the server does.
import { lahore, lahoreMidnight, lahoreMoment } from '../../lib/lahore';

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
/** One code window of the check-in pass. */
export const WINDOW_MS = 30_000;

/** The code window a moment falls in, counted from 1970. */
export const windowOf = (ms: number) => Math.floor(ms / WINDOW_MS);

/** Midnight at the start of the day `ms` falls in. */
export const dayStart = (ms: number): number => lahoreMidnight(ms);

/**
 * The first moment that does not count yet in the numbers of somebody else's page: Monday, and before 6 am on Monday
 * still the Monday before.
 */
export function weekStart(ms: number): number {
  const at = ms - 6 * HOUR_MS;
  const sinceMonday = (lahore(at).day + 6) % 7;
  return lahoreMidnight(at, -sinceMonday);
}

const two = (n: number) => String(n).padStart(2, '0');

/** "2026-12-15". */
export function dayKey(ms: number): string {
  const { year, month, date } = lahore(ms);
  return `${year}-${two(month + 1)}-${two(date)}`;
}

/** "2026-12". */
export const monthKey = (ms: number) => dayKey(ms).slice(0, 7);

/** One season per city per calendar month: "Lahore:2026-12". */
export function seasonKey(city: string, ms: number): string {
  const { year, month } = lahore(ms);
  return `${city}:${year}-${two(month + 1)}`;
}

/** Minutes after midnight. */
export function minutesOfDay(ms: number): number {
  const { hour, minute } = lahore(ms);
  return hour * 60 + minute;
}

/** An offset rounded to whole code windows, so the pass's countdown keeps the phone's beat. */
export const roundToWindows = (ms: number) => Math.round(ms / WINDOW_MS) * WINDOW_MS;

/**
 * The offset that puts the world at `minutes` after midnight on the day it is in now, from the
 * phone's time `realMs` and the world's offset so far.
 */
export function offsetForTimeOfDay(realMs: number, offsetMs: number, minutes: number): number {
  const { year, month, date } = lahore(realMs + offsetMs);
  const target = lahoreMoment(year, month, date, 0, minutes);
  // Up to the next whole window, so the clock shows this minute and not the one before.
  return Math.ceil((target - realMs) / WINDOW_MS) * WINDOW_MS;
}

/** The world starts at 5 pm on Lahore's today, as the boards draw it. */
export const START_MINUTES = 17 * 60;
