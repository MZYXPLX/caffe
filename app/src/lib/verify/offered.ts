// Whether this person was offered the check on this phone after signing in: "due" from the moment they
// sign in, "done" once it showed or is not needed.
import { getSecureItem, setSecureItem } from '../secureStorage';

const keyOf = (userId: string) => `caffe.verify.offer.${userId.replace(/[^\w.-]/g, '_')}`;

export async function offerIsDue(userId: string, justSignedIn: boolean): Promise<boolean> {
  const kept = await getSecureItem(keyOf(userId));
  if (kept === 'done') return false;
  if (kept === null && justSignedIn) await setSecureItem(keyOf(userId), 'due');
  return kept === 'due' || justSignedIn;
}
export const offerIsDone = (userId: string): Promise<void> => setSecureItem(keyOf(userId), 'done');
