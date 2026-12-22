import { useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';

import { accountData } from '../data';
import { useFirstVersion } from './firstVersion';

/**
 * Opens Ask for notifications (18.3) when it is due. Call it once the moment is over: Done on the
 * punch that landed, or the first Going. The first version (D100) has no notifications to ask for.
 */
export function useAskNotifications(): () => void {
  const router = useRouter();
  const firstVersion = useFirstVersion();
  return useCallback(() => {
    if (firstVersion) return;
    void accountData()
      .askDue()
      .catch(() => false)
      .then((due) => {
        if (due) router.push('/ask-notifications' as Href);
      });
  }, [router, firstVersion]);
}
