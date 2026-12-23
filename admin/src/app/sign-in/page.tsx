import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { getSession } from '@/lib/auth';
import { whyCopy } from '@/lib/signIn';

import { GoogleForm } from './GoogleForm';
import { landingOf, REVIEWER_PAGE } from './landing';
import { phoneCodesOn } from './phone';
import { SignInForm } from './SignInForm';

export const metadata: Metadata = { title: 'Sign in · Commotion admin' };

export default async function SignInPage({ searchParams }: PageProps<'/sign-in'>) {
  const { supabase, user, access } = await getSession();
  if (user) {
    const landing = await landingOf(supabase, access);
    if (landing === 'team') redirect('/cafes');
    if (landing === 'reviewer') redirect(REVIEWER_PAGE);
    // Someone who could not be checked stays here, so that the two addresses do not loop.
    if (landing !== 'unknown') redirect('/not-on-team');
  }

  const [{ why }, withPhone] = await Promise.all([searchParams, phoneCodesOn(supabase)]);
  const reason = whyCopy(why);

  return (
    <main>
      <div className="narrow card stack">
        <h1>Commotion admin</h1>
        <p className="muted">For the Commotion team. Sign in with your Google account.</p>
        {reason ? (
          <p className="form-message" role="alert">
            {reason}
          </p>
        ) : null}
        <GoogleForm openCode={Boolean(reason)} />
        {withPhone ? (
          <>
            <h2>With a mobile number</h2>
            <p className="muted small">For test accounts, while phone codes are switched on.</p>
            <SignInForm />
          </>
        ) : null}
      </div>
    </main>
  );
}
