import { formatDate } from '@/lib/format';
import { PHOTO_LINK_SECONDS } from '@/lib/peopleReports';
import type { AdminSupabase } from '@/lib/supabase/server';

import { ReasonForm } from '../people-reports/ReasonForm';
import { removePicture } from './actions';

/** What team_community_pictures gives: those on the page in their order, then those the team took off. */
type Picture = {
  path: string;
  kind: 'photo' | 'mark';
  added_at: string;
  added_by: string | null;
  removed_at: string | null;
  reason: string | null;
};

const nameOf = (kind: Picture['kind']) => (kind === 'mark' ? 'Mark' : 'Photo');

/** A community's mark and photos, with the way to take one off its page. */
export async function CommunityPictures({
  supabase,
  communityId,
  name,
}: {
  supabase: AdminSupabase;
  communityId: string;
  name: string;
}) {
  const { data, error } = await supabase.rpc('team_community_pictures', {
    p_community_id: communityId,
  });
  const pictures = (data ?? []) as unknown as Picture[];
  const { data: signed } = pictures.length
    ? await supabase.storage.from('community-pictures').createSignedUrls(
        pictures.map(({ path }) => path),
        PHOTO_LINK_SECONDS,
      )
    : { data: null };
  const links = new Map((signed ?? []).map(({ path, signedUrl }) => [path, signedUrl]));

  return (
    <section className="card" aria-labelledby="pictures-title">
      <h2 id="pictures-title">Mark and photos</h2>
      <p className="muted small">
        Its organisers add these in the app. One you remove leaves the page at once, and is deleted
        for good after 30 days.
      </p>
      {error ? (
        <p className="error" role="alert">
          Could not load the pictures. Reload the page to try again.
        </p>
      ) : pictures.length === 0 ? (
        <p className="empty">There are none. People see its initials.</p>
      ) : (
        <div className="photo-row">
          {pictures.map((picture) => {
            const what = nameOf(picture.kind);
            const url = links.get(picture.path);
            return (
              <div key={picture.path}>
                {url ? (
                  // A link that lasts ten minutes, to a private file: nothing for the image service to resize.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={url} alt={`${what} of ${name}`} />
                ) : (
                  <p className="muted small">The picture did not load.</p>
                )}
                <p className="small">
                  {what}, added {formatDate(picture.added_at)} by{' '}
                  {picture.added_by ?? 'a deleted account'}
                </p>
                {picture.removed_at ? (
                  <p className="muted small">
                    Removed {formatDate(picture.removed_at)}: {picture.reason}
                  </p>
                ) : (
                  <ReasonForm
                    action={removePicture.bind(null, communityId, picture.path)}
                    label={`Remove ${what.toLowerCase()}`}
                    confirm={`Take this ${what.toLowerCase()} off the page of ${name}? Its organisers read the reason, and can add another one.`}
                    askAnswers={false}
                    hint="Its organisers read this as you write it."
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
