// The one question before a person joins or starts an event or a hangout, or sees where one is: did our
// team check them? Other screens call `run`; anyone who was not checked goes to /verify and comes back
// to what they were doing. The server asks the same question again, and has the last word.
//
//   const verify = useVerifyGate();
//   onPress={() => void verify.run(join)}            // before the action
//   if (needsVerification(error)) verify.open(join)  // the server refused it (CF164)
import { useRouter, type Href } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { verificationData } from '../../data/useVerification';
import { failedText } from '../connection';

export const VERIFY = '/verify' as Href;
/** A new profile picture, which needs a new video. */
export const CHANGE_PICTURE = '/verify?why=picture' as Href;
/** From "Start a hangout", checked in: it says that this comes first, and takes a while. */
export const BEFORE_HANGOUT = '/verify?why=hangout' as Href;

/** What the person was doing. It runs on the way back, and only once they are verified. */
let next: (() => void) | null = null;

/** The server's refusal of someone who was not checked, as an error or as an answer. */
export const needsVerification = (refusal: unknown): boolean => {
  const { code, reason } = (refusal ?? {}) as { code?: unknown; reason?: unknown };
  return code === 'CF164' || reason === 'verify';
};

export type VerifyGate = {
  /** Runs `then` at once for someone who is verified; opens /verify for anyone else. */
  run: (then: () => void, where?: Href) => Promise<void>;
  /** Opens /verify without asking first. */
  open: (then?: () => void, where?: Href) => void;
  checking: boolean;
  /** The question got no answer: words to show under the button. */
  error: string | null;
};

export function useVerifyGate(): VerifyGate {
  const router = useRouter();
  const asking = useRef(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = useCallback(
    (then?: () => void, where: Href = VERIFY) => {
      next = then ?? null;
      router.push(where);
    },
    [router],
  );
  const run = useCallback(
    async (then: () => void, where?: Href) => {
      // A second tap while the first one is asked about.
      if (asking.current) return;
      asking.current = true;
      setChecking(true);
      setError(null);
      const verified = await verificationData()
        .mine()
        .then((mine) => mine?.verified ?? false)
        .catch(() => null);
      asking.current = false;
      setChecking(false);
      if (verified === null) setError(failedText('Could not check. Try again.'));
      else if (verified) then();
      else open(then, where);
    },
    [open],
  );
  return { run, open, checking, error };
}

/** /verify is closing: what was asked for goes on if the person is verified, and is dropped if not. */
export function afterVerify(verified: boolean): void {
  const then = next;
  next = null;
  if (verified) then?.();
}
