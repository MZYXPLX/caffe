import type { Metadata } from 'next';
import Link from 'next/link';

import { requireAdmin } from '@/lib/auth';
import { suggestSlug, type CommunityRequests } from '@/lib/communityRequests';
import { formatDate } from '@/lib/format';
import { timeLeft } from '@/lib/reports';

import { CommunityForm } from '../../communities/CommunityForms';
import { approveRequest, declineRequest } from '../actions';
import { DeclineForm } from '../DeclineForm';

export const metadata: Metadata = { title: 'Community request · Commotion admin' };

export default async function CommunityRequestPage({
  params,
}: PageProps<'/community-requests/[id]'>) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('team_community_requests');
  const requests = data as unknown as CommunityRequests | null;
  const request = requests?.waiting.find((waiting) => waiting.id === id);

  const crumb = (
    <p className="crumb small">
      <Link href="/community-requests">Community requests</Link>
    </p>
  );

  if (!request) {
    return (
      <>
        <div className="page-head">
          <div>
            {crumb}
            <h1>Community request</h1>
          </div>
        </div>
        <div className="card">
          {error || !requests ? (
            <p className="error" role="alert">
              Could not load the request. Reload the page to try again.
            </p>
          ) : (
            <p className="empty">This request is not waiting. It was answered or withdrawn.</p>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <div className="page-head">
        <div>
          {crumb}
          <h1>{request.name}</h1>
          <p className="muted">
            Sent by {request.sender ?? 'someone whose name is not known'},{' '}
            {formatDate(request.sent_at)}
          </p>
        </div>
        <span className={request.overdue ? 'chip warn' : 'chip'}>
          {timeLeft(request.answer_by).label}
        </span>
      </div>

      <section className="card" aria-labelledby="request-title">
        <h2 id="request-title">What they sent</h2>
        <p>
          {request.kind}, {request.people} people, {request.often}
        </p>
        <p className="review-text">{request.about}</p>
        <p>
          <a href={`https://${request.link}`} target="_blank" rel="noopener noreferrer nofollow">
            {request.link}
          </a>
        </p>
        {request.runs.length > 0 ? (
          <p className="muted small">They already run {request.runs.join(', ')}.</p>
        ) : null}
      </section>

      <section className="card" aria-labelledby="approve-title">
        <h2 id="approve-title">Approve</h2>
        {request.name_taken ? (
          <p className="error">
            A community in the app already has this name, so this request cannot be approved.
            Decline it and ask for another name.
          </p>
        ) : (
          <>
            <p className="muted small">
              The community shows in the app straight away, with the sender as its first organiser.
              The link they sent was for the team to check, so it is not filled in here.
            </p>
            <CommunityForm
              action={approveRequest.bind(null, request.id)}
              initial={{
                name: request.name,
                slug: suggestSlug(request.name),
                tag: request.kind,
                often: request.often,
                about: request.about,
                display_name: request.sender ?? '',
              }}
              submitLabel="Approve and create"
              fromRequest
            />
          </>
        )}
      </section>

      <section className="card" aria-labelledby="decline-title">
        <h2 id="decline-title">Decline</h2>
        <DeclineForm action={declineRequest.bind(null, request.id)} />
      </section>
    </>
  );
}
