// Why signing in with Google or Apple did not work, and what the screen says about it.

export const PROVIDERS = ['apple', 'google'] as const;
export type Provider = (typeof PROVIDERS)[number];

export const providerName: Record<Provider, string> = { google: 'Google', apple: 'Apple' };

export type SignInReason =
  | 'cancelled'
  | 'network'
  /** This build does not have the values the sign-in needs yet. */
  | 'notSetUp'
  | 'banned'
  /** The server takes no new accounts this way. */
  | 'closed'
  /** No Google account on the phone. */
  | 'noAccount'
  /** Android: Google Play services is missing or too old. */
  | 'oldPlay'
  /** Add another sign-in: it belongs to another Commotion account. */
  | 'taken'
  /** Delete account: signed in as somebody else. */
  | 'otherAccount'
  | 'failed';

export class SignInProblem extends Error {
  constructor(readonly reason: SignInReason) {
    super(reason);
    this.name = 'SignInProblem';
  }
}

export const BANNED_TEXT =
  'This account was banned from Commotion, so it cannot be used to sign in.';

/** No internet, or Google, Apple or the server could not sign the person in (6.14). */
export const FAILED_TEXT = 'That did not work. Check your internet and try again.';

export function problemText(reason: SignInReason, provider: Provider): string {
  const name = providerName[provider];
  const other = providerName[provider === 'google' ? 'apple' : 'google'];
  switch (reason) {
    case 'cancelled':
      return 'Sign-in was cancelled. Nothing has changed.';
    case 'notSetUp':
      return `Signing in with ${name} is not set up yet in this version of the app.`;
    case 'banned':
      return BANNED_TEXT;
    case 'closed':
      return 'New accounts cannot be made right now. Try again later.';
    case 'noAccount':
      return `There is no ${name} account on this phone. Add one in the phone's settings, or continue with ${other}.`;
    case 'oldPlay':
      return `Signing in with ${name} needs a newer Google Play services. Update it, or continue with ${other}.`;
    case 'taken':
      return `That ${name} account already has a Commotion account of its own. Nothing has changed.`;
    case 'otherAccount':
      return `That ${name} account belongs to someone else on Commotion, or to nobody. Use the one you sign in with here.`;
    // 'network' and 'failed'.
    default:
      return FAILED_TEXT;
  }
}

type ErrorLike = { name?: string; status?: number; code?: string; message?: string };

/** What a refusal from Supabase Auth means. Its own words decide only for our three (sign-in.md). */
export function reasonOf(error: unknown): SignInReason {
  if (error instanceof SignInProblem) return error.reason;
  const { name, status, code, message = '' } = (error ?? {}) as ErrorLike;
  if (
    name === 'AuthRetryableFetchError' ||
    status === 0 ||
    /network request failed/i.test(message)
  ) {
    return 'network';
  }
  if (message.includes('sign_up_banned') || code === 'user_banned' || code === 'CF100') {
    return 'banned';
  }
  if (message.includes('sign_up_closed') || message.includes('sign_up_phone_off')) return 'closed';
  if (code === 'identity_already_exists') return 'taken';
  if (code === 'provider_disabled' || /provider is not enabled/i.test(message)) return 'notSetUp';
  return 'failed';
}
