import type { Metadata } from 'next';
import Link from 'next/link';

import { RowAction } from '@/components/RowAction';
import { requireAdmin } from '@/lib/auth';
import { ALLOW_CONFIRM, type CommunityRequests } from '@/lib/communityRequests';
import { formatDate, formatDateTime } from '@/lib/format';
import { timeLeft } from '@/lib/reports';

import { allowRequest } from './actions';

export const metadata: Metadata = { title: 'Community requests · Commotion admin' };

export default async function CommunityRequestsPage() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('team_community_requests');
  const requests = data as unknown as CommunityRequests | null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Community requests</h1>
          <p className="muted">
            Sent from the app. Each one is answered within 7 days. The oldest is first.
          </p>
        </div>
      </div>
      {error || !requests ? (
        <div className="card">
          <p className="error" role="alert">
            Could not load the requests. Reload the page to try again.
          </p>
        </div>
      ) : (
        <>
          <section className="card">
            <h2>Waiting</h2>
            {requests.waiting.length === 0 ? (
              <p className="empty">No requests waiting.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Community</th>
                      <th scope="col">Sent by</th>
                      <th scope="col">Time to answer</th>
                      <th scope="col">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.waiting.map((request) => (
                      <tr key={request.id}>
                        <td data-label="Community">
                          {request.name}
                          <p className="muted small">
                            {request.kind}, {request.people} people, {request.often}
                          </p>
                        </td>
                        <td data-label="Sent by">
                          {request.sender ?? 'Name not known'}
                          <p className="muted small">{formatDate(request.sent_at)}</p>
                        </td>
                        <td data-label="Time to answer">
                          <span className={request.overdue ? 'chip warn' : 'chip'}>
                            {timeLeft(request.answer_by).label}
                          </span>
                        </td>
                        <td className="actions">
                          <Link href={`/community-requests/${request.id}`}>Open</Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <section className="card">
            <h2>Answered</h2>
            {requests.answered.length === 0 ? (
              <p className="empty">No request has been answered yet.</p>
            ) : (
              <>
                <p className="muted small">
                  The last 50 and every one that cannot be sent again, newest first.
                </p>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Community</th>
                        <th scope="col">Sent by</th>
                        <th scope="col">Answer</th>
                        <th scope="col">Answered by</th>
                      </tr>
                    </thead>
                    <tbody>
                      {requests.answered.map((request) => (
                        <tr key={request.id}>
                          <td data-label="Community">
                            {request.community_id ? (
                              <Link href={`/communities/${request.community_id}`}>
                                {request.name}
                              </Link>
                            ) : (
                              request.name
                            )}
                          </td>
                          <td data-label="Sent by">{request.sender ?? 'Name not known'}</td>
                          <td data-label="Answer">
                            {request.status === 'approved' ? 'Approved' : 'Declined'}
                            {request.broke_rules ? ', cannot send again' : ''}
                            {request.reason ? (
                              <p className="muted small">{request.reason}</p>
                            ) : null}
                            {request.broke_rules ? (
                              <RowAction
                                action={allowRequest.bind(null, request.id)}
                                label="Let them send again"
                                confirm={ALLOW_CONFIRM}
                              />
                            ) : null}
                          </td>
                          <td data-label="Answered by">
                            {request.answered_by ?? 'Name not known'}
                            <p className="muted small">{formatDateTime(request.answered_at)}</p>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </>
  );
}
