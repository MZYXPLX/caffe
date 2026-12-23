import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { getSession, isVerificationReviewer, NOT_ON_TEAM } from '@/lib/auth';

import { signOut } from '../actions';

export const metadata: Metadata = { title: 'Not on the team · Commotion admin' };

export default async function NotOnTeamPage() {
  const { user, isAdmin } = await getSession();
  if (!user) redirect('/sign-in');
  if (isAdmin) redirect('/cafes');
  if (await isVerificationReviewer()) redirect('/verification');

  return (
    <main>
      <div className="narrow card">
        <h1>Commotion admin</h1>
        <p role="alert">{NOT_ON_TEAM}</p>
        <p className="muted">Ask someone on the Commotion team to add you, then sign in again.</p>
        <form action={signOut}>
          <button type="submit" className="button secondary">
            Sign out
          </button>
        </form>
      </div>
    </main>
  );
}
