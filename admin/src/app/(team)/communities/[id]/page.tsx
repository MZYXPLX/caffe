import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AccountCell, BansNotLoaded } from '@/components/AccountCell';
import { RoleLinkForm } from '@/components/RoleLinkForm';
import { RoleLinkList } from '@/components/RoleLinkList';
import { RowAction } from '@/components/RowAction';
import { requireAdmin } from '@/lib/auth';
import { loadBannedIds } from '@/lib/bans';
import { formatDate } from '@/lib/format';
import type { LinkTarget, RoleLink } from '@/lib/roleLinks';
import { COMMUNITY_ROLE_LABELS, ORGANISERS_MAX } from '@/lib/validation/community';

import {
  hideCommunity,
  removeOrganiser,
  saveCommunity,
  setOrganiserRole,
  showCommunity,
} from '../actions';
import { CommunityForm } from '../CommunityForms';
import { CommunityPictures } from '../CommunityPictures';

export const metadata: Metadata = { title: 'Community · Commotion admin' };

export default async function CommunityPage({ params }: PageProps<'/communities/[id]'>) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const { data: community } = await supabase
    .from('communities')
    .select('id, name, slug, kind, tag, area, often, about, whatsapp, member_count, hidden_at')
    .eq('id', id)
    .maybeSingle();
  if (!community) notFound();

  const [
    { data: organisers, error },
    { count: coming },
    { data: links, error: linksError },
    banned,
  ] = await Promise.all([
    supabase
      .from('community_roles')
      .select('user_id, display_name, role, users(display_name)')
      .eq('community_id', community.id)
      .order('created_at'),
    supabase
      .from('events')
      .select('id', { count: 'exact', head: true })
      .eq('community_id', community.id)
      .in('status', ['requested', 'confirmed'])
      .gt('ends_at', new Date().toISOString()),
    supabase.rpc('team_role_links', { p_community_id: community.id }),
    loadBannedIds(supabase),
  ]);
  const target: LinkTarget = { kind: 'community', communityId: community.id };
  const members = community.member_count ?? 0;
  const hidden = community.hidden_at;

  return (
    <>
      <div className="page-head">
        <div>
          <p className="crumb small">
            <Link href="/communities">Communities</Link>
          </p>
          <h1>{community.name}</h1>
          <p className="muted">
            {community.kind} · {community.area} · {members} {members === 1 ? 'member' : 'members'}{' '}
            {hidden ? <span className="chip warn">Hidden</span> : null}
          </p>
        </div>
      </div>

      <section className="card" aria-labelledby="organisers-title">
        <h2 id="organisers-title">Organisers</h2>
        <p className="muted small">
          One to three people. They edit the community&apos;s page and post its events in the app.
        </p>
        <BansNotLoaded banned={banned} />
        {error || !organisers ? (
          <p className="error" role="alert">
            Could not load the organisers. Reload the page to try again.
          </p>
        ) : (
          <>
            {organisers.length === 0 ? (
              <p className="empty">
                Nobody runs this community{hidden ? '' : ', and it shows in the app'}. Make a link
                for an organiser.
              </p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Name shown</th>
                      <th scope="col">Role</th>
                      <th scope="col">Commotion account</th>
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
                          <td data-label="Name shown">{person.display_name}</td>
                          <td data-label="Role">{COMMUNITY_ROLE_LABELS[person.role]}</td>
                          <td data-label="Commotion account">
                            <AccountCell
                              userId={person.user_id}
                              name={person.users?.display_name}
                              banned={banned}
                              none=""
                            />
                          </td>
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
            <h2>Add an organiser or co-host</h2>
            {organisers.length >= ORGANISERS_MAX ? (
              <p className="muted">
                This community has three, the most it can have. Remove one to add another.
              </p>
            ) : (
              <>
                <p className="muted small">
                  They add themselves with a one-time link, and become a member too. Organisers and
                  co-hosts can do the same things in the app.
                </p>
                <RoleLinkForm
                  target={target}
                  nameLabel="Name shown"
                  nameHint="On the community's page, for example Hina R."
                />
              </>
            )}
            <h2>One-time links</h2>
            <RoleLinkList
              target={target}
              links={linksError ? null : (links as unknown as RoleLink[])}
            />
          </>
        )}
      </section>

      <CommunityPictures supabase={supabase} communityId={community.id} name={community.name} />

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

      <section className="card" aria-labelledby="hide-title">
        <h2 id="hide-title">{hidden ? 'Hidden from the app' : 'Hide from the app'}</h2>
        {hidden ? (
          <>
            <p className="muted small">
              Hidden since {formatDate(hidden)}. Nobody in the app sees it, its organisers cannot
              run it and nobody can join. Its members and history are kept. The events that were
              cancelled stay cancelled when you show it again.
            </p>
            <RowAction action={showCommunity.bind(null, community.id)} label="Show again" />
          </>
        ) : (
          <>
            <p className="muted small">
              It leaves every list, the ranking and the map, and its page is no longer available.
              Its coming events are cancelled, and everybody going is told. Its members and history
              are kept, and you can show it again.
            </p>
            <RowAction
              action={hideCommunity.bind(null, community.id)}
              label="Hide community"
              variant="danger"
              confirm={`Hide ${community.name}? ${
                coming
                  ? `${coming === 1 ? 'Its 1 coming event is' : `Its ${coming} coming events are`} cancelled for good, and everybody going is told.`
                  : 'It has no coming events.'
              } You can show the community again later.`}
            />
          </>
        )}
      </section>
    </>
  );
}
