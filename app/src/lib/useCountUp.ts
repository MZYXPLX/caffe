import { useEffect, useState } from 'react';

import { moments } from '../theme';
import { easing } from './motion';

/**
 * A number counting up from `from` to `to` once `start` is true, ease out (canvas Motion, "XP
 * count up"). Text cannot run on the native driver, so this steps once a frame on the JavaScript
 * thread: a few dozen renders of one line. When the phone asks for less motion it is `to` at once.
 */
export function useCountUp({
  from,
  to,
  start,
  reduceMotion,
  ms = moments.xpCountMs,
}: {
  from: number;
  to: number;
  start: boolean;
  reduceMotion: boolean | null;
  ms?: number;
}): number {
  const [progress, setProgress] = useState(0);
  const counting = start && reduceMotion === false;

  useEffect(() => {
    if (!counting) return;
    const began = Date.now();
    let frame = 0;
    const step = () => {
      const p = Math.min(1, (Date.now() - began) / ms);
      setProgress(p);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [counting, ms]);

  if (reduceMotion) return to;
  if (!start) return from;
  return Math.round(from + (to - from) * easing.out(progress));
}
