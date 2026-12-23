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
  EventAudience,
  EventCard,
  EventPage,
  EventPhase,
  KnownEvent,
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
  liveEventLife,
  myRsvpOf,
  myRsvps,
  perkOf,
  refusal,
  type EventItem,
  type ButtonJson,
} from './eventLife';
import { CAFE_COLUMNS, cafeOf, placeOf, type CafeRow } from './map';

type Tables = Database['public']['Tables'];
type CommunityRecord = Pick<Tables['communities']['Row'], 'id' | 'name' | 'kind'>;
export type EventRecord = Pick<
  Tables['events']['Row'],
  | 'id'
  | 'community_id'
  | 'cafe_id'
  | 'title'
  | 'description'
  | 'starts_at'
  | 'ends_at'
  | 'capacity'
  | 'status'
  | 'going_count'
  | 'places_left'
  | 'perk'
  | 'audience'
>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVENT_COLUMNS =
  'id, community_id, cafe_id, title, description, starts_at, ends_at, capacity, status, going_count, places_left, perk, audience';
/** An event with its community and café inside it: nothing waits for the events to ask for those. */
const EVENT_WITH_BOTH =
  `${EVENT_COLUMNS}, communities(id, name, kind), cafes(${CAFE_COLUMNS})` as const;
/** Who runs a community, inside its row. */
const ROLES = 'community_roles(user_id, role, display_name, created_at)';
type RoleRow = Pick<
  Tables['community_roles']['Row'],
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

/** Where the person stands, from the community's row with their own membership inside it. */
const membershipOf = (
  c: { community_roles: readonly { user_id: string }[]; community_members: readonly unknown[] },
  userId: string,
  showName: boolean,
): MyMembership => ({
  kind: c.community_members.length > 0 ? 'member' : 'none',
  alerts: { events: false, announcements: false },
  organiser: c.community_roles.some((r) => r.user_id === userId),
  showName,
});

const markOf = (c: CommunityRecord): CommunityMark => ({
  id: c.id,
  name: c.name,
  kind: c.kind,
  initials: initials(c.name),
});

/** On now from the start itself: the server takes Going and Cancel until then. */
export function phaseOf(
  event: Pick<EventRecord, 'status' | 'starts_at' | 'ends_at'>,
  now: Date,
): EventPhase {
  if (event.status === 'cancelled') return 'cancelled';
  if (event.status === 'done' || Date.parse(event.ends_at) <= now.getTime()) return 'over';
  return Date.parse(event.starts_at) <= now.getTime() ? 'now' : 'upcoming';
}

export function eventCardOf(
  event: EventRecord,
  community: CommunityRecord,
  cafe: CafeRow,
  mine: MyRsvp,
  now: Date,
): KnownEvent {
  const count = event.going_count ?? 0;
  return {
    id: event.id,
    title: event.title,
    community: markOf(community),
    cafe: cafeOf(cafe),
    startsAt: event.starts_at,
    endsAt: event.ends_at,
    going: count,
    capacity: event.capacity,
    placesLeft: event.places_left ?? Math.max(0, event.capacity - count),
    audience: event.audience as EventAudience,
    perk: perkOf(event.perk),
    phase: phaseOf(event, now),
    mine,
  };
}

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
    let query = me.db
      .from('events')
      .select(EVENT_WITH_BOTH)
      .eq('status', 'confirmed')
      .gt('ends_at', now.toISOString());
    if (communityId) query = query.eq('community_id', communityId);
    const [events, mine] = await Promise.all([
      query.order('starts_at', { ascending: true }),
      myRsvps(me.db),
    ]);
    // A café that is not live is not given: its event is left out.
    return rows(events).flatMap((e) =>
      e.communities && e.cafes
        ? [eventCardOf(e, e.communities, e.cafes, mine.get(e.id) ?? { status: 'none' }, now)]
        : [],
    );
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
    ...liveEventLife({ client, position, signedIn, write, changed }),
    ...liveCommunityNews({ signedIn, write }),
    ...liveCommunityRequests({ signedIn, write }),
    eventCheckIn: liveEventCheckIn(signedIn, eventCardOf),
    whole: false,
    eventLife: true,

    async tab() {
      const me = await signedIn();
      if (!me) return null;
      const now = new Date();
      const [communities, events, asked] = await Promise.all([
        // With the person's own role and membership in each, so those are no requests of their own.
        me.db
          .from('communities')
          .select(
            'id, name, kind, tag, often, community_roles(user_id), community_members(user_id)',
          )
          .eq('community_roles.user_id', me.userId)
          .eq('community_members.user_id', me.userId)
          .order('name', { ascending: true })
          .then(rows),
        liveEvents(me, now),
        me.db.rpc('my_community_request'),
      ]);
      const idsOf = (list: typeof communities) => new Set(list.map((c) => c.id));
      const joined = idsOf(communities.filter((c) => c.community_members.length > 0));
      const runs = idsOf(communities.filter((c) => c.community_roles.length > 0));
      const all = communities.map((c): CommunityRow => ({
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
          .select(
            `id, name, kind, area, often, about, whatsapp, photos, member_count, ${ROLES}, community_members(user_id)`,
          )
          .eq('id', id)
          .eq('community_members.user_id', me.userId)
          .maybeSingle(),
        liveEvents(me, new Date(), id),
        showsName(me),
        announcementsOf(me.db, id),
      ]);
      if (community.error) throw community.error;
      if (!community.data) return null;
      const c = community.data;
      return {
        community: {
          ...markOf(c),
          area: c.area,
          often: c.often,
          about: c.about,
          whatsapp: c.whatsapp,
          photos: c.photos.length,
        },
        organisers: organisersOf(c.community_roles),
        members: c.member_count ?? 0,
        followers: 0,
        me: membershipOf(c, me.userId, name.show),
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
      const [cafes, ...lists] = await Promise.all([
        me.db.from('cafes').select('id, name').then(rows),
        ...ids.map(async (id) => {
          const { data, error } = await me.db.rpc('organiser_events', { p_community_id: id });
          if (error) throw error;
          return (data ?? []) as EventItem[];
        }),
      ]);
      const cafe = (id: string) => cafes.find((c) => c.id === id)?.name ?? 'The café';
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
      const [found, answer, shownGoing, name] = await Promise.all([
        me.db
          .from('events')
          .select(
            `${EVENT_COLUMNS}, communities(id, name, kind, ${ROLES}), cafes(${CAFE_COLUMNS}, location, brands(cards(punches)))`,
          )
          .eq('id', id)
          .eq('cafes.brands.cards.user_id', me.userId)
          .maybeSingle(),
        me.db.rpc('event_button', { p_event_id: id }),
        me.db.rpc('event_shown_going', { p_event_id: id }),
        showsName(me),
      ]);
      if (found.error) throw found.error;
      if (answer.error) throw answer.error;
      const event = found.data;
      const state = answer.data as ButtonJson | null;
      if (!event || !state) return null;
      const { communities: community, cafes: cafe } = event;
      const place = cafe && placeOf(cafe.location);
      if (!community || !cafe || !place) return null;
      const card = eventCardOf(event, community, cafe, myRsvpOf(state.mine), now);
      const roles = community.community_roles;
      const people = rows(shownGoing);
      const shown = [
        ...people.filter((p) => p.user_id === me.userId),
        ...people.filter((p) => p.user_id !== me.userId),
      ].map((p) => ({ id: p.user_id, name: p.name, initials: initials(p.name) }));
      return {
        ...card,
        description: event.description,
        cafeDetails: { ...card.cafe, ...place, punches: cafe.brands?.cards[0]?.punches ?? null },
        walkMinutes: null,
        near: false,
        button: buttonOf(state.button),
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
        organiser: roles.some((r) => r.user_id === me.userId),
        organisers: organisersOf(roles).map((r) => r.name.split(' ')[0]!),
        cancelled: state.cancelled && {
          by: state.cancelled.by ?? 'The organisers',
          at: state.cancelled.at,
          reason: state.cancelled.reason,
        },
        signedIn: true,
      };
    },

    async settings(communityId) {
      const me = await signedIn();
      if (!me || !UUID.test(communityId)) return null;
      const [community, name, events] = await Promise.all([
        me.db
          .from('communities')
          .select('id, name, kind, community_roles(user_id), community_members(user_id)')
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
        const left = await me.db
          .from('community_members')
          .select('community_id')
          .eq('community_id', communityId)
          .eq('user_id', me.userId)
          .maybeSingle();
        if (left.error) throw left.error;
        return left.data ? { ok: false, reason: 'organiser' } : { ok: true };
      }),

    // One answer for every community, whichever settings it is changed from.
    setShowName: (_communityId, show) => answerName(show),
    answerNameAsk: answerName,
  };
}
