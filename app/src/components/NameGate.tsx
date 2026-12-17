import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useAuth } from '../lib/auth';
import { useCounterMode } from '../lib/counterMode';
import { useProfile } from '../lib/profile';
import { asksNameAtStart } from '../lib/signIn';

/**
 * 6.10: closed on the name question, the app asks again at the next start, before anything else.
 * Draw it after the navigator. It asks at most once a launch; a fresh sign-in asks from the code
 * screen instead.
 */
export function NameGate() {
  const { status, userId } = useAuth();
  const counter = useCounterMode();
  const pathname = usePathname();
  const router = useRouter();
  const { state } = useProfile();
  // Who was signed in when the app started: null until sign-in is known, '' for nobody.
  const startUser = useRef<string | null>(null);
  const asked = useRef(false);

  const hasName = state.status === 'ready' && userId ? Boolean(state.profile.display_name) : null;

  useEffect(() => {
    if (startUser.current === null && status !== 'loading') {
      startUser.current = status === 'signedIn' ? (userId ?? '') : '';
    }
    if (asked.current || counter === 'loading') return;
    const ask = asksNameAtStart({
      startedSignedIn: Boolean(startUser.current) && startUser.current === userId,
      counter: counter !== 'off',
      hasName,
      pathname,
    });
    if (!ask) return;
    asked.current = true;
    router.push('/sign-in/name' as Href);
  }, [counter, hasName, pathname, router, status, userId]);

  return null;
}
