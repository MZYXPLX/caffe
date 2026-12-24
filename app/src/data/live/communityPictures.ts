// A community's own pictures on the server (20270115110000_community_pictures.sql): the photos on its
// page, its mark, and sending a new one. They are in a private bucket, so a screen gets links that are
// good for a short time. Who may see and add them is the server's to say, and it looks at the file
// itself; the screen makes a picture small, without where and when it was taken, before it comes here.
import type { TypedSupabaseClient } from '../../lib/supabase';
import type { CommunityPhoto } from '../types';
import { functionRefusal } from './payments';

const BUCKET = 'community-pictures';
/** Long enough to open a page and look through its photos. */
const PHOTO_LINK_SECONDS = 60;
/** The marks are on many screens: one link for each lasts ten minutes (../communityMarks.ts). */
const MARK_LINK_SECONDS = 600;
/** A link this close to its end is asked for again. */
const SPARE_MS = 10_000;
/** The file, and the address it was picked by. */
type Picked = { uri: string | null; bytes?: Uint8Array };
type Sent = { ok: true; path: string } | { ok: false; reason: string };

export function liveCommunityPictures() {
  const links = new Map<string, { uri: string; until: number }>();
  /** Sent, and the page was not saved: the next try does not send it again. */
  const sent = new Map<string, string>();

  /** Every path with its link. One that got none is a marked place on the screen. */
  async function linked(
    db: TypedSupabaseClient,
    paths: string[],
    seconds: number,
  ): Promise<CommunityPhoto[]> {
    const missing = paths.filter((path) => (links.get(path)?.until ?? 0) < Date.now());
    if (missing.length > 0) {
      const until = Date.now() + seconds * 1000 - SPARE_MS;
      const { data } = await db.storage
        .from(BUCKET)
        .createSignedUrls(missing, seconds)
        .catch(() => ({ data: null }));
      data?.forEach(({ path, signedUrl }) => {
        if (path && signedUrl) links.set(path, { uri: signedUrl, until });
      });
    }
    return paths.map((path) => {
      const link = links.get(path);
      return { path, uri: link && link.until > Date.now() ? link.uri : null };
    });
  }

  async function send(
    db: TypedSupabaseClient,
    communityId: string,
    kind: 'photo' | 'mark',
    { uri, bytes }: Picked,
  ): Promise<Sent> {
    const key = `${communityId} ${kind} ${uri}`;
    const before = sent.get(key);
    if (before) return { ok: true, path: before };
    if (!bytes) return { ok: false, reason: 'not_a_picture' };
    const { data, error } = await db.functions.invoke<{ path: string }>(
      `community-photo?community=${encodeURIComponent(communityId)}&kind=${kind}`,
      { body: bytes.slice().buffer, headers: { 'Content-Type': 'image/jpeg' } },
    );
    if (error || !data?.path) {
      const said = error ? await functionRefusal(error) : null;
      return { ok: false, reason: said?.reason ?? 'not_saved' };
    }
    sent.set(key, data.path);
    return { ok: true, path: data.path };
  }

  return {
    /** The page was saved or refused, so what was sent for it is used up. */
    forgetSent: () => sent.clear(),

    photosOf: async (db: TypedSupabaseClient, paths: string[]): Promise<CommunityPhoto[]> =>
      paths.length > 0 ? linked(db, paths, PHOTO_LINK_SECONDS) : [],

    send,

    /** Two requests for all of them, however many there are. */
    async marks(db: TypedSupabaseClient): Promise<Record<string, CommunityPhoto>> {
      const { data, error } = await db
        .from('communities')
        .select('id, mark')
        .not('mark', 'is', null);
      if (error) throw error;
      const own = (data ?? []).flatMap(({ id, mark }) => (mark ? [{ id, mark }] : []));
      if (own.length === 0) return {};
      const found = await linked(
        db,
        own.map(({ mark }) => mark),
        MARK_LINK_SECONDS,
      );
      return Object.fromEntries(own.map(({ id }, i) => [id, found[i]!]));
    },
  };
}

export type CommunityPictures = ReturnType<typeof liveCommunityPictures>;
