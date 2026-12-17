// Turns Supabase Auth errors into the copy people see. Decide by error.code, never by message.
// The one thing read from a message is how long a rate limit lasts.
// The admin keeps a copy of this file (admin/src/lib/authErrors.ts), so it imports nothing.

type AuthErrorLike =
  { code?: string; status?: number; name?: string; message?: string } | null | undefined;

export const authCopy = {
  network: 'Could not reach Commotion. Check your connection and try again.',
  sendFailed: 'We could not send the code. Try again in a minute.',
  tooMany: 'Too many tries. Wait a minute, then try again.',
  wrongOrExpired: 'That code is wrong or has expired. Check the digits or send a new code.',
  incomplete: 'Type all 6 digits.',
  unconfigured: 'Sign-in is not set up in this build.',
  generic: 'Something went wrong. Try again.',
} as const;

function isNetwork(error: AuthErrorLike): boolean {
  return error?.name === 'AuthRetryableFetchError' || error?.status === 0;
}

function isRateLimit(error: AuthErrorLike): boolean {
  return (
    error?.status === 429 ||
    error?.code === 'over_sms_send_rate_limit' ||
    error?.code === 'over_request_rate_limit'
  );
}

/** The app's RESEND_SECONDS (otp.ts), repeated here because this file imports nothing. */
const DEFAULT_WAIT_SECONDS = 60;

/**
 * The wait a rate-limit reply asks for ("... you can only request this after 52 seconds."), or
 * the usual 60 when it names none. Only the number is read from the message.
 */
export function waitSeconds(message: string | undefined): number {
  const found = /(\d+)\s+seconds?\b/i.exec(message ?? '');
  // Auth rounds down, so the last second reads as 0.
  return found ? Math.max(1, Number(found[1])) : DEFAULT_WAIT_SECONDS;
}

/** Copy for a failed "Send code". The app shows a countdown for a rate limit: see sendCodeWait. */
export function sendCodeError(error: AuthErrorLike): string {
  if (isNetwork(error)) return authCopy.network;
  if (isRateLimit(error)) return authCopy.tooMany;
  return authCopy.sendFailed;
}

/** Seconds to wait when a send was refused for asking too soon, otherwise null. */
export function sendCodeWait(error: AuthErrorLike): number | null {
  if (isNetwork(error) || !isRateLimit(error)) return null;
  return waitSeconds(error?.message);
}

/** Copy for a failed "Verify and sign in". Auth uses otp_expired for wrong and old codes alike. */
export function verifyCodeError(error: AuthErrorLike): string {
  if (isNetwork(error)) return authCopy.network;
  if (isRateLimit(error)) return authCopy.tooMany;
  if (error?.code === 'otp_expired' || error?.status === 403 || error?.status === 400) {
    return authCopy.wrongOrExpired;
  }
  return authCopy.generic;
}
