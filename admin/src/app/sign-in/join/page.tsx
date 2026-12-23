import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { SubmitButton } from '@/components/form';
import { getSession } from '@/lib/auth';
import type { LinkRole } from '@/lib/roleLinks';
import { JOIN_COOKIE, whyCode } from '@/lib/signIn';

import { joinTeam, otherAccount } from '../actions';

export const metadata: Metadata = { title: 'Join the team · Commotion admin' };

/** Signed in, not on the team, and with a code: shows what it gives. The button gives it. */
export default async function JoinTeamPage() {
  const { supabase, user, access } = await getSession();
  if (!user) redirect('/sign-in');
  if (access === 'team') redirect('/cafes');
  const code = (await cookies()).get(JOIN_COOKIE)?.value;
  if (!code || access !== 'not_on_team') redirect('/not-on-team');

  const { data, error } = await supabase.rpc('role_link', { p_code: code });
  if (error) redirect(`/not-on-team?why=${whyCode(error)}`);
  const link = data as unknown as { role: LinkRole; name: string };
  if (link.role !== 'team') redirect('/not-on-team?why=code_elsewhere');

  return (
    <main>
      <div className="narrow card stack">
        <h1>Join the Commotion team</h1>
        <p>
          This code was made for {link.name}. You are signed in as{' '}
          <strong>{user.email ?? 'an account with no address'}</strong>.
        </p>
        <p className="muted">
          Joining gives this account everything in the admin. The code works once.
        </p>
        <div className="form-actions">
          <form action={joinTeam}>
            <SubmitButton pendingLabel="Joining">Join the team</SubmitButton>
          </form>
          <form action={otherAccount}>
            <SubmitButton variant="secondary" pendingLabel="Signing out">
              Use another account
            </SubmitButton>
          </form>
        </div>
      </div>
    </main>
  );
}
