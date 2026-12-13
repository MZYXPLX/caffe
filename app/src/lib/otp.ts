/** Seconds before a new code can be sent. Matches auth.sms.max_frequency in supabase/config.toml. */
export const RESEND_SECONDS = 60;

/** Whole seconds left before "Send a new code" shows, never below 0. */
export function secondsLeft(sentAt: number, now: number, wait = RESEND_SECONDS): number {
  return Math.max(0, Math.ceil(wait - (now - sentAt) / 1000));
}
