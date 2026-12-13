// Turns Supabase Auth errors into the copy people see. Decide by error.code, never by message.
// The one thing read from a message is how long a rate limit lasts.
import { waitSeconds } from './otp';

type AuthErrorLike =
  { code?: string; status?: number; name?: string; message?: string } | null | undefined;

export const authCopy = {
  network: 'Could not reach Caffe. Check your connection and try again.',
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

/** Copy for a failed "Send code". A rate limit shows a countdown instead: see sendCodeWait. */
export function sendCodeError(error: AuthErrorLike): string {
  if (isNetwork(error)) return authCopy.network;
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
