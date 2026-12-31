import { useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';

import { accountData } from '../data';
import { PUSHES_WORK } from './firstVersion';

/**
 * The question comes right after the moment it is about, or not now: later than this somebody may have their
 * card open again, and it would lie over a full one. The server then still says that it is due.
 */
export const ASK_WITHIN_MS = 1500;

/**
 * Opens Ask for notifications (18.3) when it is due. Call it once the moment is over: Done on the
 * punch that landed, or the first Going. Never while pushes do not work (D111).
 */
export function useAskNotifications(): () => void {
  const router = useRouter();
  return useCallback(() => {
    if (!PUSHES_WORK) return;
    const asked = Date.now();
    void accountData()
      .askDue()
      .catch(() => false)
      .then((due) => {
        if (due && Date.now() - asked <= ASK_WITHIN_MS) router.push('/ask-notifications' as Href);
      });
  }, [router]);
}
