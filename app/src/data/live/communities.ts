// Communities and events from the server (B3, on B1's tables and functions): the tab, a community,
// an event, joining and leaving, and the one answer about showing your name. Places at events, the
// organiser's events and the café's requests are in ./eventLife (C6); announcements, editing a page
// and the community board in ./communityNews. Everything else in CommunitiesSource stays empty, and
// the screens hide what leads to it (`whole` is false). What the server does not know is null or
// left out, never made up.
import { daysBetween } from '../../lib/dates';
import type { Database } from '../../lib/database.types';
import { initials } from '../../lib/staffCopy';
import type { TypedSupabaseClient } from '../../lib/supabase';
import {
  emptyCommunities,
  managedNeedOf,
  type CommunitiesSource,
  type CommunityResult,
} from '../communityTypes';
import type {
  CommunityMark,
  CommunityRow,
  EventCard,
  EventPage,
  ManagedNeed,
  MyMembership,
  MyRsvp,
  Place,
} from '../types';
import { announcementsOf, liveCommunityNews } from './communityNews';
import { liveCommunityRequests, requestOf } from './communityRequests';
import { liveEventCheckIn } from './eventCheckIn';
import {
  buttonOf,
  eventCardOf,
  liveEventLife,
  refusal,
  type EventItem,
  type EventJson,
  type EventPageJson,
} from './eventLife';

type CommunityRecord = Pick<
  Database['public']['Tables']['communities']['Row'],
  'id' | 'name' | 'kind'
>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const markOf = (c: CommunityRecord): CommunityMark => ({
  id: c.id,
  name: c.name,
  kind: c.kind,
  initials: initials(c.name),
});

/** A place, a spot on the waitlist or a request: what a person can still give up. */
const HOLDS: string[] = ['going', 'waitlist', 'pending'] satisfies MyRsvp['status'][];

/** What the live source already has, handed over so the two files do not import each other. */
export type LiveTools = {
  client: () => TypedSupabaseClient | null;
  signedInUser: (db: TypedSupabaseClient) => Promise<string | null>;
  rows: <T>(result: { data: T[] | null; error: unknown }) => T[];
  position: () => Promise<Place | null>;
  /** Every screen that shows the person's own data reads again. */
  changed: () => void;
};

type Me = { db: TypedSupabaseClient; userId: string };

export function liveCommunities({
  client,
  signedInUser,
  rows,
  position,
  changed,
}: LiveTools): CommunitiesSource {
  async function signedIn(): Promise<Me | null> {
    const db = client();
    const userId = db && (await signedInUser(db));
    return db && userId ? { db, userId } : null;
  }

  /** Runs a write as the signed-in person. After an answer from the server the screens read again. */
  async function write<R extends CommunityResult>(
    run: (me: Me) => Promise<R>,
  ): Promise<R | { ok: false; reason: string }> {
    try {
      const me = await signedIn();
      if (!me) return { ok: false, reason: 'signed_out' };
      const result = await run(me);
      const done: CommunityResult = result;
      if (done.ok || done.reason !== 'not_saved') changed();
      return result;
    } catch {
      return { ok: false, reason: 'not_saved' };
    }
  }

  /** Confirmed events on now or still to come, soonest first; of one community or of all. */
  async function liveEvents(me: Me, now: Date, communityId?: string): Promise<EventCard[]> {
    const { data, error } = await me.db.rpc(
      'community_events',
      communityId ? { p_community_id: communityId } : {},
    );
    if (error) throw error;
    return (data as EventJson[]).map((e) => eventCardOf(e, now));
  }

  async function showsName({ db, userId }: Me): Promise<{ show: boolean; asked: boolean }> {
    const user = await db
      .from('users')
      .select('show_name, show_name_asked')
      .eq('id', userId)
      .maybeSingle();
    if (user.error) throw user.error;
    return { show: user.data?.show_name ?? false, asked: user.data?.show_name_asked ?? false };
  }

  async function membership(
    { db, userId }: Me,
    communityId: string,
    show: boolean,
  ): Promise<{ me: MyMembership; roles: { name: string; role: 'organiser' | 'cohost' }[] }> {
    const [member, roles] = await Promise.all([
      db
        .from('community_members')
        .select('community_id')
        .eq('community_id', communityId)
        .eq('user_id', userId)
        .maybeSingle(),
      db
        .from('community_roles')
        .select('user_id, role, display_name')
        .eq('community_id', communityId)
        .order('created_at', { ascending: true }),
    ]);
    if (member.error) throw member.error;
    const people = rows(roles);
    return {
      me: {
        kind: member.data ? 'member' : 'none',
        alerts: { events: false, announcements: false },
        organiser: people.some((r) => r.user_id === userId),
        showName: show,
      },
      roles: people.map((r) => ({
        name: r.display_name,
        role: r.role === 'co-host' ? 'cohost' : 'organiser',
      })),
    };
  }

  const answerName = (show: boolean) =>
    write(async ({ db, userId }) => {
      const { error } = await db
        .from('users')
        .update({ show_name: show, show_name_asked: true })
        .eq('id', userId);
      return error ? refusal(error) : { ok: true };
    });

  return {
    ...emptyCommunities,
    ...liveEventLife({ client, position, signedIn, write, changed }),
    ...liveCommunityNews({ signedIn, write }),
    ...liveCommunityRequests({ signedIn, write }),
    eventCheckIn: liveEventCheckIn(signedIn),
    whole: false,
    eventLife: true,

    async tab() {
      const me = await signedIn();
      if (!me) return null;
      const now = new Date();
      const [communities, members, events, asked] = await Promise.all([
        // With the person's own role in each, so who organises what is no request of its own.
        me.db
          .from('communities')
          .select('id, name, kind, tag, often, community_roles(user_id)')
          .eq('community_roles.user_id', me.userId)
          .order('name', { ascending: true }),
        me.db.from('community_members').select('community_id').eq('user_id', me.userId),
        liveEvents(me, now),
        me.db.rpc('my_community_request'),
      ]);
      const joined = new Set(rows(members).map((m) => m.community_id));
      const runs = new Set(
        rows(communities).flatMap((c) => (c.community_roles.length > 0 ? [c.id] : [])),
      );
      const all = rows(communities).map((c): CommunityRow => ({
        community: markOf(c),
        tag: c.tag,
        often: c.often,
        meetsAt: null,
        next: events.find((e) => e.community.id === c.id) ?? null,
        me: joined.has(c.id) ? 'member' : 'none',
      }));
      const soonest = (r: CommunityRow) => (r.next ? Date.parse(r.next.startsAt) : Infinity);
      const byNext = (a: CommunityRow, b: CommunityRow) =>
        soonest(a) === soonest(b) ? 0 : soonest(a) - soonest(b);
      return {
        week: events.filter(
          (e) =>
            daysBetween(now, new Date(e.startsAt)) < 7 &&
            (joined.has(e.community.id) ||
              runs.has(e.community.id) ||
              HOLDS.includes(e.mine.status)),
        ),
        mine: all.filter((r) => r.me === 'member' && !runs.has(r.community.id)).sort(byNext),
        discover: all.filter((r) => r.me === 'none' && !runs.has(r.community.id)),
        managed: all.filter((r) => runs.has(r.community.id)).sort(byNext),
        // The rest of the tab shows without it.
        ...(asked.error ? {} : { request: requestOf(asked.data) }),
        signedIn: true,
      };
    },

    async community(id) {
      const me = await signedIn();
      if (!me || !UUID.test(id)) return null;
      const [community, upcoming, name, announcements] = await Promise.all([
        me.db
          .from('communities')
          .select('id, name, kind, area, often, about, whatsapp, photos, member_count')
          .eq('id', id)
          .maybeSingle(),
        liveEvents(me, new Date(), id),
        showsName(me),
        announcementsOf(me.db, id),
      ]);
      if (community.error) throw community.error;
      if (!community.data) return null;
      const c = community.data;
      const { me: mine, roles } = await membership(me, id, name.show);
      return {
        community: {
          ...markOf(c),
          area: c.area,
          often: c.often,
          about: c.about,
          whatsapp: c.whatsapp,
          photos: c.photos.length,
        },
        organisers: roles,
        members: c.member_count ?? 0,
        followers: 0,
        me: mine,
        welcome: false,
        nextEvent: upcoming[0] ?? null,
        upcoming,
        meetsAt: [],
        past: [],
        announcements,
        signedIn: true,
      };
    },

    async managedNeeds(ids) {
      const me = await signedIn();
      if (!me) return null;
      const lists = await Promise.all(
        ids.map(async (id) => {
          const { data, error } = await me.db.rpc('organiser_events', { p_community_id: id });
          if (error) throw error;
          return (data ?? []) as EventItem[];
        }),
      );
      const waiting = lists.flat().filter((e) => e.state === 'requested' || e.change);
      const cafes = waiting.length
        ? rows(
            await me.db
              .from('cafes')
              .select('id, name')
              .in('id', [
                ...new Set(waiting.flatMap((e) => (e.change ?? e).cafe_id ?? [])),
              ]),
          )
        : [];
      const cafe = (id: string | null) => cafes.find((c) => c.id === id)?.name ?? 'The café';
      const needs: Record<string, ManagedNeed> = {};
      ids.forEach((id, i) => {
        const need = managedNeedOf(
          lists[i]!.map((e) => ({
            state: e.state,
            pending: e.pending,
            cafe: cafe(e.cafe_id),
            changeCafe: e.change && cafe(e.change.cafe_id),
          })),
        );
        if (need) needs[id] = need;
      });
      return needs;
    },

    async event(id): Promise<EventPage | null> {
      const me = await signedIn();
      if (!me || !UUID.test(id)) return null;
      const now = new Date();
      const [found, shownGoing, name] = await Promise.all([
        me.db.rpc('event_page', { p_event_id: id }),
        me.db.rpc('event_shown_going', { p_event_id: id }),
        showsName(me),
      ]);
      if (found.error) throw found.error;
      const event = found.data as EventPageJson | null;
      // Not available, or only once they are verified: "Verify to see where" has no screen here yet.
      if (!event || event.verify) return null;
      const card = eventCardOf(event, now);
      const { me: mine, roles } = await membership(me, event.community.id, false);
      const punchCard = await me.db
        .from('cards')
        .select('punches')
        .eq('user_id', me.userId)
        .eq('brand_id', event.cafe.brand_id)
        .maybeSingle();
      if (punchCard.error) throw punchCard.error;
      const people = rows(shownGoing);
      const shown = [
        ...people.filter((p) => p.user_id === me.userId),
        ...people.filter((p) => p.user_id !== me.userId),
      ].map((p) => ({ id: p.user_id, name: p.name, initials: initials(p.name) }));
      return {
        ...card,
        description: event.description,
        cafeDetails: {
          ...card.cafe,
          lat: event.cafe.lat,
          lon: event.cafe.lon,
          punches: punchCard.data?.punches ?? null,
        },
        walkMinutes: null,
        near: false,
        button: buttonOf(event.button),
        shown,
        hiddenGoing: Math.max(0, card.going - shown.length),
        myNameShown: name.show,
        askName: !name.asked,
        checkedIn: false,
        walkIn: false,
        attended: null,
        myAttendance: null,
        missed: false,
        next: null,
        organiser: mine.organiser,
        organisers: roles.map((r) => r.name.split(' ')[0]!),
        cancelled: event.cancelled && {
          by: event.cancelled.by ?? 'The organisers',
          at: event.cancelled.at,
          reason: event.cancelled.reason,
        },
        signedIn: true,
      };
    },

    async settings(communityId) {
      const me = await signedIn();
      if (!me || !UUID.test(communityId)) return null;
      const [community, name, events] = await Promise.all([
        me.db.from('communities').select('id, name, kind').eq('id', communityId).maybeSingle(),
        showsName(me),
        liveEvents(me, new Date(), communityId),
      ]);
      if (community.error) throw community.error;
      if (!community.data) return null;
      const { me: mine } = await membership(me, communityId, name.show);
      return {
        community: markOf(community.data),
        me: mine,
        stillGoing: events.filter((e) => e.phase === 'upcoming' && HOLDS.includes(e.mine.status)),
      };
    },

    join: (communityId) =>
      write(async ({ db, userId }) => {
        const { error } = await db
          .from('community_members')
          .insert({ community_id: communityId, user_id: userId });
        // Joined already, from another phone or a second tap.
        return error && error.code !== '23505' ? refusal(error) : { ok: true };
      }),

    leave: (communityId) =>
      write(async (me) => {
        const { data, error } = await me.db
          .from('community_members')
          .delete()
          .eq('community_id', communityId)
          .eq('user_id', me.userId)
          .select('community_id');
        if (error) return refusal(error);
        if (data.length > 0) return { ok: true };
        // No row went: they had left already, or they run it and the server keeps them.
        const { me: mine } = await membership(me, communityId, false);
        return mine.kind === 'member' ? { ok: false, reason: 'organiser' } : { ok: true };
      }),

    // One answer for every community, whichever settings it is changed from.
    setShowName: (_communityId, show) => answerName(show),
    answerNameAsk: answerName,
  };
}
