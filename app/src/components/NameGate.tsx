import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { useAuth } from '../lib/auth';
import { useCounterMode } from '../lib/counterMode';
import { useProfile } from '../lib/profile';
import { asksNameAtStart, startsOnMap } from '../lib/signIn';
import { useSignUp } from '../lib/useSignUp';

/**
 * What sign-in left open is asked again at the next start, before anything else: a new version of
 * the terms, and the name (6.10). Draw it after the navigator. It asks each at most once a launch;
 * terms that are answered late are still asked. A fresh sign-in asks by itself. Someone banned while the app was open lands on sign-in, which says so.
 */
export function NameGate() {
  const { status, userId, banned } = useAuth();
  const counter = useCounterMode();
  const pathname = usePathname();
  const router = useRouter();
  const { state } = useProfile();
  // Who was signed in when the app started: null until sign-in is known, '' for nobody.
  const [startUser, setStartUser] = useState<string | null>(null);
  if (startUser === null && status !== 'loading') {
    setStartUser(status === 'signedIn' ? (userId ?? '') : '');
  }
  const startedSignedIn = Boolean(startUser) && startUser === userId;
  const { signUp } = useSignUp(startedSignedIn);
  const terms = signUp.status === 'ready' ? signUp.data.terms !== null : false;
  const asked = useRef<'name' | 'terms' | null>(null);

  const hasName = state.status === 'ready' && userId ? Boolean(state.profile.display_name) : null;

  useEffect(() => {
    if (asked.current === 'terms' || counter === 'loading' || !startedSignedIn) return;
    // The name was asked with no answer about the terms: only the terms are left.
    if (asked.current === 'name' && !terms) return;
    // The terms come first, and their screen goes on to the name. No answer: only the name is asked.
    if (signUp.status === 'loading') return;
    const ask = asksNameAtStart({
      startedSignedIn,
      counter: counter !== 'off',
      hasName: terms ? false : hasName,
      pathname,
    });
    if (!ask) return;
    asked.current = terms ? 'terms' : 'name';
    router.push((terms ? '/sign-in/terms' : '/sign-in/name') as Href);
  }, [counter, hasName, pathname, router, signUp.status, startedSignedIn, terms]);

  useEffect(() => {
    if (banned) router.navigate('/sign-in' as Href);
  }, [banned, router]);

  return null;
}

/**
 * 6.1, odd case: opened on its own with nobody signed in, the app starts on the map. Signing in is
 * asked for at the first thing that needs it. Only at launch, and only from Home: a link that
 * opened another screen stays there. Draw it after the navigator.
 */
export function StartOnMap() {
  const { status } = useAuth();
  const counter = useCounterMode();
  const pathname = usePathname();
  const router = useRouter();
  const decided = useRef(false);
  // The path the app was opened at: a later one (the preview page moving on) does not count.
  const [openedAt] = useState(pathname);

  useEffect(() => {
    if (decided.current || status === 'loading' || counter === 'loading') return;
    decided.current = true;
    const opened = { signedOut: status === 'signedOut', counter: counter !== 'off' };
    if (startsOnMap({ ...opened, pathname: openedAt }) && pathname === openedAt) {
      router.navigate('/explore' as Href);
    }
  }, [status, counter, pathname, openedAt, router]);

  return null;
}
