// Time in the simulated world. The server counts days and seasons in Asia/Karachi; the world counts
// them in the phone's own time zone, which on a phone in Lahore is the same.

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
/** One code window of the check-in pass. */
export const WINDOW_MS = 30_000;

/** The code window a moment falls in, counted from 1970. */
export const windowOf = (ms: number) => Math.floor(ms / WINDOW_MS);

/** Midnight at the start of the day `ms` falls in. */
export function dayStart(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * The first moment that does not count yet in the numbers of somebody else's page: Monday, and before 6 am on Monday
 * still the Monday before.
 */
export function weekStart(ms: number): number {
  const d = new Date(ms - 6 * 3_600_000);
  const sinceMonday = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - sinceMonday).getTime();
}

const two = (n: number) => String(n).padStart(2, '0');

/** "2026-12-15". */
export function dayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** One season per city per calendar month: "Lahore:2026-12". */
export function seasonKey(city: string, ms: number): string {
  const d = new Date(ms);
  return `${city}:${d.getFullYear()}-${two(d.getMonth() + 1)}`;
}

/** Minutes after midnight. */
export function minutesOfDay(ms: number): number {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}

/** An offset rounded to whole code windows, so the pass's countdown keeps the phone's beat. */
export const roundToWindows = (ms: number) => Math.round(ms / WINDOW_MS) * WINDOW_MS;

/**
 * The offset that puts the world at `minutes` after midnight on the day it is in now, from the
 * phone's time `realMs` and the world's offset so far.
 */
export function offsetForTimeOfDay(realMs: number, offsetMs: number, minutes: number): number {
  const world = new Date(realMs + offsetMs);
  const target = new Date(
    world.getFullYear(),
    world.getMonth(),
    world.getDate(),
    Math.floor(minutes / 60),
    minutes % 60,
  ).getTime();
  // Up to the next whole window, so the clock shows this minute and not the one before.
  return Math.ceil((target - realMs) / WINDOW_MS) * WINDOW_MS;
}

/** The world starts at 5 pm on the phone's today, as the boards draw it. */
export const START_MINUTES = 17 * 60;
