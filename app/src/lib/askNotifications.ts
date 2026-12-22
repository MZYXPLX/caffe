import { useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';

import { accountData } from '../data';
import { PUSHES_WORK } from './firstVersion';

/**
 * Opens Ask for notifications (18.3) when it is due. Call it once the moment is over: Done on the
 * punch that landed, or the first Going. Never while pushes do not work (D111).
 */
export function useAskNotifications(): () => void {
  const router = useRouter();
  return useCallback(() => {
    if (!PUSHES_WORK) return;
    void accountData()
      .askDue()
      .catch(() => false)
      .then((due) => {
        if (due) router.push('/ask-notifications' as Href);
      });
  }, [router]);
}
