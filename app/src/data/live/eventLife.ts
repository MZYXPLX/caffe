// The life of an event on the server (C6, 20261223100000_event_life.sql): where the person stands
// with an event, the organiser's tools for their events, and the host café's requests. The rules
// are the server's; this only calls it and puts its answers in the screens' types. The perk goes with
// the counter's answer; the owner's own phone sets it through ./owner.
import type { CafeHours } from '../../lib/eventHours';
import type { Database } from '../../lib/database.types';
import { hasCard } from '../../lib/cafe';
import { initials } from '../../lib/staffCopy';
import type { TypedSupabaseClient } from '../../lib/supabase';
import type { CommunitiesSource, CommunityResult, TextWarning } from '../communityTypes';
import { dayOnlyCafe, endOfDay } from '../eventDay';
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
  HomeEvent,
  MapCafe,
  OrganiserEvent,
  Place,
} from '../types';
import type { CommunityPictures } from './communityPictures';
import { cafeOf, type CafeRow } from './map';
import { mapCafeOf, type ExploreRow } from './explore';
import {
  eventPaymentOf,
  holdTimeOf,
  priceOf,
  type EventPaymentJson,
  type PriceJson,
} from './eventPrice';
import { myRsvpOf, type MineJson } from './myRsvp';
import type { PriceTerms } from '../types/payments';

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
  CF015: 'declined',
  CF164: 'verify',
  CF170: 'no_walk_ins',
  CF171: 'not_on',
  CF192: 'hold_limit',
  CF193: 'stopped',
  CF194: 'paused',
  CF195: 'no_hold',
  CF198: 'too_many_held',
  CF225: 'host',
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

/** The kinds this app can draw. `verify` is a page of its own: LockedEvent. */
const BUTTONS: string[] = [
  'going',
  'youAreGoing',
  'joinWaitlist',
  'onWaitlist',
  'request',
  'requestSent',
  'walkIn',
  'walkedIn',
  'pay',
  'paymentSent',
  'cancelled',
] satisfies EventButtonState['kind'][];

type ButtonJson = {
  kind: string;
  places_left?: number;
  position?: number;
  until?: string | null;
  now?: string | null;
};

export function buttonOf(button: ButtonJson | null): EventButtonState | null {
  if (!button || !BUTTONS.includes(button.kind)) return null;
  if (button.kind === 'going' || button.kind === 'walkIn') {
    return { kind: button.kind, placesLeft: button.places_left ?? 0 };
  }
  if (button.kind === 'pay') return { kind: 'pay', ...holdTimeOf(button) };
  if (button.kind === 'onWaitlist') return { kind: 'onWaitlist', position: button.position ?? 1 };
  return { kind: button.kind as 'youAreGoing' };
}

/** What the host café gives at an event. A perk this app does not know is none. */
export const perkOf = (perk: string | null | undefined): EventPerk =>
  perk === 'double_punch' ? perk : 'none';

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
  walk_ins: boolean;
  walk_in_open: boolean;
  /** Both null at a free event, and absent from a server that has no paid events yet. */
  price?: PriceJson | null;
  payment?: EventPaymentJson | null;
};
/** For a verified person. */
export type KnownJson = EventJson & PlaceJson;
/** `has_card` is absent from a server that has events only at cafés with a card. */
export type CafeJson = CafeRow & { short_name: string; has_card?: boolean };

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
  /** The scan that counted the person in, with the event XP it gave; null without one. */
  here: { xp: number } | null;
  /** Once it is over: how many came. */
  attended: number | null;
  /** The person works at the host café. */
  staff: boolean;
  /** Once it is over: the community's next event the person may know of. */
  next: EventJson | null;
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
    ...(event.cafe.has_card === undefined ? {} : { cafeHasCard: event.cafe.has_card }),
    startsAt: event.starts_at,
    endsAt: event.ends_at,
    going: event.going,
    capacity: event.capacity,
    placesLeft: event.places_left,
    audience: event.audience,
    approval: event.approval,
    walkIns: event.walk_ins,
    walkInOpen: event.walk_in_open,
    perk: perkOf(event.perk),
    phase: phaseOf(event, now),
    price: priceOf(event.price),
    payment: eventPaymentOf(event.payment),
  };
}

/**
 * For anybody. Not verified: `area`, as it comes, stands where the café's name does, and no time. It is
 * over when its day is, whatever the server's clock already says of it: earlier would say the time.
 */
export function eventCardOf(event: EventJson, now: Date): EventCard {
  if (isKnown(event)) return knownEventOf(event, now);
  const startsAt = `${event.day}T00:00:00+05:00`;
  const over = Date.parse(endOfDay(startsAt)) <= now.getTime();
  return {
    ...sharedOf(event),
    verification: 'needed',
    dayOnly: true,
    cafe: dayOnlyCafe(event.area),
    startsAt,
    endsAt: `${event.day}T23:59:59+05:00`,
    going: null,
    capacity: 0,
    placesLeft: null,
    audience: 'open',
    approval: false,
    walkIns: false,
    walkInOpen: false,
    perk: 'none',
    phase: event.status === 'cancelled' ? 'cancelled' : over ? 'over' : 'upcoming',
  };
}

type HomeJson = {
  area: string | null;
  event: (EventJson & { hosting: boolean; place: Place | null }) | null;
  first_day: boolean;
};

/** What the server says for Home (my_home): their neighbourhood, their next event, and whether it is their first day. */
export async function homeAnswer(
  db: TypedSupabaseClient,
): Promise<{ area: string; event: HomeEvent | null; newOnes: boolean }> {
  const { data, error } = await db.rpc('my_home');
  if (error) throw error;
  const { area, event, first_day } = data as HomeJson;
  const next = event && eventCardOf(event, new Date());
  return {
    area: area ?? '',
    event: next && {
      id: next.id,
      title: next.title,
      community: { id: next.community.id, name: next.community.name },
      cafe: next.cafe,
      place: event.place,
      startsAt: next.startsAt,
      endsAt: next.endsAt,
      audience: next.audience,
      ...(next.dayOnly ? { dayOnly: true, verification: next.verification } : {}),
      hosting: event.hosting,
    },
    newOnes: first_day,
  };
}

// ---------------------------------------------------------------------------------------------
// The organiser's events

export type EventItem = {
  id: string;
  title: string;
  description: string;
  /** Null for an organiser who is not verified; `area` is the neighbourhood. */
  cafe_id: string | null;
  /** Absent from a server that has events only at cafés with a card. */
  cafe?: CafeJson | null;
  area?: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  going: number;
  places_left: number;
  audience: EventAudience;
  approval?: boolean;
  walk_ins?: boolean;
  perk?: string;
  repeat: 'none' | 'weekly' | 'monthly';
  state: OrganiserEvent['state'];
  pending: number;
  waitlist: number;
  attended: number;
  locked: boolean;
  /** Null where nobody was asked. */
  answer_by: string | null;
  /** Whether the café was asked. Absent from a server that asks every café. */
  asked?: boolean;
  decline_reason: string | null;
  cancel_reason?: string | null;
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

/** A café that is no longer live. */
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
  cafes: readonly MapCafe[],
  now: Date,
): OrganiserEvent {
  // Not told: this organiser is not verified.
  const cafeAt = (id: string | null) =>
    id === null ? dayOnlyCafe(item.area ?? '') : (cafes.find((c) => c.id === id) ?? goneCafe(id));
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
  const at = cafes.find((c) => c.id === item.cafe_id);
  const withCard = item.cafe ? item.cafe.has_card : at && hasCard(at);
  return {
    id: item.id,
    title: item.title,
    community,
    cafe: item.cafe ? cafeOf(item.cafe) : cafeAt(item.cafe_id),
    ...(withCard === undefined ? {} : { cafeHasCard: withCard }),
    startsAt: item.starts_at,
    endsAt: item.ends_at,
    going: item.going,
    capacity: item.capacity,
    placesLeft: item.places_left,
    ...(item.cafe_id === null ? { verification: 'needed' as const } : {}),
    audience: item.audience,
    approval: item.approval ?? item.audience !== 'open',
    walkIns: item.walk_ins ?? false,
    walkInOpen: false,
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
    asked: item.asked ?? true,
    answerBy: item.answer_by,
    locked: item.locked,
    attended: item.attended,
    description: item.description,
    repeat: item.repeat,
    declineReason: item.decline_reason,
    cancelReason: item.cancel_reason ?? null,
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
  audience: r.audience,
  approval: r.approval ?? r.audience !== 'open',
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
  pictures: CommunityPictures;
};

/** The answer of a function that returns json. A refused read is null, as for no such thing. */
function json<T>(result: { data: unknown; error: { code?: string } | null }): T | null {
  if (result.error?.code === '42501') return null;
  if (result.error) throw result.error;
  return result.data as T | null;
}

/** The link the door QR opens and an organiser shares: app/i/[code]. */
const inviteLinkOf = (code: string) => `https://thecommotion.app/i/${code}`;

type PostedJson = { event_ids: string[]; live: boolean; answer_by: string | null };

/** What the price of a posting is, in the names `set_event_price` has for it without their p_. */
const priceArgs = ({ rs, refundRule, refundText, details }: PriceTerms) => ({
  price: rs,
  refund_rule: refundRule,
  refund_text: refundText,
  method: details.method,
  account_name: details.name,
  account_number: details.number,
  bank: details.bank,
});

/** post_event, until ../../lib/database.types has it. */
type PostArgs = {
  p_id: string;
  p_community_id: string;
  p_cafe_id: string;
  p_title: string;
  p_starts_at: string;
  p_ends_at: string;
  p_capacity: number;
  p_description: string;
  p_audience: EventAudience;
  p_approval: boolean;
  p_walk_ins: boolean;
  p_repeat: OrganiserEvent['repeat'];
  p_note: string;
  p_price: ReturnType<typeof priceArgs> | null;
};
type Answered = { data: unknown; error: { code: string; details: string } | null };
const postEvent = (db: TypedSupabaseClient, args: PostArgs) =>
  (db.rpc as unknown as (name: string, args: PostArgs) => PromiseLike<Answered>).call(
    db,
    'post_event',
    args,
  );

const at = (ms: number | undefined) => (ms === undefined ? undefined : new Date(ms).toISOString());

export function liveEventLife({
  client,
  position,
  signedIn,
  write,
  changed,
  pictures,
}: EventLifeTools): Pick<
  CommunitiesSource,
  | 'rsvp'
  | 'cancelRsvp'
  | 'walkIn'
  | 'textWarnings'
  | 'organiser'
  | 'joinRequests'
  | 'post'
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

    walkIn: (eventId) =>
      write(async ({ db }) => {
        const { data, error } = await db.rpc('walk_in', { p_event_id: eventId });
        if (error) return refusal(error);
        return { ok: true, held: (data as MineJson | null)?.status === 'held' };
      }),

    // Only a warning: without an answer the words go out as they are.
    async textWarnings(communityId, text, { cafeId, eventId } = {}) {
      const me = await signedIn();
      if (!me || !text.trim()) return [];
      const { data, error } = await me.db.rpc('event_text_warnings', {
        p_community_id: communityId,
        p_text: text,
        p_cafe_id: cafeId,
        p_event_id: eventId,
      });
      return error || !Array.isArray(data) ? [] : (data as TextWarning[]);
    },

    async organiser(communityId) {
      const me = await signedIn();
      if (!me || !UUID.test(communityId)) return null;
      const { db, userId } = me;
      const [community, events, explore, role, news, place] = await Promise.all([
        db
          .from('communities')
          .select('id, name, kind, area, often, about, whatsapp, photos, mark, slug')
          .eq('id', communityId)
          .maybeSingle(),
        db.rpc('organiser_events', { p_community_id: communityId }),
        db.rpc('explore_map', {}),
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
      // Every active café: `hoursConfirmed` goes with it, and lib/eventHours knows what that means.
      const cafes = ((explore.data ?? []) as unknown as ExploreRow[]).map((row) => ({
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
          photos: await pictures.photosOf(db, c.photos),
          mark: c.mark !== null,
        },
        events: items.map((item) => organiserEventOf(item, mark, cafes, now)),
        reach: { members: reach.members, followers: reach.followers },
        nextAnnouncementAt: reach.next_at,
        messagesDue: reach.events.map((e) => ({ eventId: e.id, what: e.what })),
        inviteCode: c.slug,
        inviteLink: inviteLinkOf(c.slug),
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

    post: (input) =>
      write(async ({ db }) => {
        const { data, error } = await postEvent(db, {
          p_id: input.id,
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
          p_approval: input.approval,
          p_walk_ins: input.walkIns,
          p_price: input.price && priceArgs(input.price),
        });
        if (error) return refusal(error);
        const posted = data as PostedJson;
        return {
          ok: true,
          eventIds: posted.event_ids,
          live: posted.live,
          answerBy: posted.answer_by,
        };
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
          p_walk_ins: input.walkIns,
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
