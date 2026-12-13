import { useEffect, useState } from 'react';

/** Seconds before a new code can be sent. Matches auth.sms.max_frequency in supabase/config.toml. */
export const RESEND_SECONDS = 60;

/** Whole seconds left before "Send a new code" shows, never below 0. */
export function secondsLeft(sentAt: number, now: number, wait = RESEND_SECONDS): number {
  return Math.max(0, Math.ceil(wait - (now - sentAt) / 1000));
}

/**
 * The wait a rate-limit reply asks for ("... you can only request this after 52 seconds."), or
 * the usual 60 when it names none. Only the number is read from the message.
 */
export function waitSeconds(message: string | undefined): number {
  const found = /(\d+)\s+seconds?\b/i.exec(message ?? '');
  // Auth rounds down, so the last second reads as 0.
  return found ? Math.max(1, Number(found[1])) : RESEND_SECONDS;
}

/** A wait that started at `since` and lasts `seconds`. */
export type Wait = { since: number; seconds: number };

/** Whole seconds left of a wait, counting down on screen. 0 when there is no wait. */
export function useSecondsLeft(wait: Wait | null): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!wait) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [wait]);

  // `now` can be older than a wait that has only just started.
  return wait ? secondsLeft(wait.since, Math.max(now, wait.since), wait.seconds) : 0;
}
