// Links to the photos of friends, which their server answers give as paths. A link works for a minute.
import type { TypedSupabaseClient } from '../../lib/supabase';
import type { CodePerson, FriendTag } from '../types/friends';

export type PhotoOf = (path: string | null) => string | null;

const PHOTOS = 'person-photos';
const LINK_SECONDS = 60;
/** A link is used again while it has this long left, so a list read twice does not load twice. */
const SPARE_MS = 10_000;

export const tagOf = ({ id, name, initials, photo }: FriendTag, photoOf: PhotoOf): FriendTag => ({
  id,
  name,
  initials,
  photo: photoOf(photo),
});

/** The photos of these people. One that got no link shows the initials. */
export function friendPhotos() {
  const links = new Map<string, { uri: string; until: number }>();
  return async (
    db: TypedSupabaseClient,
    people: (CodePerson | null | undefined)[],
  ): Promise<PhotoOf> => {
    const paths = [...new Set(people.flatMap((p) => p?.photo ?? []))];
    const missing = paths.filter((path) => (links.get(path)?.until ?? 0) < Date.now());
    if (missing.length > 0) {
      const until = Date.now() + LINK_SECONDS * 1000 - SPARE_MS;
      const { data } = await db.storage
        .from(PHOTOS)
        .createSignedUrls(missing, LINK_SECONDS)
        .catch(() => ({ data: null }));
      data?.forEach(({ path, signedUrl }) => {
        if (path && signedUrl) links.set(path, { uri: signedUrl, until });
      });
    }
    return (path) => (path ? (links.get(path)?.uri ?? null) : null);
  };
}
