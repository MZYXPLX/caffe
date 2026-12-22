import type { Metadata } from 'next';
import Link from 'next/link';

import { RowAction } from '@/components/RowAction';
import { requireAdmin } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { CHALLENGE_KIND_LABELS, goalLabel, type TeamChallenge } from '@/lib/validation/challenge';

import { setChallengeActive } from './actions';

export const metadata: Metadata = { title: 'Challenges · Commotion admin' };

/** The last day that counts: ends_at is the moment after it. */
function lastDay(endsAt: string): string {
  return formatDate(new Date(new Date(endsAt).getTime() - 1).toISOString());
}

export default async function ChallengesPage() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('team_challenges');
  const challenges = data as unknown as TeamChallenge[] | null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Challenges</h1>
          <p className="muted">This month and the months to come.</p>
        </div>
        <Link href="/challenges/new" className="button">
          Create challenge
        </Link>
      </div>
      <div className="card">
        {error || !challenges ? (
          <p className="error" role="alert">
            Could not load the challenges. Reload the page to try again.
          </p>
        ) : challenges.length === 0 ? (
          <p className="empty">No challenges this month or later. Create the first one.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Challenge</th>
                  <th scope="col">Goal</th>
                  <th scope="col">XP</th>
                  <th scope="col">Dates</th>
                  <th scope="col">Finished by</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {challenges.map((challenge) => (
                  <tr key={challenge.id}>
                    <td>
                      {challenge.title}
                      <p className="muted small">
                        {CHALLENGE_KIND_LABELS[challenge.kind]}, {challenge.city}
                      </p>
                    </td>
                    <td>{goalLabel(challenge)}</td>
                    <td className="num">{challenge.xp}</td>
                    <td>
                      {formatDate(challenge.starts_at)} to {lastDay(challenge.ends_at)}
                    </td>
                    <td className="num">
                      {challenge.finished} {challenge.finished === 1 ? 'person' : 'people'}
                    </td>
                    <td>
                      <span className={challenge.active ? 'chip live' : 'chip'}>
                        {challenge.active ? 'On' : 'Off'}
                      </span>
                    </td>
                    <td className="actions">
                      {challenge.active ? (
                        <RowAction
                          key="off"
                          action={setChallengeActive.bind(null, challenge.id, false)}
                          label="Turn off"
                          confirm={`Turn off "${challenge.title}"? Nobody can move on in it while it is off. People who finished it keep their XP. You can turn it on again.`}
                        />
                      ) : (
                        <RowAction
                          key="on"
                          action={setChallengeActive.bind(null, challenge.id, true)}
                          label="Turn on"
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
