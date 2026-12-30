// Communities and events from the server (B3, on B1's tables and functions): the tab, a community,
// an event, joining, following and leaving, invite links, and the one answer about showing your name.
// Places at events, the organiser's events and the café's requests are in ./eventLife (C6);
// announcements, editing a page and the community board in ./communityNews; its photos and the marks
// in ./communityPictures. What the server does not know is null or left out, never made up.
import { isHere, walkMinutesTo } from '../../lib/cafe';
import type { Database } from '../../lib/database.types';
import { initials } from '../../lib/staffCopy';
import type { TypedSupabaseClient } from '../../lib/supabase';
import {
  emptyCommunities,
  managedNeedOf,
  type CommunitiesSource,
  type CommunityResult,
} from '../communityTypes';
import { eventsTabOf, soonestFirst } from '../eventsTab';
import type {
  CommunityMark,
  CommunityRow,
  EventCard,
  EventPage,
  LockedEvent,
  ManagedNeed,
  MyMembership,
  MyRsvp,
  Place,
} from '../types';
import { announcementsOf, liveCommunityNews } from './communityNews';
import { liveCommunityPictures } from './communityPictures';
import { liveCommunityRequests, requestOf } from './communityRequests';
import { liveEventCheckIn } from './eventCheckIn';
import {
  buttonOf,
  eventCardOf,
  knownEventOf,
  liveEventLife,
  refusal,
  type CafeJson,
  type EventItem,
  type EventJson,
  type EventPageJson,
} from './eventLife';
import { cafeOf } from './map';

type CommunityRecord = Pick<
  Database['public']['Tables']['communities']['Row'],
  'id' | 'name' | 'kind'
>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Who runs a community, inside its row. */
const ROLES = 'community_roles(user_id, role, display_name, created_at)';
type RoleRow = Pick<
  Database['public']['Tables']['community_roles']['Row'],
  'user_id' | 'role' | 'display_name' | 'created_at'
>;

/** The organisers and co-hosts, the first one first. */
const organisersOf = (roles: readonly RoleRow[]) =>
  [...roles]
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .map((r) => ({
      name: r.display_name,
      role: r.role === 'co-host' ? ('cohost' as const) : ('organiser' as const),
    }));

/** The person's own rows inside the community's: the server gives them nobody else's follow or alerts. */
const MINE = 'community_members(user_id), community_followers(user_id)';
const ALERTS = 'community_alerts(events, announcements)';
type MineRows = { community_members: readonly unknown[]; community_followers: readonly unknown[] };

const kindOf = (c: MineRows): MyMembership['kind'] =>
  c.community_members.length > 0
    ? 'member'
    : c.community_followers.length > 0
      ? 'follower'
      : 'none';

/** Where the person stands. Everything is told until they switch something off. */
const membershipOf = (
  c: MineRows & {
    community_roles: readonly { user_id: string }[];
    community_alerts: readonly MyMembership['alerts'][];
  },
  userId: string,
  showName: boolean,
): MyMembership => {
  const kind = kindOf(c);
  const on = kind !== 'none';
  const { events, announcements } = c.community_alerts[0] ?? { events: true, announcements: true };
  return {
    kind,
    alerts: { events: on && events, announcements: on && announcements },
    organiser: c.community_roles.some((r) => r.user_id === userId),
    showName,
  };
};

/** Where a community met and will meet, as far as this person may know (community_more). */
type MoreJson = {
  meets_at: (CafeJson &
    Place & { punches: number | null; rating: number | null; reviews: number })[];
  past: { id: string; title: string; starts_at: string; cafe: CafeJson; attended: number }[];
};

const markOf = (c: CommunityRecord): CommunityMark => ({
  id: c.id,
  name: c.name,
  kind: c.kind,
  initials: initials(c.name),
});

/** A place, a spot on the waitlist or a request: what a person can still give up. */
const HOLDS: string[] = ['going', 'held', 'waitlist', 'pending'] satisfies MyRsvp['status'][];

/** Why somebody who was there got no event XP; null for who did. */
const noXpOf = ({ here, organiser, staff }: EventPageJson) =>
  here!.xp > 0 ? null : organiser ? 'organiser' : staff ? 'staff' : 'daily_limit';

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

  /**
   * Confirmed events on now or still to come, soonest first; of one community or of all. For a person
   * who is not verified those of one day in the order of their communities, which says no time.
   */
  async function liveEvents(me: Me, now: Date, communityId?: string): Promise<EventCard[]> {
    const { data, error } = await me.db.rpc(
      'community_events',
      communityId ? { p_community_id: communityId } : {},
    );
    if (error) throw error;
    return (data as EventJson[]).map((e) => eventCardOf(e, now)).sort(soonestFirst);
  }

  const pictures = liveCommunityPictures();
  /** Joined from an invite on this phone, and the welcome line has not shown yet (12.5). */
  const welcomed = new Set<string>();

  async function invited(code: string): Promise<CommunityMark | null> {
    const db = client();
    if (!db) return null;
    // It answers signed out too: the link is opened before there is an account.
    const { data, error } = await db.rpc('community_by_invite', { p_code: code });
    if (error) throw error;
    return data ? markOf(data as CommunityRecord) : null;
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
    ...liveEventLife({ client, position, signedIn, write, changed, pictures }),
    ...liveCommunityNews({ signedIn, write, pictures }),
    ...liveCommunityRequests({ signedIn, write }),
    eventCheckIn: liveEventCheckIn(signedIn),
    eventLife: true,

    async tab() {
      const me = await signedIn();
      if (!me) return null;
      const now = new Date();
      const [communities, events, asked, meets] = await Promise.all([
        // With the person's own role and membership in each, so those are no requests of their own.
        me.db
          .from('communities')
          .select(`id, name, kind, tag, often, community_roles(user_id), ${MINE}`)
          .eq('community_roles.user_id', me.userId)
          .eq('community_members.user_id', me.userId)
          .order('name', { ascending: true })
          .then(rows),
        liveEvents(me, now),
        me.db.rpc('my_community_request'),
        me.db.rpc('communities_meet_at'),
      ]);
      if (meets.error) throw meets.error;
      // Empty for a person who is not verified.
      const meetsAt = (meets.data ?? {}) as Record<string, CafeJson | undefined>;
      const idsOf = (list: typeof communities) => new Set(list.map((c) => c.id));
      const mine = idsOf(communities.filter((c) => kindOf(c) !== 'none'));
      const runs = idsOf(communities.filter((c) => c.community_roles.length > 0));
      const all = communities.map((c): CommunityRow => ({
        community: markOf(c),
        tag: c.tag,
        often: c.often,
        meetsAt: meetsAt[c.id] ? cafeOf(meetsAt[c.id]!) : null,
        next: events.find((e) => e.community.id === c.id) ?? null,
        me: kindOf(c),
      }));
      const soonest = (r: CommunityRow) => (r.next ? Date.parse(r.next.startsAt) : Infinity);
      const byNext = (a: CommunityRow, b: CommunityRow) =>
        soonest(a) === soonest(b) ? 0 : soonest(a) - soonest(b);
      return {
        ...eventsTabOf(events, (id) => mine.has(id) || runs.has(id), now.getTime()),
        mine: all.filter((r) => r.me !== 'none' && !runs.has(r.community.id)).sort(byNext),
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
      const [community, upcoming, name, announcements, more, place] = await Promise.all([
        me.db
          .from('communities')
          .select(
            `id, name, kind, area, often, about, whatsapp, photos, mark, member_count, ${ROLES}, ${MINE}, ${ALERTS}`,
          )
          .eq('id', id)
          .eq('community_members.user_id', me.userId)
          .maybeSingle(),
        liveEvents(me, new Date(), id),
        showsName(me),
        announcementsOf(me.db, id),
        me.db.rpc('community_more', { p_community_id: id }),
        position(),
      ]);
      if (community.error) throw community.error;
      if (more.error) throw more.error;
      if (!community.data) return null;
      const c = community.data;
      const { meets_at: meetsAt, past } = (more.data ?? { meets_at: [], past: [] }) as MoreJson;
      return {
        community: {
          ...markOf(c),
          area: c.area,
          often: c.often,
          about: c.about,
          whatsapp: c.whatsapp,
          photos: await pictures.photosOf(me.db, c.photos),
          mark: c.mark !== null,
        },
        organisers: organisersOf(c.community_roles),
        members: c.member_count ?? 0,
        me: membershipOf(c, me.userId, name.show),
        welcome: welcomed.has(id),
        nextEvent: upcoming[0] ?? null,
        upcoming,
        meetsAt: meetsAt.map(({ lat, lon, punches, rating, reviews, ...cafe }) => ({
          cafe: { ...cafeOf(cafe), lat, lon, punches, rating, reviews },
          walkMinutes: place ? walkMinutesTo(place, { lat, lon }) : null,
        })),
        past: past.map((e) => ({
          id: e.id,
          title: e.title,
          startsAt: e.starts_at,
          cafe: cafeOf(e.cafe),
          attended: e.attended,
        })),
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
      // The events have their own café by name; one that is asked for a change only by its id.
      const unnamed = lists
        .flat()
        .flatMap((e) => [
          ...(e.change?.cafe_id ? [e.change.cafe_id] : []),
          ...(!e.cafe && e.cafe_id ? [e.cafe_id] : []),
        ]);
      const cafes =
        unnamed.length > 0
          ? await me.db
              .from('cafes')
              .select('id, name')
              .in('id', [...new Set(unnamed)])
              .then(rows)
          : [];
      const cafe = (id: string | null) => cafes.find((c) => c.id === id)?.name ?? 'The café';
      const needs: Record<string, ManagedNeed> = {};
      ids.forEach((id, i) => {
        const need = managedNeedOf(
          lists[i]!.map((e) => ({
            state: e.state,
            pending: e.pending,
            cafe: e.cafe?.name ?? cafe(e.cafe_id),
            changeCafe: e.change && cafe(e.change.cafe_id),
          })),
        );
        if (need) needs[id] = need;
      });
      return needs;
    },

    async event(id): Promise<EventPage | LockedEvent | null> {
      const db = client();
      if (!db || !UUID.test(id)) return null;
      const userId = await signedInUser(db);
      // The whole screen in one request. It answers signed out too: a shared link.
      const [{ data, error }, place] = await Promise.all([
        db.rpc('event_page', { p_event_id: id }),
        // For Check in at the café, and how far it is from elsewhere. Nothing is asked signed out.
        userId ? position() : null,
      ]);
      if (error) throw error;
      const event = data as EventPageJson | null;
      if (!event) return null;
      if (event.verify) {
        return { locked: true, card: eventCardOf(event, new Date()), signedIn: userId !== null };
      }
      const me = { userId };
      const now = new Date();
      const card = knownEventOf(event, now);
      const over = card.phase === 'over';
      // Whoever runs it takes no place, and has "Manage this event" there.
      const button = event.organiser ? null : buttonOf(event.button);
      const shown = [
        ...event.shown.filter((p) => p.user_id === me.userId),
        ...event.shown.filter((p) => p.user_id !== me.userId),
      ].map((p) => ({ id: p.user_id, name: p.name, initials: initials(p.name) }));
      return {
        ...card,
        description: event.description,
        cafeDetails: {
          ...card.cafe,
          lat: event.cafe.lat,
          lon: event.cafe.lon,
          punches: event.cafe.punches,
        },
        walkMinutes: place ? walkMinutesTo(place, event.cafe) : null,
        near: isHere(place, event.cafe),
        button,
        shown,
        hiddenGoing: Math.max(0, card.going - shown.length),
        myNameShown: event.show_name.show,
        askName: !event.show_name.asked,
        checkedIn: Boolean(event.here) && card.phase !== 'cancelled',
        // Nobody was scanned: an event from before scans counted, or one the café did not scan at.
        attended: event.attended || null,
        myAttendance: over && event.here ? { xp: event.here.xp, noXp: noXpOf(event) } : null,
        missed: over && !event.here && card.mine.status === 'going',
        next: event.next ? eventCardOf(event.next, now) : null,
        organiser: event.organiser,
        organisers: event.organisers.map((r) => r.name.split(' ')[0]!),
        cancelled: event.cancelled && {
          ...event.cancelled,
          by: event.cancelled.by ?? 'The organisers',
        },
        signedIn: true,
      };
    },

    async reportTarget(kind, id) {
      const me = await signedIn();
      if (!me || !UUID.test(id)) return null;
      if (kind === 'community') {
        const { data, error } = await me.db
          .from('communities')
          .select('id, name')
          .eq('id', id)
          .maybeSingle();
        if (error) throw error;
        return data && { kind, id, name: data.name, community: data.name };
      }
      const { data, error } = await me.db.rpc('event_page', { p_event_id: id });
      if (error) throw error;
      const event = data as EventPageJson | null;
      if (!event) return null;
      const card = eventCardOf(event, new Date());
      return { kind, id, name: card.title, community: card.community.name };
    },

    // Nothing on a screen changes with it, so nothing is read again.
    async report({ kind, id }, reason, note) {
      try {
        const me = await signedIn();
        if (!me) return { ok: false, reason: 'signed_out' };
        const said = { p_reason: reason, p_note: note };
        const { error } =
          kind === 'event'
            ? await me.db.rpc('report_event', { p_event_id: id, ...said })
            : await me.db.rpc('report_community', { p_community_id: id, ...said });
        return error ? refusal(error) : { ok: true };
      } catch {
        return { ok: false, reason: 'not_saved' };
      }
    },

    async settings(communityId) {
      const me = await signedIn();
      if (!me || !UUID.test(communityId)) return null;
      const [community, name, events] = await Promise.all([
        me.db
          .from('communities')
          .select(`id, name, kind, community_roles(user_id), ${MINE}, ${ALERTS}`)
          .eq('id', communityId)
          .eq('community_members.user_id', me.userId)
          .maybeSingle(),
        showsName(me),
        liveEvents(me, new Date(), communityId),
      ]);
      if (community.error) throw community.error;
      if (!community.data) return null;
      return {
        community: markOf(community.data),
        me: membershipOf(community.data, me.userId, name.show),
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

    follow: (communityId) =>
      write(async ({ db }) => {
        const { error } = await db.rpc('follow_community', { p_community_id: communityId });
        return error ? refusal(error) : { ok: true };
      }),

    leave: (communityId) =>
      write(async ({ db }) => {
        const { error } = await db.rpc('leave_community', { p_community_id: communityId });
        return error ? refusal(error) : { ok: true };
      }),

    setAlerts: (communityId, { events, announcements }) =>
      write(async ({ db }) => {
        const { error } = await db.rpc('set_community_alerts', {
          p_community_id: communityId,
          p_events: events,
          p_announcements: announcements,
        });
        return error ? refusal(error) : { ok: true };
      }),

    setShowName: answerName,
    answerNameAsk: answerName,

    async marks() {
      const me = await signedIn();
      return me && pictures.marks(me.db);
    },

    invite: invited,

    joinFromInvite: (code) =>
      write(async ({ db, userId }) => {
        const community = await invited(code);
        if (!community) return { ok: false, reason: 'not_found' };
        const { error } = await db
          .from('community_members')
          .insert({ community_id: community.id, user_id: userId });
        if (error && error.code !== '23505') return refusal(error);
        // In it already: they are not welcomed as if they were new.
        if (!error) welcomed.add(community.id);
        return { ok: true, communityId: community.id };
      }),

    // The page on screen keeps the line; the next read has none.
    welcomeShown: async (communityId) => void welcomed.delete(communityId),
  };
}
