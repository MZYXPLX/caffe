// Every café is in Lahore, so its days and hours are what counts: the same on a phone in any time zone. GitHub
// runs these tests in UTC and the laptop in Lahore.
import { clock, daysBetween, longDay } from '../src/lib/dates';
import { lahore, lahoreMidnight, lahoreMoment } from '../src/lib/lahore';

const iso = (at: number) => new Date(at).toISOString();

it('reads a moment on the clock and the calendar of Lahore', () => {
  expect(lahore(Date.parse('2026-12-31T19:30:00Z'))).toEqual({
    year: 2027,
    month: 0,
    date: 1,
    day: 5,
    hour: 0,
    minute: 30,
  });
});

it('makes a moment from them, and lets the parts run over', () => {
  expect(iso(lahoreMoment(2026, 9, 29, 21))).toBe('2026-10-29T16:00:00.000Z');
  expect(lahoreMoment(2026, 9, 32)).toBe(lahoreMoment(2026, 10, 1));
  expect(lahoreMoment(2026, 12, 1)).toBe(lahoreMoment(2027, 0, 1));
});

it('starts a day at midnight there', () => {
  const late = new Date('2026-10-29T18:59:00Z');
  expect(iso(lahoreMidnight(late))).toBe('2026-10-28T19:00:00.000Z');
  expect(iso(lahoreMidnight(late, 3))).toBe('2026-10-31T19:00:00.000Z');
});

it('writes days and hours by it', () => {
  const start = new Date('2026-10-29T20:00:00Z');
  expect(`${longDay(start)}, ${clock(start)}`).toBe('Friday 30 Oct, 1\u00a0am');
  expect(daysBetween(new Date('2026-10-29T18:00:00Z'), start)).toBe(1);
});
