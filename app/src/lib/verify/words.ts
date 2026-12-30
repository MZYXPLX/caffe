// The words of the verification screens that depend on data. Pure.
import { clock, dayMonth, daysBetween } from '../dates';

/** "12 to 10 pm" from "12:00" and "22:00"; "10 am to 2 pm" when the halves of the day differ. As `clock`, without a break. */
export function hoursWords({ from, to }: { from: string; to: string }): string {
  const part = (time: string) => {
    const [hour = 0, minute = 0] = time.split(':').map(Number);
    const twelve = hour % 12 || 12;
    return {
      half: hour < 12 ? 'am' : 'pm',
      words: minute ? `${twelve}:${String(minute).padStart(2, '0')}` : String(twelve),
    };
  };
  const [a, b] = [part(from), part(to)];
  return a.half === b.half
    ? `${a.words} to ${b.words}\u00a0${b.half}`
    : `${a.words}\u00a0${a.half} to ${b.words}\u00a0${b.half}`;
}

/** "at 5:14 pm" today, else "on 24 Dec at 5:14 pm". */
export function againWords(at: string, now: Date): string {
  const date = new Date(at);
  const time = `at ${clock(date)}`;
  return daysBetween(now, date) <= 0 ? time : `on ${dayMonth(date)} ${time}`;
}
