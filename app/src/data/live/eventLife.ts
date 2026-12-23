// The life of an event on the server (C6, 20261223100000_event_life.sql): where the person stands
// with an event, the organiser's tools for their events, and the host café's requests. The rules
// are the server's; this only calls it and puts its answers in the screens' types. Invite links are
// not on the server: null. The perk goes with the counter's answer; the
// owner's own phone sets it through ./owner.
import type { CafeHours } from '../../lib/eventHours';
import type { Database } from '../../lib/database.types';
import { initials } from '../../lib/staffCopy';
import type { TypedSupabaseClient } from '../../lib/supabase';
import type { CommunitiesSource, CommunityResult } from '../communityTypes';
import type {
  Cafe,
  CommunityMark,
  EventAudience,
  EventButtonState,
  EventCard,
  EventPerk,
  EventPhase,
  KnownEvent,
  EventRequest,
  JoinRequest,
  MyRsvp,
  NextEvent,
  OrganiserEvent,
  Place,
} from '../types';
import { cafeOf, type CafeRow } from './map';
import { mapCafeOf, type ExploreRow } from './explore';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The server's refusals by SQLSTATE, for one that does not say its own word in `details`. */
const REFUSALS: Record<string, string> = {
  '42501': 'signed_out',
  P0002: 'not_found',
  CF003: 'shift_ended',
  CF011: 'not_open',
  CF012: 'started',
  CF013: 'full',
  CF014: 'not_going',
};

/** The codes a refusal of ours comes with; any other failure did not get there. */
const OURS = /^(42501|P0002|22023|CF\d\d\d)$/;

/** Why the server said no, in the word the screens know. */
export function refusal(error: { code?: string; details?: string | null }) {
  const code = error.code ?? '';
  const word = OURS.test(code) && /^[a-z_]+$/.test(error.details ?? '') ? error.details : null;
  return { ok: false, reason: word ?? REFUSALS[code] ?? 'not_saved' } as const;
}

// ---------------------------------------------------------------------------------------------
// Where the person stands

type MineJson = { status: string; position?: number | null };

export const myRsvpOf = ({ status, position }: MineJson): MyRsvp =>
  status === 'waitlist'
    ? { status, position: position ?? 1 }
    : status === 'going' || status === 'pending' || status === 'declined' || status === 'closed'
      ? { status }
      : { status: 'none' };

/** The kinds this app can draw. "Verify to see where" and walk-ins have no screen here yet. */
const BUTTONS: string[] = [
  'going',
  'youAreGoing',
  'joinWaitlist',
  'onWaitlist',
  'request',
  'requestSent',
  'cancelled',
] satisfies EventButtonState['kind'][];

type ButtonJson = { kind: string; places_left?: number; position?: number };

export function buttonOf(button: ButtonJson | null): EventButtonState | null {
  if (!button || !BUTTONS.includes(button.kind)) return null;
  if (button.kind === 'going') return { kind: 'going', placesLeft: button.places_left ?? 0 };
  if (button.kind === 'onWaitlist') return { kind: 'onWaitlist', position: button.position ?? 1 };
  return { kind: button.kind as 'youAreGoing' };
}

/** What the host café gives at an event. A perk this app does not know is none. */
export const perkOf = (perk: string | null | undefined): EventPerk =>
  perk === 'double_punch' ? perk : 'none';

/** Until the screens say approval apart, an open event with approval shows as it did before. */
const audienceOf = (audience: EventAudience, approval?: boolean): EventAudience =>
  audience === 'open' && approval ? 'adults' : audience;

/**
 * An event as community_events, event_page, my_events and event_check_in give it
 * (docs/contracts/events-access.md). For a person who is not verified `verify` is true and only the
 * first block is there: never where it is, and the day without a time.
 */
export type EventJson = {
  id: string;
  title: string;
  verify: boolean;
  status: 'confirmed' | 'cancelled' | 'done';
  community: { id: string; name: string; kind: string };
  day: string;
  area: string;
  mine: MineJson;
} & Partial<PlaceJson>;
type PlaceJson = {
  starts_at: string;
  ends_at: string;
  cafe: CafeJson;
  going: number;
  capacity: number;
  places_left: number;
  audience: EventAudience;
  approval: boolean;
  perk: string;
};
/** For a verified person. */
export type KnownJson = EventJson & PlaceJson;
type CafeJson = CafeRow & { short_name: string };

/** What event_page has beside an event in full. Locked, it has no more than EventJson and a button. */
type PageJson = {
  cafe: { address: string | null; lat: number; lon: number; punches: number | null };
  description: string;
  button: ButtonJson | null;
  cancelled: { by: string | null; at: string; reason: string | null } | null;
  organisers: { name: string; role: string }[];
  organiser: boolean;
  shown: { user_id: string; name: string }[];
  show_name: { show: boolean; asked: boolean };
};
export type EventPageJson = KnownJson & PageJson;

/** On now from the start itself: the server takes Going and Cancel until then. */
export function phaseOf(
  event: { status: string; starts_at: string; ends_at: string },
  now: Date,
): EventPhase {
  if (event.status === 'cancelled') return 'cancelled';
  if (event.status === 'done' || Date.parse(event.ends_at) <= now.getTime()) return 'over';
  return Date.parse(event.starts_at) <= now.getTime() ? 'now' : 'upcoming';
}

const isKnown = (event: EventJson): event is KnownJson => !event.verify && event.cafe !== undefined;

const sharedOf = (event: EventJson) => ({
  id: event.id,
  title: event.title,
  community: { ...event.community, initials: initials(event.community.name) },
  mine: myRsvpOf(event.mine),
});

export function knownEventOf(event: KnownJson, now: Date): KnownEvent {
  return {
    ...sharedOf(event),
    cafe: cafeOf(event.cafe),
    startsAt: event.starts_at,
    endsAt: event.ends_at,
    going: event.going,
    capacity: event.capacity,
    placesLeft: event.places_left,
    audience: audienceOf(event.audience, event.approval),
    perk: perkOf(event.perk),
    phase: phaseOf(event, now),
  };
}

const LOCKED_PHASES = { confirmed: 'upcoming', cancelled: 'cancelled', done: 'over' } as const;

/** For anybody. Not verified: the neighbourhood stands where the café's name does, the day has no time. */
export function eventCardOf(event: EventJson, now: Date): EventCard {
  if (isKnown(event)) return knownEventOf(event, now);
  return {
    ...sharedOf(event),
    verification: 'needed',
    cafe: { id: '', name: event.area, shortName: event.area, area: event.area, city: '' },
    startsAt: `${event.day}T00:00:00+05:00`,
    endsAt: `${event.day}T23:59:59+05:00`,
    going: null,
    capacity: 0,
    placesLeft: null,
    audience: 'open',
    perk: 'none',
    phase: LOCKED_PHASES[event.status],
  };
}

/** The next event the person is going to, for Home. */
export async function nextEventAt(db: TypedSupabaseClient): Promise<NextEvent | null> {
  const { data, error } = await db.rpc('my_events');
  if (error) throw error;
  const now = new Date();
  const next = (data as EventJson[])
    .map((e) => eventCardOf(e, now))
    .find((e) => e.mine.status === 'going');
  return next
    ? {
        id: next.id,
        title: next.title,
        community: next.community.name,
        cafe: next.cafe,
        startsAt: next.startsAt,
      }
    : null;
}

// ---------------------------------------------------------------------------------------------
// The organiser's events

export type EventItem = {
  id: string;
  title: string;
  description: string;
  /** Null for an organiser who is not verified; `area` is the neighbourhood. */
  cafe_id: string | null;
  area?: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  going: number;
  places_left: number;
  audience: EventAudience;
  approval?: boolean;
  perk?: string;
  repeat: 'none' | 'weekly' | 'monthly';
  state: OrganiserEvent['state'];
  pending: number;
  waitlist: number;
  attended: number;
  locked: boolean;
  answer_by: string | null;
  decline_reason: string | null;
  change: { cafe_id: string | null; starts_at: string; ends_at: string; answer_by: string } | null;
};

/**
 * announcement_reach: who a post is for, when the next one may go out if not now, and the events
 * with a message due beside it.
 */
type ReachJson = {
  members: number;
  followers: number;
  next_at: string | null;
  events: { id: string; what: 'cancelled' | 'changed' }[];
};

/** A café that is no longer live, or that this organiser is not told: they are not verified. */
const goneCafe = (id: string | null): Cafe => ({
  id: id ?? '',
  name: 'the café',
  shortName: 'the café',
  area: '',
  city: '',
});

function organiserEventOf(
  item: EventItem,
  community: CommunityMark,
  cafes: readonly Cafe[],
  now: Date,
): OrganiserEvent {
  const cafeAt = (id: string | null) => cafes.find((c) => c.id === id) ?? goneCafe(id);
  const phase =
    item.state === 'done'
      ? 'over'
      : item.state !== 'confirmed'
        ? item.state === 'requested'
          ? 'upcoming'
          : 'cancelled'
        : Date.parse(item.starts_at) <= now.getTime()
          ? 'now'
          : 'upcoming';
  return {
    id: item.id,
    title: item.title,
    community,
    cafe: cafeAt(item.cafe_id),
    startsAt: item.starts_at,
    endsAt: item.ends_at,
    going: item.going,
    capacity: item.capacity,
    placesLeft: item.places_left,
    audience: audienceOf(item.audience, item.approval),
    perk: perkOf(item.perk),
    phase,
    mine: { status: 'none' },
    state: item.state,
    pending: item.pending,
    waitlist: item.waitlist,
    change: item.change && {
      cafe: cafeAt(item.change.cafe_id),
      startsAt: item.change.starts_at,
      endsAt: item.change.ends_at,
      answerBy: item.change.answer_by,
    },
    answerBy: item.answer_by ?? item.starts_at,
    locked: item.locked,
    attended: item.attended,
    description: item.description,
    repeat: item.repeat,
    declineReason: item.decline_reason,
  };
}

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const minutesOf = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours! * 60 + minutes!;
};

/** cafes.hours for each day of the week, Sunday first; a close after midnight is past 24 hours. */
export function weekHoursOf(hours: unknown): NonNullable<CafeHours['week']> {
  const given = (hours ?? {}) as Record<string, [string, string][] | undefined>;
  return DAY_KEYS.map((day) =>
    (given[day] ?? []).map(([from, to]) => {
      const [opens, closes] = [minutesOf(from), minutesOf(to)];
      return { opens, closes: closes <= opens ? closes + 24 * 60 : closes };
    }),
  );
}

// ---------------------------------------------------------------------------------------------
// The host café's requests

type RequestJson = {
  event_id: string;
  community: { id: string; name: string; kind: string; past_events: number };
  organiser: string | null;
  title: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  audience: EventAudience;
  approval?: boolean;
  repeat: EventRequest['repeat'];
  note: string;
  answer_by: string;
  is_change: boolean;
  answered: AnsweredJson | null;
};
type AnsweredJson = { by: string | null; at: string; accepted: boolean };

/** Whoever answered may have left the café since. */
const answeredOf = ({ by, at, accepted }: AnsweredJson) => ({ by: by ?? 'The café', at, accepted });

const requestOf = (r: RequestJson): EventRequest => ({
  eventId: r.event_id,
  community: {
    id: r.community.id,
    name: r.community.name,
    kind: r.community.kind,
    initials: initials(r.community.name),
    pastEvents: r.community.past_events,
  },
  organiser: r.organiser ?? r.community.name,
  title: r.title,
  startsAt: r.starts_at,
  endsAt: r.ends_at,
  capacity: r.capacity,
  audience: audienceOf(r.audience, r.approval),
  repeat: r.repeat,
  note: r.note,
  answerBy: r.answer_by,
  isChange: r.is_change,
  answered: r.answered && answeredOf(r.answered),
});

// ---------------------------------------------------------------------------------------------

type Me = { db: TypedSupabaseClient; userId: string };
export type EventLifeTools = {
  client: () => TypedSupabaseClient | null;
  position: () => Promise<Place | null>;
  signedIn: () => Promise<Me | null>;
  write: <R extends CommunityResult>(
    run: (me: Me) => Promise<R>,
  ) => Promise<R | { ok: false; reason: string }>;
  /** Every screen that shows an event reads again. */
  changed: () => void;
};

/** The answer of a function that returns json. A refused read is null, as for no such thing. */
function json<T>(result: { data: unknown; error: { code?: string } | null }): T | null {
  if (result.error?.code === '42501') return null;
  if (result.error) throw result.error;
  return result.data as T | null;
}

const at = (ms: number | undefined) => (ms === undefined ? undefined : new Date(ms).toISOString());

export function liveEventLife({
  client,
  position,
  signedIn,
  write,
  changed,
}: EventLifeTools): Pick<
  CommunitiesSource,
  | 'rsvp'
  | 'cancelRsvp'
  | 'organiser'
  | 'joinRequests'
  | 'propose'
  | 'change'
  | 'cancelEvent'
  | 'answerJoin'
  | 'requests'
  | 'request'
  | 'answerEvent'
> {
  return {
    rsvp: (eventId) =>
      write(async ({ db }) => {
        const { data, error } = await db.rpc('rsvp_going', { p_event_id: eventId });
        if (error) return refusal(error);
        const { status, position: place } = data as MineJson;
        return { ok: true, status, position: place ?? null };
      }),

    cancelRsvp: (eventId) =>
      write(async ({ db }) => {
        const { error } = await db.rpc('rsvp_cancel', { p_event_id: eventId });
        return error ? refusal(error) : { ok: true };
      }),

    async organiser(communityId) {
      const me = await signedIn();
      if (!me || !UUID.test(communityId)) return null;
      const { db, userId } = me;
      const [community, events, explore, role, news, place] = await Promise.all([
        db
          .from('communities')
          .select('id, name, kind, area, often, about, whatsapp, photos')
          .eq('id', communityId)
          .maybeSingle(),
        db.rpc('organiser_events', { p_community_id: communityId }),
        db.rpc('explore_cafes', {}),
        db
          .from('community_roles')
          .select('display_name')
          .eq('community_id', communityId)
          .eq('user_id', userId)
          .maybeSingle(),
        db.rpc('announcement_reach', { p_community_id: communityId }),
        position(),
      ]);
      const items = json<EventItem[]>(events);
      const reach = json<ReachJson>(news);
      for (const read of [community, explore, role]) if (read.error) throw read.error;
      const c = community.data;
      if (!c || !items || !reach) return null;
      const now = new Date();
      const cafes = ((explore.data ?? []) as ExploreRow[]).map((row) => ({
        ...mapCafeOf(row, place, now),
        week: weekHoursOf(row.hours),
      }));
      const mark = { id: c.id, name: c.name, kind: c.kind, initials: initials(c.name) };
      return {
        community: {
          ...mark,
          area: c.area,
          often: c.often,
          about: c.about,
          whatsapp: c.whatsapp,
          photos: c.photos.length,
        },
        events: items.map((item) => organiserEventOf(item, mark, cafes, now)),
        reach: { members: reach.members, followers: reach.followers },
        nextAnnouncementAt: reach.next_at,
        messagesDue: reach.events.map((e) => ({ eventId: e.id, what: e.what })),
        inviteCode: null,
        inviteLink: null,
        ...(role.data ? { you: role.data.display_name } : {}),
        cafes,
      };
    },

    async joinRequests(eventId) {
      const me = await signedIn();
      if (!me || !UUID.test(eventId)) return null;
      const people = json<{ user_id: string; name: string; came_to: number }[]>(
        await me.db.rpc('event_join_requests', { p_event_id: eventId }),
      );
      return (
        people?.map((p): JoinRequest => ({
          userId: p.user_id,
          name: p.name,
          initials: initials(p.name),
          cameTo: p.came_to,
        })) ?? null
      );
    },

    propose: (input) =>
      write(async ({ db }) => {
        const { data, error } = await db.rpc('propose_event', {
          p_community_id: input.communityId,
          p_cafe_id: input.cafeId,
          p_title: input.title,
          p_description: input.description,
          p_starts_at: at(input.startsAt)!,
          p_ends_at: at(input.endsAt)!,
          p_capacity: input.capacity,
          p_audience: input.audience,
          p_repeat: input.repeat,
          p_note: input.note,
        });
        if (error) return refusal(error);
        return { ok: true, eventIds: (data as { event_ids: string[] }).event_ids };
      }),

    change: (eventId, input) =>
      write(async ({ db }) => {
        const args: Database['public']['Functions']['change_event']['Args'] = {
          p_event_id: eventId,
          p_capacity: input.capacity,
          p_description: input.description,
          p_cafe_id: input.cafeId,
          p_starts_at: at(input.startsAt),
          p_ends_at: at(input.endsAt),
        };
        const { data, error } = await db.rpc('change_event', args);
        if (error) return refusal(error);
        return { ok: true, requested: (data as { requested: boolean }).requested };
      }),

    cancelEvent: (eventId, reason, scope) =>
      write(async ({ db }) => {
        const { error } = await db.rpc('cancel_event', {
          p_event_id: eventId,
          p_reason: reason,
          p_scope: scope,
        });
        return error ? refusal(error) : { ok: true };
      }),

    answerJoin: (eventId, userId, answer) =>
      write(async ({ db }) => {
        const { error } = await db.rpc('answer_join_request', {
          p_event_id: eventId,
          p_user_id: userId,
          p_answer: answer,
        });
        return error ? refusal(error) : { ok: true };
      }),

    // The café answers from two places. On the counter phone nobody is signed in: the owner's PIN
    // shift is what the server checks, and it knows the café. On the owner's own phone it is them.
    async requests(cafeId, shiftToken) {
      const db = client();
      // A counter phone asks with its shift, and may not know its café by id.
      if (!db || (!shiftToken && !UUID.test(cafeId))) return null;
      const list = json<RequestJson[]>(
        shiftToken
          ? await db.rpc('counter_event_requests', { p_shift_token: shiftToken })
          : await db.rpc('owner_event_requests', { p_cafe_id: cafeId }),
      );
      return list?.map(requestOf) ?? null;
    },

    async request(eventId, shiftToken) {
      const db = client();
      if (!db || !UUID.test(eventId)) return null;
      const found = json<RequestJson>(
        shiftToken
          ? await db.rpc('counter_event_request', {
              p_shift_token: shiftToken,
              p_event_id: eventId,
            })
          : await db.rpc('owner_event_request', { p_event_id: eventId }),
      );
      return found && requestOf(found);
    },

    async answerEvent(eventId, answer, _staffId, shiftToken) {
      const db = client();
      if (!db) return { ok: false, reason: 'not_saved' };
      const args = {
        p_event_id: eventId,
        p_accept: answer.accept,
        p_reason: answer.accept ? '' : answer.reason,
      };
      const { data, error } = shiftToken
        ? await db.rpc('counter_answer_event', {
            p_shift_token: shiftToken,
            ...args,
            // Saved with the answer. The owner's own phone sets it after, through ./owner.
            ...(answer.accept ? { p_perk: answer.perk } : {}),
          })
        : await db.rpc('owner_answer_event', args);
      if (error) {
        const { reason } = refusal(error);
        if (reason !== 'not_saved') changed();
        // The organisers cancelled it or asked again: nobody at the café answered.
        return { ok: false, reason: reason === 'not_open' ? 'taken_back' : reason };
      }
      changed();
      const { already } = data as { already: AnsweredJson | null };
      return { ok: true, already: already && answeredOf(already) };
    },
  };
}
