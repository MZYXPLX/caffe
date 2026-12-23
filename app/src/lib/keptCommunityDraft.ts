// What someone typed on Submit your community (12.17) stays on the phone until it is sent or they
// sign out. It is never sent by itself.
import type { CommunityRequestInput } from '../data/types';
import { readSaved, writeSaved } from './savedReads';
import { storedUserId } from './savedSession';

const who = async () => (await storedUserId()) ?? '';

export async function keptCommunityDraft(): Promise<CommunityRequestInput | null> {
  return (
    (await readSaved<CommunityRequestInput | null>('communityDraft', await who()))?.data ?? null
  );
}

/** Keeps what was typed; null once it was sent. */
export async function keepCommunityDraft(draft: CommunityRequestInput | null): Promise<void> {
  await writeSaved('communityDraft', await who(), draft);
}
