// Dates as the app writes them (CLAUDE.md "Formats": "31 Oct", "6 pm"), on Lahore's
// clock (./lahore).
// Written out here rather than with Intl, so every phone says the same words.
import { lahore, lahoreMidnight } from './lahore';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_MS = 24 * 60 * 60 * 1000;

/** Morning from 5, afternoon from noon, evening from 5 pm until 5 am. */
export function greeting(now: Date): 'Morning' | 'Afternoon' | 'Evening' {
  const { hour } = lahore(now);
  if (hour >= 5 && hour < 12) return 'Morning';
  return hour >= 12 && hour < 17 ? 'Afternoon' : 'Evening';
}

export const monthName = (date: Date) => MONTHS[lahore(date).month]!;

/** "31 Oct". */
export const dayMonth = (date: Date) => `${lahore(date).date} ${monthName(date).slice(0, 3)}`;

/** "June 2026", from "2026-06". */
export function monthOf(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return `${MONTHS[number! - 1]} ${year}`;
}

/** "Jun 2026", from "2026-06". */
export const shortMonthOf = (month: string) => monthOf(month).replace(/^(\w{3})\w*/, '$1');

/** "Thu 29 Oct". */
export const shortDay = (date: Date) => `${DAYS[lahore(date).day]!.slice(0, 3)} ${dayMonth(date)}`;

/** "Thursday 29 Oct". */
export const longDay = (date: Date) => `${DAYS[lahore(date).day]} ${dayMonth(date)}`;

/** "9 pm", "8:30 am". The space does not break: "pm" never stands alone on the next line. */
export function clock(date: Date): string {
  const { hour, minute } = lahore(date);
  const half = hour < 12 ? 'am' : 'pm';
  return `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, '0')}` : ''}\u00a0${half}`;
}

/** Calendar days from `from` to `to`: 0 on the same day. */
export function daysBetween(from: Date, to: Date): number {
  return Math.round((lahoreMidnight(to) - lahoreMidnight(from)) / DAY_MS);
}

/** "tonight 9 pm", "tomorrow 9 pm", "Saturday 31 Oct, 9 pm". */
export function startsText(start: Date, now: Date): string {
  const days = daysBetween(now, start);
  if (days === 0) return `${lahore(start).hour >= 17 ? 'tonight' : 'today'} ${clock(start)}`;
  if (days === 1) return `tomorrow ${clock(start)}`;
  return `${longDay(start)}, ${clock(start)}`;
}

/** "2 days left", "1 day left", "last day". */
export function daysLeftText(end: Date, now: Date): string {
  const days = Math.max(0, daysBetween(now, end));
  if (days === 0) return 'last day';
  return `${days} ${days === 1 ? 'day' : 'days'} left`;
}
