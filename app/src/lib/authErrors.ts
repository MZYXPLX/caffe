// Turns Supabase Auth errors into the copy people see. Decide by error.code, never by message.

type AuthErrorLike = { code?: string; status?: number; name?: string } | null | undefined;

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

/** Copy for a failed "Send code" or "Resend code". */
export function sendCodeError(error: AuthErrorLike): string {
  if (isNetwork(error)) return authCopy.network;
  if (isRateLimit(error)) return authCopy.tooMany;
  return authCopy.sendFailed;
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
