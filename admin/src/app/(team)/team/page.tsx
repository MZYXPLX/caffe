import type { Metadata } from 'next';

import { AccountCell } from '@/components/AccountCell';
import { RoleLinkForm } from '@/components/RoleLinkForm';
import { RoleLinkList } from '@/components/RoleLinkList';
import { requireAdmin } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import type { LinkTarget, RoleLink } from '@/lib/roleLinks';

export const metadata: Metadata = { title: 'Team · Commotion admin' };

const TEAM: LinkTarget = { kind: 'team' };

export default async function TeamPage() {
  const { supabase, user } = await requireAdmin();
  const [{ data: members, error }, { data: links, error: linksError }] = await Promise.all([
    supabase
      .from('admins')
      .select('user_id, created_at, person:users!admins_user_id_fkey(display_name)')
      .order('created_at'),
    supabase.rpc('team_role_links'),
  ]);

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
                </tr>
              </thead>
              <tbody>
                {members.map((member) => (
                  <tr key={member.user_id}>
                    <td>
                      {/* Somebody on the team cannot be banned: the server refuses it. */}
                      <AccountCell
                        userId={member.user_id}
                        name={member.person?.display_name}
                        banned={new Set()}
                        none=""
                      />
                      {member.user_id === user.id ? <span className="muted">(you)</span> : null}
                    </td>
                    <td className="small">{formatDate(member.created_at)}</td>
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
        <RoleLinkList
          target={TEAM}
          links={linksError ? null : (links as unknown as RoleLink[])}
        />
      </section>
    </>
  );
}
