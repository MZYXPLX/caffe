// A review that could not post stays on the phone, per café, until it does or the person signs out
// (8.11, odd cases). It is never sent by itself.
import type { ReviewInput } from '../data/reviewTypes';
import { readSaved, writeSaved } from './savedReads';
import { storedUserId } from './savedSession';

type Kept = Record<string, ReviewInput>;

async function all(): Promise<{ who: string; kept: Kept }> {
  const who = (await storedUserId()) ?? '';
  return { who, kept: (await readSaved<Kept>('review', who))?.data ?? {} };
}

export const keptReview = async (cafeId: string): Promise<ReviewInput | null> =>
  (await all()).kept[cafeId] ?? null;

/** Keeps what was typed; null once it posted. */
export async function keepReview(cafeId: string, input: ReviewInput | null): Promise<void> {
  const { who, kept } = await all();
  if (!input && !kept[cafeId]) return;
  const { [cafeId]: _, ...rest } = kept;
  await writeSaved('review', who, input ? { ...rest, [cafeId]: input } : rest);
}
