// The app's clock is Lahore's, whatever zone the phone is in: every café, event and hangout is there, and
// the server counts days, weeks and seasons in Asia/Karachi. Pakistan is UTC+5 all year.
const LAHORE_MS = 5 * 3_600_000;

/** What the clock and the calendar in Lahore say: `month` from 0 and `day` of the week from Sunday, as in a Date. */
export function lahore(at: Date | number) {
  const there = new Date(Number(at) + LAHORE_MS);
  return {
    year: there.getUTCFullYear(),
    month: there.getUTCMonth(),
    date: there.getUTCDate(),
    day: there.getUTCDay(),
    hour: there.getUTCHours(),
    minute: there.getUTCMinutes(),
  };
}

/** The moment Lahore's clock says this. The parts may run over, as in `new Date`: the 32nd is in the next month. */
export const lahoreMoment = (
  year: number,
  month: number,
  date: number,
  hour = 0,
  minute = 0,
): number => Date.UTC(year, month, date, hour, minute) - LAHORE_MS;

/** Midnight in Lahore, `days` after the day a moment falls in. */
export function lahoreMidnight(at: Date | number, days = 0): number {
  const { year, month, date } = lahore(at);
  return lahoreMoment(year, month, date + days);
}
