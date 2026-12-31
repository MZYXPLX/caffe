// Signing in with the two buttons, as 6.8 and 6.9 share it: one at a time, a plain line when it did
// not work, then on to what is next. Closing Google's or Apple's sheet is not a failure (6.14).
import { useCallback, useRef, useState } from 'react';

import { useAuth } from '../../lib/auth';
import { useGoOn } from '../../lib/afterSignIn';
import type { SignInTrip } from '../../lib/signIn';
import { BANNED_TEXT, type Provider } from '../../lib/signInProblem';

export function useProviderSignIn(trip: SignInTrip) {
  const { signInWith, banned } = useAuth();
  const goOn = useGoOn();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);

  const pick = useCallback(
    async (provider: Provider) => {
      if (running.current) return;
      running.current = true;
      setBusy(true);
      setError(null);
      const result = await signInWith(provider);
      if (result.ok) await goOn(trip, result);
      else if (result.reason !== 'cancelled') setError(result.message);
      running.current = false;
      setBusy(false);
    },
    [signInWith, goOn, trip],
  );
  return { pick, busy, error: error ?? (banned && !busy ? BANNED_TEXT : null) };
}
