import type { Metadata } from 'next';
import Link from 'next/link';

import { requireAdmin } from '@/lib/auth';
import { COMMUNITY_ROLE_LABELS } from '@/lib/validation/community';

export const metadata: Metadata = { title: 'Communities · Commotion admin' };

export default async function CommunitiesPage() {
  const { supabase } = await requireAdmin();
  const { data: communities, error } = await supabase
    .from('communities')
    .select(
      'id, name, kind, tag, area, member_count, hidden_at, community_roles(user_id, display_name, role)',
    )
    .order('name')
    .order('created_at', { referencedTable: 'community_roles' });

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Communities</h1>
          <p className="muted">
            Every community here shows in the app, unless it is marked hidden.
          </p>
        </div>
        <Link href="/communities/new" className="button">
          Create community
        </Link>
      </div>
      <div className="card">
        {error ? (
          <p className="error" role="alert">
            Could not load the communities. Reload the page to try again.
          </p>
        ) : !communities?.length ? (
          <p className="empty">No communities yet. Create the first one.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Community</th>
                  <th scope="col">Area</th>
                  <th scope="col">Members</th>
                  <th scope="col">Run by</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {communities.map((community) => (
                  <tr key={community.id}>
                    <td data-label="Community">
                      {community.name}{' '}
                      {community.hidden_at ? <span className="chip warn">Hidden</span> : null}
                      <p className="muted small">
                        {community.kind}, under {community.tag}
                      </p>
                    </td>
                    <td data-label="Area">{community.area}</td>
                    <td data-label="Members" className="num">
                      {community.member_count ?? 0}
                    </td>
                    <td data-label="Run by">
                      {community.community_roles.length === 0 ? (
                        <span className="chip warn">Nobody</span>
                      ) : (
                        community.community_roles.map((person) => (
                          <p key={person.user_id}>
                            {person.display_name}{' '}
                            <span className="muted small">
                              {COMMUNITY_ROLE_LABELS[person.role]}
                            </span>
                          </p>
                        ))
                      )}
                    </td>
                    <td className="actions">
                      <Link href={`/communities/${community.id}`}>Open</Link>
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
