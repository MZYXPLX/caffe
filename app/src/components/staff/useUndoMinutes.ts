import { useEffect, useState } from 'react';

import { undoMinutesLeft } from '../../lib/staffCopy';

/** Whole minutes left to undo a visit recorded at `recordedAt`, kept current. 0 when none. */
export function useUndoMinutes(recordedAt: number | null): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (recordedAt === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [recordedAt]);

  return recordedAt === null ? 0 : undoMinutesLeft(recordedAt, now);
}
