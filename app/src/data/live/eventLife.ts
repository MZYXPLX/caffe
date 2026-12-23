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
  EventPerk,
  EventRequest,
  JoinRequest,
  MyRsvp,
  NextEvent,
  OrganiserEvent,
  Place,
} from '../types';
import { mapCafeOf, type ExploreRow } from './explore';
import { cafeOf, type CafeRow } from './map';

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
const OURS = /^(42501|P0002|22023|CF0\d\d)$/;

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

/** event_button: the button's state and what the event's page says around it. */
export type ButtonJson = {
  audience: EventAudience;
  mine: MineJson;
  button: { kind: EventButtonState['kind']; places_left?: number; position?: number } | null;
  cancelled: { by: string | null; at: string; reason: string | null } | null;
};

export function buttonOf(button: ButtonJson['button']): EventButtonState | null {
  if (!button) return null;
  if (button.kind === 'going') return { kind: 'going', placesLeft: button.places_left ?? 0 };
  if (button.kind === 'onWaitlist') return { kind: 'onWaitlist', position: button.position ?? 1 };
  return { kind: button.kind };
}

/** What the host café gives at an event. A perk this app does not know is none. */
export const perkOf = (perk: string | null | undefined): EventPerk =>
  perk === 'double_punch' ? perk : 'none';

/** The person's own places, waitlist spots and requests, by event. */
export const myRsvps = (db: TypedSupabaseClient): Promise<Map<string, MyRsvp>> =>
  Promise.resolve(
    db.rpc('my_rsvps').then(({ data, error }) => {
      if (error) throw error;
      return new Map(
        data.map((r) => [r.event_id, myRsvpOf({ status: r.status, position: r.queue_position })]),
      );
    }),
  );

/** The next event the person is going to, for Home: one request, with the event inside it. */
export async function nextEventAt(
  db: TypedSupabaseClient,
  userId: string,
  cafes: Promise<CafeRow[]>,
): Promise<NextEvent | null> {
  const [mine, all] = await Promise.all([
    db
      .from('event_rsvps')
      .select('events!inner(id, title, starts_at, cafe_id, communities!inner(name))')
      .eq('user_id', userId)
      .eq('status', 'going')
      .eq('events.status', 'confirmed')
      .gt('events.ends_at', new Date().toISOString()),
    cafes,
  ]);
  if (mine.error) throw mine.error;
  const next = mine.data
    .flatMap(({ events: e }) => {
      const cafe = all.find((c) => c.id === e.cafe_id);
      return cafe ? [{ e, cafe }] : [];
    })
    .sort((a, b) => Date.parse(a.e.starts_at) - Date.parse(b.e.starts_at))[0];
  return next
    ? {
        id: next.e.id,
        title: next.e.title,
        community: next.e.communities.name,
        cafe: cafeOf(next.cafe),
        startsAt: next.e.starts_at,
      }
    : null;
}

// ---------------------------------------------------------------------------------------------
// The organiser's events

export type EventItem = {
  id: string;
  title: string;
  description: string;
  cafe_id: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  going: number;
  places_left: number;
  audience: EventAudience;
  perk?: string;
  repeat: 'none' | 'weekly' | 'monthly';
  state: OrganiserEvent['state'];
  pending: number;
  waitlist: number;
  attended: number;
  locked: boolean;
  answer_by: string | null;
  decline_reason: string | null;
  change: { cafe_id: string; starts_at: string; ends_at: string; answer_by: string } | null;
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

/** A café that is no longer live, which the organiser cannot read. */
const goneCafe = (id: string): Cafe => ({
  id,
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
  const cafeAt = (id: string) => cafes.find((c) => c.id === id) ?? goneCafe(id);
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
    audience: item.audience,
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
  audience: r.audience,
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
