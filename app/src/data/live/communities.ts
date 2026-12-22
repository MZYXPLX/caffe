// Communities and events from the server (B3, on B1's tables and functions): the tab, a community,
// an event, joining and leaving, Going and Cancel, and the one answer about showing your name.
// Everything else in CommunitiesSource stays empty, and the screens hide what leads to it
// (`whole` is false). What the server does not know is null or left out, never made up.
import { daysBetween } from '../../lib/dates';
import type { Database } from '../../lib/database.types';
import { initials } from '../../lib/staffCopy';
import type { TypedSupabaseClient } from '../../lib/supabase';
import { emptyCommunities, type CommunitiesSource, type CommunityResult } from '../communityTypes';
import type {
  CommunityMark,
  CommunityRow,
  EventButtonState,
  EventCard,
  EventPage,
  EventPhase,
  MyMembership,
} from '../types';
import { cafeOf, placeOf, type CafeRow } from './map';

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
>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVENT_COLUMNS =
  'id, community_id, cafe_id, title, description, starts_at, ends_at, capacity, status, going_count, places_left';
const CAFE_COLUMNS = 'id, name, area, city, brand_id';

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
  going: boolean,
  now: Date,
): EventCard {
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
    // The server has no approval and no perks yet: every event is open to all.
    audience: 'open',
    perk: 'none',
    phase: phaseOf(event, now),
    mine: { status: going ? 'going' : 'none' },
  };
}

/** The button before the start. A full event is `joinWaitlist`, which the page draws as full. */
export function buttonOf(card: EventCard): EventButtonState | null {
  if (card.phase === 'cancelled') return { kind: 'cancelled' };
  if (card.phase !== 'upcoming') return null;
  if (card.mine.status === 'going') return { kind: 'youAreGoing' };
  return card.placesLeft > 0
    ? { kind: 'going', placesLeft: card.placesLeft }
    : { kind: 'joinWaitlist' };
}

/** The server's refusals (rsvp_going, rsvp_cancel) by SQLSTATE. */
const REFUSALS: Record<string, string> = {
  '42501': 'signed_out',
  P0002: 'not_found',
  CF011: 'not_open',
  CF012: 'started',
  CF013: 'full',
  CF014: 'not_going',
};

const refusal = (error: { code?: string }) =>
  ({ ok: false, reason: REFUSALS[error.code ?? ''] ?? 'not_saved' }) as const;

/** What the live source already has, handed over so the two files do not import each other. */
export type LiveTools = {
  client: () => TypedSupabaseClient | null;
  signedInUser: (db: TypedSupabaseClient) => Promise<string | null>;
  rows: <T>(result: { data: T[] | null; error: unknown }) => T[];
  /** Every screen that shows the person's own data reads again. */
  changed: () => void;
};

type Me = { db: TypedSupabaseClient; userId: string };

export function liveCommunities({
  client,
  signedInUser,
  rows,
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

  /** The events as cards, in their order. One at a café that is not live is left out. */
  async function cards({ db, userId }: Me, events: EventRecord[], now: Date): Promise<EventCard[]> {
    if (events.length === 0) return [];
    const [communities, cafes, mine] = await Promise.all([
      db
        .from('communities')
        .select('id, name, kind')
        .in('id', [...new Set(events.map((e) => e.community_id))]),
      db
        .from('cafes')
        .select(CAFE_COLUMNS)
        .in('id', [...new Set(events.map((e) => e.cafe_id))]),
      db.from('event_rsvps').select('event_id').eq('user_id', userId).eq('status', 'going'),
    ]);
    const communityById = new Map(rows(communities).map((c) => [c.id, c]));
    const cafeById = new Map(rows(cafes).map((c) => [c.id, c]));
    const going = new Set(rows(mine).map((r) => r.event_id));
    return events.flatMap((e) => {
      const community = communityById.get(e.community_id);
      const cafe = cafeById.get(e.cafe_id);
      return community && cafe ? [eventCardOf(e, community, cafe, going.has(e.id), now)] : [];
    });
  }

  /** Confirmed events on now or still to come, soonest first; of one community or of all. */
  async function liveEvents(me: Me, now: Date, communityId?: string): Promise<EventCard[]> {
    let query = me.db
      .from('events')
      .select(EVENT_COLUMNS)
      .eq('status', 'confirmed')
      .gt('ends_at', now.toISOString());
    if (communityId) query = query.eq('community_id', communityId);
    return cards(me, rows(await query.order('starts_at', { ascending: true })), now);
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
    whole: false,

    async tab() {
      const me = await signedIn();
      if (!me) return null;
      const now = new Date();
      const [communities, members, events] = await Promise.all([
        me.db.from('communities').select('id, name, kind, tag, often').order('name', {
          ascending: true,
        }),
        me.db.from('community_members').select('community_id').eq('user_id', me.userId),
        liveEvents(me, now),
      ]);
      const joined = new Set(rows(members).map((m) => m.community_id));
      const all = rows(communities).map((c): CommunityRow => ({
        community: markOf(c),
        tag: c.tag,
        often: c.often,
        meetsAt: null,
        next: events.find((e) => e.community.id === c.id) ?? null,
        me: joined.has(c.id) ? 'member' : 'none',
      }));
      const soonest = (r: CommunityRow) => (r.next ? Date.parse(r.next.startsAt) : Infinity);
      const mine = all.filter((r) => r.me === 'member');
      mine.sort((a, b) => (soonest(a) === soonest(b) ? 0 : soonest(a) - soonest(b)));
      return {
        week: events.filter(
          (e) =>
            daysBetween(now, new Date(e.startsAt)) < 7 &&
            (joined.has(e.community.id) || e.mine.status === 'going'),
        ),
        mine,
        discover: all.filter((r) => r.me === 'none'),
        signedIn: true,
      };
    },

    async community(id) {
      const me = await signedIn();
      if (!me || !UUID.test(id)) return null;
      const [community, upcoming, name] = await Promise.all([
        me.db
          .from('communities')
          .select('id, name, kind, area, often, about, whatsapp, photos, member_count')
          .eq('id', id)
          .maybeSingle(),
        liveEvents(me, new Date(), id),
        showsName(me),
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
        announcements: [],
        signedIn: true,
      };
    },

    async event(id): Promise<EventPage | null> {
      const me = await signedIn();
      if (!me || !UUID.test(id)) return null;
      const now = new Date();
      const found = await me.db.from('events').select(EVENT_COLUMNS).eq('id', id).maybeSingle();
      if (found.error) throw found.error;
      if (!found.data) return null;
      const event = found.data;
      const [[card], cafe, shownGoing, name, { me: mine, roles }] = await Promise.all([
        cards(me, [event], now),
        me.db
          .from('cafes')
          .select(`${CAFE_COLUMNS}, location`)
          .eq('id', event.cafe_id)
          .maybeSingle(),
        me.db.rpc('event_shown_going', { p_event_id: id }),
        showsName(me),
        membership(me, event.community_id, false),
      ]);
      if (cafe.error) throw cafe.error;
      const place = cafe.data && placeOf(cafe.data.location);
      if (!card || !cafe.data || !place) return null;
      const punchCard = await me.db
        .from('cards')
        .select('punches')
        .eq('user_id', me.userId)
        .eq('brand_id', cafe.data.brand_id)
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
        cafeDetails: { ...card.cafe, ...place, punches: punchCard.data?.punches ?? null },
        walkMinutes: null,
        near: false,
        button: buttonOf(card),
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
        cancelled: null,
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
        stillGoing: events.filter((e) => e.phase === 'upcoming' && e.mine.status === 'going'),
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

    rsvp: (eventId) =>
      write(async ({ db }) => {
        const { error } = await db.rpc('rsvp_going', { p_event_id: eventId });
        return error ? refusal(error) : { ok: true, status: 'going', position: null };
      }),

    cancelRsvp: (eventId) =>
      write(async ({ db }) => {
        const { error } = await db.rpc('rsvp_cancel', { p_event_id: eventId });
        return error ? refusal(error) : { ok: true };
      }),
  };
}
