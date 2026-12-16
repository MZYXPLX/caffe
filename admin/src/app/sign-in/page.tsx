import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { getSession } from '@/lib/auth';

import { SignInForm } from './SignInForm';

export const metadata: Metadata = { title: 'Sign in · Commotion admin' };

export default async function SignInPage() {
  const { user, isAdmin } = await getSession();
  if (user && isAdmin) redirect('/cafes');
  if (user) redirect('/not-on-team');

  return (
    <main>
      <div className="narrow card">
        <h1>Commotion admin</h1>
        <p className="muted">For the Commotion team. Sign in with your +92 mobile number.</p>
        <SignInForm />
      </div>
    </main>
  );
}
