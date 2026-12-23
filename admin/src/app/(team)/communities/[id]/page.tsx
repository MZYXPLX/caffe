import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { RowAction } from '@/components/RowAction';
import { requireAdmin } from '@/lib/auth';
import { COMMUNITY_ROLE_LABELS, ORGANISERS_MAX, phoneEnding } from '@/lib/validation/community';

import { addOrganiser, removeOrganiser, saveCommunity, setOrganiserRole } from '../actions';
import { CommunityForm, OrganiserForm } from '../CommunityForms';

export const metadata: Metadata = { title: 'Community · Commotion admin' };

export default async function CommunityPage({ params }: PageProps<'/communities/[id]'>) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const { data: community } = await supabase
    .from('communities')
    .select('id, name, slug, kind, tag, area, often, about, whatsapp, member_count')
    .eq('id', id)
    .maybeSingle();
  if (!community) notFound();

  const { data: organisers, error } = await supabase
    .from('community_roles')
    .select('user_id, display_name, role, users(phone)')
    .eq('community_id', community.id)
    .order('created_at');
  const members = community.member_count ?? 0;

  return (
    <>
      <div className="page-head">
        <div>
          <p className="crumb small">
            <Link href="/communities">Communities</Link>
          </p>
          <h1>{community.name}</h1>
          <p className="muted">
            {community.kind} · {community.area} · {members} {members === 1 ? 'member' : 'members'}
          </p>
        </div>
      </div>

      <section className="card" aria-labelledby="organisers-title">
        <h2 id="organisers-title">Organisers</h2>
        <p className="muted small">
          One to three people. They edit the community&apos;s page and propose its events in the
          app.
        </p>
        {error || !organisers ? (
          <p className="error" role="alert">
            Could not load the organisers. Reload the page to try again.
          </p>
        ) : (
          <>
            {organisers.length === 0 ? (
              <p className="empty">
                Nobody runs this community, and it shows in the app. Add an organiser.
              </p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Name shown</th>
                      <th scope="col">Role</th>
                      <th scope="col">Mobile number</th>
                      <th scope="col">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {organisers.map((person) => {
                      const last = organisers.length === 1;
                      const other = person.role === 'organiser' ? 'co-host' : 'organiser';
                      return (
                        <tr key={person.user_id}>
                          <td>{person.display_name}</td>
                          <td>{COMMUNITY_ROLE_LABELS[person.role]}</td>
                          <td className="num">{phoneEnding(person.users?.phone)}</td>
                          <td className="actions">
                            <div className="row-actions">
                              <RowAction
                                key={other}
                                action={setOrganiserRole.bind(
                                  null,
                                  community.id,
                                  person.user_id,
                                  other,
                                )}
                                label={`Make ${other}`}
                              />
                              <RowAction
                                action={removeOrganiser.bind(
                                  null,
                                  community.id,
                                  person.user_id,
                                  last,
                                )}
                                label="Remove"
                                variant="danger"
                                confirm={
                                  last
                                    ? `${person.display_name} is the only person running ${community.name}. If you remove them, nobody can edit its page or its events, and it still shows in the app. Remove them anyway?`
                                    : `Remove ${person.display_name} from running ${community.name}? They stay a member.`
                                }
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <h2>Add an organiser</h2>
            {organisers.length >= ORGANISERS_MAX ? (
              <p className="muted">
                This community has three, the most it can have. Remove one to add another.
              </p>
            ) : (
              <OrganiserForm action={addOrganiser.bind(null, community.id)} />
            )}
          </>
        )}
      </section>

      <section className="card" aria-labelledby="details-title">
        <h2 id="details-title">Details</h2>
        <CommunityForm
          action={saveCommunity.bind(null, community.id)}
          submitLabel="Save changes"
          initial={{
            name: community.name,
            slug: community.slug,
            kind: community.kind,
            tag: community.tag,
            area: community.area,
            often: community.often,
            about: community.about,
            whatsapp: community.whatsapp ?? '',
          }}
        />
      </section>
    </>
  );
}
