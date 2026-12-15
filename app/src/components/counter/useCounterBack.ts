import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

import { COUNTER_PATH } from '../../lib/counterMode';

/**
 * Android Back on a counter screen, or null to leave Back alone. It listens only while the counter
 * is what the phone shows: sign-in, and the preview page in dev and staging, open over it and have
 * their own Back.
 */
export function useCounterBack(onBack: (() => void) | null) {
  const showing = usePathname() === COUNTER_PATH;
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  }, [onBack]);

  const listening = showing && onBack !== null;
  useEffect(() => {
    if (!listening) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      latest.current?.();
      return true;
    });
    return () => subscription.remove();
  }, [listening]);
}
