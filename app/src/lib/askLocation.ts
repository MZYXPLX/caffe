// Asking for location (18.1, 18.2). Our screen comes before the phone's question, the first time
// Explore opens, and once. After "Not now" or a no, "Turn on" asks the phone again, and once the
// phone no longer asks it leads to 18.2, which says where the setting is.
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useCallback } from 'react';
import { Platform } from 'react-native';

import { locationState, turnOnLocation } from '../data';

const KEY = 'caffe.location.asked';
export const ASK_LOCATION = '/ask-location';

function askedBefore(): boolean {
  try {
    if (Platform.OS === 'web') return true;
    return SecureStore.getItem(KEY) === 'yes';
  } catch {
    return true;
  }
}

/** Opens 18.1 over Explore the first time it shows, while the phone has never been asked. */
export function useAskLocationOnce(): void {
  const router = useRouter();
  useFocusEffect(
    useCallback(() => {
      if (askedBefore()) return;
      let here = true;
      void locationState().then((state) => {
        if (!here || state !== 'ask') return;
        try {
          SecureStore.setItem(KEY, 'yes');
        } catch {
          // Asked again next time.
        }
        router.push(ASK_LOCATION as Href);
      });
      return () => {
        here = false;
      };
    }, [router]),
  );
}

/** What every "Turn on" does. */
export function useTurnOnLocation(): () => void {
  const router = useRouter();
  return useCallback(() => {
    void locationState().then((state) => {
      if (state === 'blocked') router.push(`${ASK_LOCATION}?blocked=1` as Href);
      else void turnOnLocation();
    });
  }, [router]);
}
