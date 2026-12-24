// What organisers write and the community board, from the server (C6,
// 20261223140000_community_news_board.sql): a page's announcements, posting and deleting one, what an
// organiser changes on their page, and the communities by attendance (11.2). The rules, one
// announcement a day among them, are the server's.
import type { TypedSupabaseClient } from '../../lib/supabase';
import type { CommunitiesSource } from '../communityTypes';
import type { Announcement } from '../types';
import type { CommunityPictures } from './communityPictures';
import { refusal, type EventLifeTools } from './eventLife';
import { CITY, communityBoardOf, type CommunityBoardJson } from './leaderboard';

type AnnouncementJson = {
  id: string;
  author: string;
  role: 'organiser' | 'co-host';
  at: string;
  /** Null, with `verify`, for a person who is not verified, when it says where an event is. */
  text: string | null;
  event_id: string | null;
};

/** A page's announcements, newest first (12.3). Throws when the read fails. */
export async function announcementsOf(
  db: TypedSupabaseClient,
  communityId: string,
): Promise<Announcement[]> {
  const { data, error } = await db.rpc('community_announcements', { p_community_id: communityId });
  if (error) throw error;
  return (data as AnnouncementJson[]).map((a) => ({
    id: a.id,
    author: a.author,
    role: a.role === 'co-host' ? 'cohost' : 'organiser',
    at: a.at,
    text: a.text ?? '',
    eventId: a.event_id,
    ...(a.text === null ? { needsVerification: true } : {}),
  }));
}

export function liveCommunityNews({
  signedIn,
  write,
  pictures,
}: Pick<EventLifeTools, 'signedIn' | 'write'> & { pictures: CommunityPictures }): Pick<
  CommunitiesSource,
  'announce' | 'deleteAnnouncement' | 'editPage' | 'board'
> {
  return {
    announce: (communityId, text, eventId) =>
      write(async ({ db }) => {
        const { data, error } = await db.rpc('post_announcement', {
          p_community_id: communityId,
          p_text: text,
          p_event_id: eventId ?? undefined,
        });
        if (error) return refusal(error);
        return { ok: true, ...(data as { id: string; members: number; followers: number }) };
      }),

    deleteAnnouncement: (id) =>
      write(async ({ db }) => {
        const { error } = await db.rpc('delete_announcement', { p_announcement_id: id });
        // Not there: off the page already, by another organiser or a tap whose answer was lost.
        return error && error.code !== 'P0002' ? refusal(error) : { ok: true };
      }),

    // The pictures go first; the page then changes at once, words and pictures together, or not at all.
    editPage: (communityId, { kind, about, whatsapp, photos, had, mark }) =>
      write(async ({ db }) => {
        const paths: string[] = [];
        for (const photo of photos ?? []) {
          const sent = photo.path ? null : await pictures.send(db, communityId, 'photo', photo);
          if (sent && !sent.ok) return sent;
          paths.push(photo.path ?? sent!.path);
        }
        const newMark = mark ? await pictures.send(db, communityId, 'mark', mark) : null;
        if (newMark && !newMark.ok) return newMark;
        const { error } = await db.rpc('save_community_page', {
          p_community_id: communityId,
          // What is left out stays as it is; an empty link or mark takes it away.
          p_kind: kind,
          p_about: about,
          p_whatsapp: whatsapp === null ? '' : whatsapp,
          ...(photos ? { p_photos: paths, p_had: had } : {}),
          p_mark: mark === null ? '' : newMark?.path,
        });
        const done = error ? refusal(error) : ({ ok: true } as const);
        if (done.ok || done.reason !== 'not_saved') pictures.forgetSent();
        return done;
      }),

    async board(season) {
      const me = await signedIn();
      if (!me) return null;
      const { data, error } = await me.db.rpc('community_board', {
        p_city: CITY,
        p_season: season,
      });
      if (error) throw error;
      return communityBoardOf(data as CommunityBoardJson | null, season, new Date());
    },
  };
}
