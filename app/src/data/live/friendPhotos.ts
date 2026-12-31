// Links to the approved profile pictures of friends, which their server answers give as paths. A link works for a minute.
import type { TypedSupabaseClient } from '../../lib/supabase';
import type { FriendTag } from '../types/friends';

export type PhotoOf = (path: string | null) => string | null;

/** A row about somebody, as the server gives it. `picture` is a path in verification-pictures. */
export type TagJson = { id: string; name: string; initials: string; picture?: string | null };

const PICTURES = 'verification-pictures';
const LINK_SECONDS = 60;
/** A link is used again while it has this long left, so a list read twice does not load twice. */
const SPARE_MS = 10_000;

export const tagOf = ({ id, name, initials, picture }: TagJson, photoOf: PhotoOf): FriendTag => ({
  id,
  name,
  initials,
  photo: photoOf(picture ?? null),
});

/** The pictures of these people. One that got no link shows the initials. */
export function friendPhotos() {
  const links = new Map<string, { uri: string; until: number }>();
  return async (
    db: TypedSupabaseClient,
    people: (Omit<TagJson, 'id'> | null | undefined)[],
  ): Promise<PhotoOf> => {
    const paths = [...new Set(people.flatMap((p) => p?.picture ?? []))];
    const missing = paths.filter((path) => (links.get(path)?.until ?? 0) < Date.now());
    if (missing.length > 0) {
      const until = Date.now() + LINK_SECONDS * 1000 - SPARE_MS;
      const { data } = await db.storage
        .from(PICTURES)
        .createSignedUrls(missing, LINK_SECONDS)
        .catch(() => ({ data: null }));
      data?.forEach(({ path, signedUrl }) => {
        if (path && signedUrl) links.set(path, { uri: signedUrl, until });
      });
    }
    return (path) => (path ? (links.get(path)?.uri ?? null) : null);
  };
}
