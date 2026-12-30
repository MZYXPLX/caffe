// The date and time an organiser picks for an event (13.5, 13.8): days ahead, start and end times
// in half hours, and which of them the café's hours allow. The hours rule itself is
// `insideHours` in lib/eventHours, the same one the data layer refuses with.
import { insideHours, type CafeHours } from '../../lib/eventHours';
import { clock, dayMonth } from '../../lib/dates';

const MINUTE_MS = 60_000;
export const STEP_MINUTES = 30;
/** How far ahead an event can be posted. */
export const DAYS_AHEAD = 60;
/** The shortest event the picker offers. */
export const SHORTEST = STEP_MINUTES;
/** Without a choice, an event runs two hours. */
export const USUAL_LENGTH = 120;

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Midnight of the day `ms` falls in, in the phone's time zone. */
export function midnight(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Midnight `days` after the day `ms` falls in, by the calendar (safe across clock changes). */
export function addDays(ms: number, days: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime();
}

/** "Thu 26 Nov". */
export const dayLabel = (ms: number) =>
  `${SHORT_DAYS[new Date(ms).getDay()]} ${dayMonth(new Date(ms))}`;

/** "9 pm", "8:30 pm". */
export const timeLabel = (ms: number) => clock(new Date(ms));

/** The days an event can be on: today and the next ones, as midnights. */
export function dayChoices(now: number, count = DAYS_AHEAD): number[] {
  return Array.from({ length: count }, (_, i) => addDays(now, i));
}

export type TimeChoice = { at: number; label: string; open: boolean };

/** Every half hour of a day, from midnight to 2 am the next morning, as moments. */
function halfHours(day: number): number[] {
  const steps = (26 * 60) / STEP_MINUTES;
  return Array.from({ length: steps + 1 }, (_, i) => day + i * STEP_MINUTES * MINUTE_MS);
}

/**
 * Start times on `day`: open when the café is open then for at least half an hour, and the time
 * is still to come. Closed times show, greyed, so the organiser sees why.
 */
export function startChoices(day: number, cafe: CafeHours, now: number): TimeChoice[] {
  return halfHours(day)
    .filter((at) => midnight(at) === day)
    .map((at) => ({
      at,
      label: timeLabel(at),
      open: at > now && insideHours(cafe, at, at + SHORTEST * MINUTE_MS),
    }));
}

/** End times after `start`: open while the event still sits inside the café's hours. */
export function endChoices(start: number, cafe: CafeHours): TimeChoice[] {
  return halfHours(midnight(start))
    .filter((at) => at > start)
    .map((at) => ({ at, label: timeLabel(at), open: insideHours(cafe, start, at) }));
}

/** Whether the picked times can be sent to this café. */
export const timesOpen = (cafe: CafeHours, start: number, end: number) =>
  insideHours(cafe, start, end);

/**
 * Moves a start and end onto `day` (the same times of day), or onto the nearest open slot there: one the
 * whole event fits in before one it does not. The end keeps the event's length where the café allows it,
 * else the latest it allows.
 */
export function fitTimes(
  day: number,
  start: number,
  end: number,
  cafe: CafeHours,
  now: number,
): { start: number; end: number } {
  const length = Math.max(end - start, SHORTEST * MINUTE_MS);
  const wanted = day + (start - midnight(start));
  const open = startChoices(day, cafe, now).filter((c) => c.open);
  const whole = open.filter((c) => insideHours(cafe, c.at, c.at + length));
  const near = (some: TimeChoice[]) =>
    some.reduce<number | null>(
      (best, { at }) =>
        best === null || Math.abs(at - wanted) < Math.abs(best - wanted) ? at : best,
      null,
    );
  const from = open.some((c) => c.at === wanted) ? wanted : (near(whole) ?? near(open) ?? wanted);
  return { start: from, end: fitEnd(from, from + length, cafe) };
}

/** The end for a new start: the same length if the café allows it, else the latest it allows. */
export function fitEnd(start: number, end: number, cafe: CafeHours): number {
  const ends = endChoices(start, cafe).filter((c) => c.open);
  if (ends.some((c) => c.at === end)) return end;
  const before = ends.filter((c) => c.at <= end);
  return (before.at(-1) ?? ends[0])?.at ?? start + SHORTEST * MINUTE_MS;
}

/** A first suggestion: tomorrow at 7 pm for 2 hours, or the nearest the café is open to it. */
export function firstTimes(cafe: CafeHours, now: number): { start: number; end: number } {
  for (let i = 1; i <= DAYS_AHEAD; i++) {
    const day = addDays(now, i);
    const evening = day + 19 * 60 * MINUTE_MS;
    const fits = fitTimes(day, evening, evening + USUAL_LENGTH * MINUTE_MS, cafe, now);
    if (insideHours(cafe, fits.start, fits.end)) return fits;
  }
  const day = addDays(now, 1);
  return { start: day, end: day + USUAL_LENGTH * MINUTE_MS };
}
