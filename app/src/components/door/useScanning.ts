// The scanner's readings (11.4 to 11.6): one ticket after the other without a tap. The camera reports a code
// many times a second, so the same one counts again only after it was out of sight.
import { useCallback, useEffect, useRef, useState } from 'react';

import { doorData, type ScanAnswer } from '../../data';
import { onceInFront } from '../../lib/codeForm';
import { isOnline } from '../../lib/connection';
import { haptics } from '../../lib/haptics';
import { say } from '../verify/parts';
import { spokenAnswer } from './copy';

/** No answer came: a ticket still held there is tried again after this long. */
export const TRY_AGAIN_MS = 3000;

export type Reading = {
  /** Stands until the next ticket is read. */
  answer: ScanAnswer | null;
  payload: string;
  /** Waiting for the answer to `payload`. */
  busy: boolean;
  /** Goes up with every answer, so that the same words twice arrive twice. */
  turn: number;
};

export function useScanning(eventId: string, opensAt: number) {
  const [reading, setReading] = useState<Reading>({
    answer: null,
    payload: '',
    busy: false,
    turn: 0,
  });
  /** Each code has its own memory: two phones held up side by side do not take turns. */
  const codes = useRef(new Map<string, (payload: string) => boolean>());
  const asking = useRef<string | null>(null);
  const noAnswer = useRef(false);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const gone = useRef(false);
  useEffect(() => {
    const waiting = timers.current;
    gone.current = false;
    return () => {
      gone.current = true;
      waiting.forEach(clearTimeout);
    };
  }, []);

  const ask = useCallback(
    async (payload: string, letIn: boolean) => {
      asking.current = payload;
      setReading((now) => ({ ...now, answer: letIn ? now.answer : null, payload, busy: true }));
      const answer = await doorData().scan(eventId, payload, { letIn });
      asking.current = null;
      if (gone.current) return;
      setReading((now) => ({ answer, payload, busy: false, turn: now.turn + 1 }));
      const saidBefore = noAnswer.current;
      noAnswer.current = answer.kind === 'offline';
      if (noAnswer.current) {
        const timer = setTimeout(() => {
          timers.current.delete(timer);
          codes.current.delete(payload);
        }, TRY_AGAIN_MS);
        timers.current.add(timer);
        // Trying the same thing again and again does not buzz every time.
        if (saidBefore) return;
      }
      if (answer.kind === 'in') haptics.success();
      else haptics.warning();
      say(spokenAnswer(answer, opensAt));
    },
    [eventId, opensAt],
  );

  /** What the camera sees now. `picked`: chosen in place of a camera, so it counts at once. */
  const read = useCallback(
    (payload: string, picked = false) => {
      if (asking.current !== null) {
        // Still held there while its answer is on the way.
        if (asking.current === payload) codes.current.get(payload)?.(payload);
        return;
      }
      if (!isOnline()) return;
      if (picked) codes.current.delete(payload);
      const isNew = codes.current.get(payload) ?? onceInFront();
      codes.current.set(payload, isNew);
      if (isNew(payload)) void ask(payload, false);
    },
    [ask],
  );

  /** The guest gave up the place, and the host lets them in with the ticket just read. */
  const letIn = useCallback(() => {
    if (asking.current === null && reading.payload) void ask(reading.payload, true);
  }, [ask, reading.payload]);

  return { reading, read, letIn };
}
