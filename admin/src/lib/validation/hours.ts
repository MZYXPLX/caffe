// Weekly opening hours, stored in cafes.hours as {"mon": [["08:00", "23:00"]], ...}.
//
// The form has one field per day: "08:00-23:00", several ranges separated by commas, or blank
// for closed. A range that ends at or before it starts runs past midnight: "18:00-02:00" closes
// at 2 am the next day, and "08:00-00:00" closes at midnight, as in the seed.
// Storage: {} means hours have not been given yet. Once any day has hours, closed days are
// stored as [] so "closed" is explicit.

import type { FieldErrors } from './form';

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Day = (typeof DAYS)[number];

export const DAY_LABELS: Record<Day, string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};

export type Hours = Partial<Record<Day, [string, string][]>>;

const MAX_RANGES = 3;
const HOURS_HELP = 'Write hours as 08:00-23:00, or leave blank if closed.';

/** "8:00" or "08:00" as "08:00"; null when it is not a 24-hour time. */
export function normaliseTime(raw: string): string | null {
  const match = /^(\d{1,2})[:.](\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** One day's field: ranges, or an error. Blank means closed. */
export function parseDayHours(raw: string): { ranges: [string, string][] } | { error: string } {
  const trimmed = raw.trim();
  if (trimmed === '') return { ranges: [] };
  const parts = trimmed.split(',').map((part) => part.trim());
  if (parts.length > MAX_RANGES) return { error: `Up to ${MAX_RANGES} ranges a day.` };

  const ranges: [string, string][] = [];
  for (const part of parts) {
    // Accept a hyphen or an en dash between the times, with or without spaces.
    const ends = part.split(/\s*[-–]\s*/);
    if (ends.length !== 2) return { error: HOURS_HELP };
    const open = normaliseTime(ends[0] ?? '');
    const close = normaliseTime(ends[1] ?? '');
    if (!open || !close) return { error: HOURS_HELP };
    if (open === close) return { error: 'Opening and closing times must differ.' };
    ranges.push([open, close]);
  }
  return { ranges };
}

/** The hours fields of a café form, keyed hours_mon to hours_sun. */
export function parseHoursFields(read: (name: string) => string): {
  hours: Hours;
  errors: FieldErrors;
} {
  const errors: FieldErrors = {};
  const byDay: Hours = {};
  let anyOpen = false;
  for (const day of DAYS) {
    const result = parseDayHours(read(`hours_${day}`));
    if ('error' in result) {
      errors[`hours_${day}`] = result.error;
      continue;
    }
    byDay[day] = result.ranges;
    if (result.ranges.length > 0) anyOpen = true;
  }
  return { hours: anyOpen ? byDay : {}, errors };
}

function isRange(value: unknown): value is [string, string] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'string' &&
    typeof value[1] === 'string'
  );
}

/** Stored hours as the form's day fields, for editing. Unknown shapes come back blank. */
export function hoursToFields(stored: unknown): Record<`hours_${Day}`, string> {
  const fields = {} as Record<`hours_${Day}`, string>;
  const source =
    stored && typeof stored === 'object' && !Array.isArray(stored)
      ? (stored as Record<string, unknown>)
      : {};
  for (const day of DAYS) {
    const ranges = source[day];
    fields[`hours_${day}`] = Array.isArray(ranges)
      ? ranges
          .filter(isRange)
          .map(([open, close]) => `${open}-${close}`)
          .join(', ')
      : '';
  }
  return fields;
}
