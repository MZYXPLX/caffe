// Signing in to the admin with Google: who gets in, what the others read, and the one-time code
// somebody types to join the team. Pure, so the rules can be unit tested.

import { authCopy } from './authErrors';

type ErrorLike = { code?: string; details?: string | null } | null | undefined;

/** Where Google and Supabase send the person back to. Listed in Supabase's Redirect URLs. */
export const CALLBACK_PATH = '/auth/callback';

/** Holds the code typed on the sign-in page while its owner is away at Google. */
export const JOIN_COOKIE = 'commotion_join_code';
export const JOIN_COOKIE_SECONDS = 600;

/** Why somebody is back on the sign-in page. The address holds the word, the page this copy. */
const WHY_COPY = {
  not_on_team: 'This account is not on the Commotion team. You are signed out.',
  banned: 'This account cannot use Commotion. You are signed out.',
  other_account: 'You are signed out. Sign in with the account you want to use.',
  cancelled: 'Signing in was cancelled.',
  lost: 'That sign-in ran out or began in another browser. Try again.',
  failed: 'Could not sign you in. Try again.',
  unreachable: authCopy.network,
  code_wrong: 'No link has this code. Check it, or ask the team for a new one.',
  code_used: 'This code was used already. Ask the team for a new one.',
  code_withdrawn: 'The team withdrew this code. Ask them for a new one.',
  code_expired: 'This code has run out. Ask the team for a new one.',
  code_elsewhere: 'This code is for a café or a community. Use it in the Commotion app.',
} as const;

export type Why = keyof typeof WHY_COPY;

export function isWhy(value: unknown): value is Why {
  return typeof value === 'string' && Object.hasOwn(WHY_COPY, value);
}

export function whyCopy(value: unknown): string | undefined {
  return isWhy(value) ? WHY_COPY[value] : undefined;
}

/** What is_admin() says about the signed-in person. Anything but a plain yes keeps them out. */
export type Access = 'team' | 'not_on_team' | 'banned' | 'unknown';

export function accessOf(isAdmin: unknown, error: ErrorLike): Access {
  // CF100 means banned, from any call.
  if (error) return error.code === 'CF100' ? 'banned' : 'unknown';
  if (isAdmin === true) return 'team';
  return isAdmin === false ? 'not_on_team' : 'unknown';
}

/** Why Google or Supabase sent the person back without a session, or null when they did not. */
export function whyRefused(params: Pick<URLSearchParams, 'get'>): Why | null {
  const error = params.get('error');
  const code = params.get('error_code');
  const description = params.get('error_description');
  if (!error && !code && !description) return null;
  if (description === 'sign_up_banned' || code === 'user_banned') return 'banned';
  // The server refuses to make an account with the same word as somebody who presses Cancel.
  if (description?.startsWith('sign_up_')) return 'failed';
  return error === 'access_denied' ? 'cancelled' : 'failed';
}

/**
 * A one-time code as typed or pasted, also with the link in front of it, as the server reads it.
 * Null when it cannot be one. There is no 0, 1, I, L or O in a code.
 */
export function readCode(typed: string): string | null {
  const code = typed
    .replace(/^.*\//, '')
    .replace(/[^0-9A-Za-z]/g, '')
    .toUpperCase();
  return /^[2-9A-HJKMNP-Z]{12}$/.test(code) ? code : null;
}

/** Why a code could not be used. */
export function whyCode(error: ErrorLike): Why {
  if (error?.code === 'CF101') return 'not_on_team';
  if (error?.code !== 'CF102') return 'failed';
  switch (error.details) {
    case 'used':
      return 'code_used';
    case 'withdrawn':
      return 'code_withdrawn';
    case 'expired':
      return 'code_expired';
    default:
      return 'code_wrong';
  }
}
