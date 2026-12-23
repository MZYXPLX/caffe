'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { endSession, getSession, teamAccess } from '@/lib/auth';
import { authCopy, sendCodeError, verifyCodeError } from '@/lib/authErrors';
import { normalisePkMobile, pkMobileError } from '@/lib/phone';
import type { LinkRole } from '@/lib/roleLinks';
import {
  CALLBACK_PATH,
  JOIN_COOKIE,
  JOIN_COOKIE_SECONDS,
  readCode,
  whyCode,
  whyCopy,
} from '@/lib/signIn';
import { createSupabase } from '@/lib/supabase/server';
import { formValues, text, type FormState } from '@/lib/validation/form';

import { landingOf, REVIEWER_PAGE } from './landing';
import { phoneCodesOn } from './phone';

const NOT_ON_TEAM = 'This account is not on the Commotion team.';
const PHONE_OFF = 'Signing in with a number is switched off. Use Google.';

/** Sends the browser to Google. A code typed first waits in a cookie until they are back. */
export async function googleSignIn(prev: FormState, form: FormData): Promise<FormState> {
  const fail = (patch: Partial<FormState>): FormState => ({
    attempt: prev.attempt + 1,
    values: formValues(form),
    ...patch,
  });

  const typed = text(form, 'code');
  const code = readCode(typed);
  if (typed !== '' && !code) {
    return fail({ errors: { code: 'A code is 12 letters and digits, such as K7P4-8QMX-2RTN.' } });
  }

  // The address this page was opened at. Supabase goes back only to addresses on its own list.
  const origin = (await headers()).get('origin');
  if (!origin?.startsWith('http')) return fail({ message: whyCopy('failed') });

  const supabase = await createSupabase();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${origin}${CALLBACK_PATH}`,
      // Always ask which account, so that a refused one is not tried again by itself.
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error || !data.url) return fail({ message: whyCopy('failed') });

  const jar = await cookies();
  if (code) {
    jar.set(JOIN_COOKIE, code, {
      httpOnly: true,
      sameSite: 'lax',
      secure: origin.startsWith('https:'),
      maxAge: JOIN_COOKIE_SECONDS,
      path: '/',
    });
  } else {
    jar.delete(JOIN_COOKIE);
  }
  redirect(data.url);
}

/** "Join the team": uses the code. The only thing in the admin that puts the caller on the team. */
export async function joinTeam(): Promise<void> {
  const { supabase, user, access } = await getSession();
  const jar = await cookies();
  const code = jar.get(JOIN_COOKIE)?.value;
  if (!user || access !== 'not_on_team' || !code) redirect('/sign-in');

  // A code for a café or community is used in the app, not here.
  const { data, error } = await supabase.rpc('role_link', { p_code: code });
  if (error) redirect(`/not-on-team?why=${whyCode(error)}`);
  if ((data as unknown as { role: LinkRole }).role !== 'team') {
    redirect('/not-on-team?why=code_elsewhere');
  }
  const { error: refused } = await supabase.rpc('use_role_link', { p_code: code });
  if (refused) redirect(`/not-on-team?why=${whyCode(refused)}`);

  jar.delete(JOIN_COOKIE);
  redirect('/cafes');
}

export async function otherAccount(): Promise<void> {
  redirect('/not-on-team?why=other_account');
}

// The phone code, off in production. It stays for test accounts while the server's switch is on.

export type SignInState = {
  step: 'phone' | 'code';
  attempt: number;
  /** E.164, once a code has been sent. */
  phone?: string;
  /** What was typed in the number field, to show it again after an error. */
  typed?: string;
  error?: string;
  notice?: string;
};

// Auth answers "Signups not allowed for otp" for a number with no account, because the admin
// never creates accounts (shouldCreateUser: false).
const NO_ACCOUNT_CODES = new Set(['otp_disabled', 'signup_disabled', 'user_not_found']);

async function sendCode(prev: SignInState, typed: string): Promise<SignInState> {
  const phone = normalisePkMobile(typed);
  const next = { attempt: prev.attempt + 1, typed };
  if (!phone) return { ...next, step: 'phone', error: pkMobileError(typed) };

  const supabase = await createSupabase();
  if (!(await phoneCodesOn(supabase))) return { ...next, step: 'phone', error: PHONE_OFF };
  const { error } = await supabase.auth.signInWithOtp({
    phone,
    options: { shouldCreateUser: false },
  });
  if (error) {
    const message = NO_ACCOUNT_CODES.has(error.code ?? '') ? NOT_ON_TEAM : sendCodeError(error);
    return {
      ...next,
      step: prev.step === 'code' ? 'code' : 'phone',
      phone: prev.phone,
      error: message,
    };
  }
  return { ...next, step: 'code', phone, notice: 'Code sent.' };
}

async function verifyCode(prev: SignInState, code: string): Promise<SignInState> {
  const phone = prev.phone;
  const next = { attempt: prev.attempt + 1, typed: prev.typed };
  if (!phone) return { ...next, step: 'phone' };
  if (!/^\d{6}$/.test(code)) return { ...next, step: 'code', phone, error: authCopy.incomplete };

  const supabase = await createSupabase();
  if (!(await phoneCodesOn(supabase))) return { ...next, step: 'phone', error: PHONE_OFF };
  const { error } = await supabase.auth.verifyOtp({ phone, token: code, type: 'sms' });
  if (error) return { ...next, step: 'code', phone, error: verifyCodeError(error) };

  const landing = await landingOf(supabase, await teamAccess(supabase));
  if (landing === 'reviewer') redirect(REVIEWER_PAGE);
  if (landing !== 'team') {
    // Not on the team: leave no session behind in the admin.
    await endSession(supabase);
    return { ...next, step: 'phone', error: NOT_ON_TEAM };
  }
  redirect('/cafes');
}

export async function signInAction(prev: SignInState, form: FormData): Promise<SignInState> {
  switch (text(form, 'intent')) {
    case 'send':
      return sendCode(prev, text(form, 'phone'));
    case 'resend':
      return sendCode(prev, prev.phone ?? '');
    case 'verify':
      return verifyCode(prev, text(form, 'code'));
    case 'change':
      return { step: 'phone', attempt: prev.attempt + 1, typed: prev.typed };
    default:
      return prev;
  }
}
