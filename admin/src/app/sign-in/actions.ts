'use server';

import { redirect } from 'next/navigation';

import { NOT_ON_TEAM } from '@/lib/auth';
import { authCopy, sendCodeError, verifyCodeError } from '@/lib/authErrors';
import { normalisePkMobile, pkMobileError } from '@/lib/phone';
import { createSupabase } from '@/lib/supabase/server';
import { text } from '@/lib/validation/form';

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
  const { error } = await supabase.auth.verifyOtp({ phone, token: code, type: 'sms' });
  if (error) return { ...next, step: 'code', phone, error: verifyCodeError(error) };

  const { data: isAdmin } = await supabase.rpc('is_admin');
  if (isAdmin !== true) {
    const { data: isReviewer } = await supabase.rpc('is_verification_reviewer');
    if (isReviewer === true) redirect('/verification');
    // Not on the team: leave no session behind in the admin.
    await supabase.auth.signOut({ scope: 'local' });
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
