// Running a change of a hangout from a screen: one at a time, with the words for what went wrong.
import { useRouter, type Href } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';

import { dataNow, type HangoutAnswer } from '../../data';
import { failedText } from '../../lib/connection';
import { HANGOUTS_PATH, refusalText } from '../../lib/hangouts';
import { needsVerification, useVerifyGate } from '../../lib/verify/gate';
import { useMeetingGate } from '../people/MeetingGate';

const FAILED = 'Could not do that. Try again.';

type Answer = HangoutAnswer<unknown>;

export function useHangoutAct(failed = FAILED): {
  busy: boolean;
  error: string | null;
  setError: (error: string | null) => void;
  /** Runs one; `onDone` only when it was done. A refusal is worded, or given to `onRefused` first. */
  act: <T>(
    write: () => Promise<HangoutAnswer<T>>,
    onDone: (data: T) => void,
    onRefused?: (refusal: Extract<Answer, { ok: false }>) => boolean,
  ) => Promise<void>;
  /** Before asking or starting: the team's check, then the rules and a photo. */
  first: (then: () => void) => void;
  sheets: ReactNode;
} {
  const verify = useVerifyGate();
  const gate = useMeetingGate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);

  const first = (then: () => void) => {
    setError(null);
    void verify.run(() => gate.run(then, { nudge: true }));
  };
  const act = async <T>(
    write: () => Promise<HangoutAnswer<T>>,
    onDone: (data: T) => void,
    onRefused?: (refusal: Extract<Answer, { ok: false }>) => boolean,
  ) => {
    // A second tap while the first one is on its way.
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    const done = await write().catch(() => null);
    running.current = false;
    setBusy(false);
    if (!done) return setError(failedText(failed));
    if (done.ok) return onDone(done.data);
    const again = () => void act(write, onDone, onRefused);
    if (needsVerification(done)) return verify.open(() => gate.run(again, { nudge: true }));
    if (done.reason === 'terms') return gate.run(again, { nudge: true });
    if (onRefused?.(done)) return;
    setError(refusalText(done.reason, done.until, dataNow()));
  };
  return {
    busy: busy || verify.checking,
    error: error ?? verify.error ?? gate.error,
    setError,
    act,
    first,
    sheets: gate.sheets,
  };
}

/** Back to the tab, with nothing of this hangout left open under it. */
export function useToHangouts(): () => void {
  const router = useRouter();
  return useCallback(() => router.dismissTo(HANGOUTS_PATH as Href), [router]);
}
