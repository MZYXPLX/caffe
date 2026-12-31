import type { Metadata } from 'next';

import { AccountCell } from '@/components/AccountCell';
import { RoleLinkForm } from '@/components/RoleLinkForm';
import { RoleLinkList } from '@/components/RoleLinkList';
import { RowAction } from '@/components/RowAction';
import { requireAdmin } from '@/lib/auth';
import { formatDate, formatDateTime } from '@/lib/format';
import type { LinkTarget, RoleLink } from '@/lib/roleLinks';
import { REMOVED_ROLES, REVIEW_SCOPES, type TeamRoles } from '@/lib/teamRoles';

import { removeMember, removeReviewer } from './actions';

export const metadata: Metadata = { title: 'Team · Commotion admin' };

const TEAM: LinkTarget = { kind: 'team' };

export default async function TeamPage() {
  const { supabase, user } = await requireAdmin();
  const [
    { data: members, error },
    { data: links, error: linksError },
    { data: rolesData, error: rolesError },
  ] = await Promise.all([
    supabase
      .from('admins')
      .select('user_id, created_at, person:users!admins_user_id_fkey(display_name)')
      .order('created_at'),
    supabase.rpc('team_role_links'),
    supabase.rpc('team_roles'),
  ]);
  const roles = rolesError ? null : (rolesData as unknown as TeamRoles);

  return (
    <>
      <div className="page-head">
        <h1>Team</h1>
      </div>

      <section className="card" aria-labelledby="members-title">
        <h2 id="members-title">Who can use this admin</h2>
        {error || !members ? (
          <p className="error" role="alert">
            Could not load the team. Reload the page to try again.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Since</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {members.map((member) => (
                  <tr key={member.user_id}>
                    <td data-label="Name">
                      {/* Somebody on the team cannot be banned: the server refuses it. */}
                      <AccountCell
                        userId={member.user_id}
                        name={member.person?.display_name}
                        banned={new Set()}
                        none=""
                      />
                      {member.user_id === user.id ? <span className="muted">(you)</span> : null}
                    </td>
                    <td data-label="Since" className="small">
                      {formatDate(member.created_at)}
                    </td>
                    <td className="actions">
                      {members.length > 1 ? (
                        <RowAction
                          action={removeMember.bind(null, member.user_id)}
                          label="Take off the team"
                          variant="danger"
                          confirm={
                            member.user_id === user.id
                              ? 'Take yourself off the team? You are signed out, and only somebody on the team can add you again.'
                              : `Take ${member.person?.display_name ?? 'this person'} off the team? They lose this admin at once, and links they made that nobody used stop working.`
                          }
                        />
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card" aria-labelledby="links-title">
        <h2 id="links-title">Add somebody to the team</h2>
        <p className="muted small">
          They get everything in this admin. They open the sign-in page here, type the code and sign
          in with Google.
        </p>
        <RoleLinkForm
          target={TEAM}
          nameLabel="Who is it for"
          nameHint="A note for this list. Only the team sees it, and the person who uses the link."
        />
        <h2>One-time links</h2>
        <RoleLinkList target={TEAM} links={linksError ? null : (links as unknown as RoleLink[])} />
      </section>

      <section className="card" aria-labelledby="reviewers-title">
        <h2 id="reviewers-title">Who checks verifications</h2>
        <p className="muted small">
          A role apart from the team. It is given in the SQL editor: supabase/README.md, “Verifying
          people”.
        </p>
        {!roles ? (
          <p className="error" role="alert">
            Could not load the reviewers. Reload the page to try again.
          </p>
        ) : roles.reviewers.length === 0 ? (
          <p className="empty">Nobody checks verifications yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Checks</th>
                  <th scope="col">Since</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {roles.reviewers.map((reviewer) => (
                  <tr key={reviewer.person_id}>
                    <td data-label="Name">
                      {reviewer.name ?? <span className="muted">No name yet</span>}
                    </td>
                    <td data-label="Checks">{REVIEW_SCOPES[reviewer.scope]}</td>
                    <td data-label="Since" className="small">
                      {formatDate(reviewer.since)}
                    </td>
                    <td className="actions">
                      <RowAction
                        action={removeReviewer.bind(null, reviewer.person_id)}
                        label="Take off"
                        variant="danger"
                        confirm={`Take ${reviewer.name ?? 'this person'} off the verifications? They see no request any more.`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {roles && roles.removed.length > 0 ? (
        <section className="card" aria-labelledby="removed-title">
          <h2 id="removed-title">Taken off</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Role</th>
                  <th scope="col">By</th>
                  <th scope="col">When</th>
                </tr>
              </thead>
              <tbody>
                {roles.removed.map((entry) => (
                  <tr key={`${entry.at} ${entry.role} ${entry.name}`}>
                    <td data-label="Name">
                      {entry.name ?? <span className="muted">Name not known</span>}
                    </td>
                    <td data-label="Role">{REMOVED_ROLES[entry.role]}</td>
                    <td data-label="By">
                      {entry.by ?? <span className="muted">Name not known</span>}
                    </td>
                    <td data-label="When" className="small">
                      {formatDateTime(entry.at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </>
  );
}
