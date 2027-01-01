// The time a place is held (D127): counted down on the phone from what the server gave, and read again
// from the server when it runs out.
import { useEffect, useState } from 'react';

import { readAgain } from '../data/useData';
import { timeNow } from './serverClock';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Milliseconds left until `deadline`, or null without one. Every second in the last hour. */
export function useTimeLeft(deadline: number | null): number | null {
  const [now, setNow] = useState(() => timeNow());
  useEffect(() => {
    if (deadline === null) return;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      const left = deadline - timeNow();
      // Only a time that ran out while it was looked at is asked about, once.
      if (left <= 0) return;
      const step = left > HOUR ? Math.min(left - HOUR, 20_000) : left % 1000 || 1000;
      timer = setTimeout(() => {
        setNow(timeNow());
        if (timeNow() >= deadline) readAgain();
        else wait();
      }, step);
    };
    wait();
    return () => clearTimeout(timer);
  }, [deadline]);
  return deadline === null ? null : Math.max(0, deadline - now);
}

/** "23 h 59 min left", "12 h left", and "9:32 left" in the last hour. */
export function timeLeftText(left: number): string {
  if (left <= 0) return 'The time is up';
  if (left < HOUR) {
    const seconds = Math.ceil(left / 1000);
    const rest = String(seconds % 60).padStart(2, '0');
    return `${Math.floor(seconds / 60)}:${rest} left`;
  }
  const minutes = Math.floor(left / MINUTE);
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest > 0 ? ` ${rest} min` : ''} left`;
}
