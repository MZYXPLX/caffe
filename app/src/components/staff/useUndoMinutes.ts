import { useCounterNow } from '../../lib/counterSource';
import { undoMinutesLeft } from '../../lib/staffCopy';

/** Whole minutes left to undo a visit recorded at `recordedAt`, kept current. 0 when none. */
export function useUndoMinutes(recordedAt: number | null): number {
  const now = useCounterNow(recordedAt !== null);
  return recordedAt === null ? 0 : undoMinutesLeft(recordedAt, now);
}
