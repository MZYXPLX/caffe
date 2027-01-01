// Tickets and the door from the server (docs/contracts/door.md): the guest's ticket, the host's scanner and
// list, and "Most visited this month" (docs/contracts/communities.md). The rules are the server's; this words
// the question and reads the answer. A question that got no answer is thrown, so it can be asked again.
import { initials } from '../../lib/staffCopy';
import { storedUserId } from '../../lib/savedSession';
import { dateNow } from '../../lib/serverClock';
import type { TypedSupabaseClient } from '../../lib/supabase';
import type {
  DoorClosed,
  DoorCount,
  DoorGuest,
  DoorSource,
  MostVisited,
  ScanAnswer,
  TicketRefusal,
} from '../types/door';
import { knownEventOf, type KnownJson } from './eventLife';
import { friendPhotos, type PhotoOf } from './friendPhotos';

type DbError = { code?: string; details?: string | null };

type TicketJson =
  | {
      state: 'ready';
      code: string;
      fresh_for: number;
      name: string;
      event: KnownJson;
      opens_at: string;
      now: string;
    }
  | { state: 'in'; at: string; event: KnownJson };

/** Null for somebody the host and they do not see each other. */
type GuestJson = { name: string | null; picture: string | null };

type ScanJson =
  | ({ status: 'in'; guest: GuestJson | null; payment: { id: string } | null } & DoorCount)
  | ({ status: 'used'; at: string } & DoorCount)
  | { status: 'other_event' }
  | { status: 'gave_up'; can_let_in: boolean }
  | { status: 'out_of_date' };

type DoorJson = {
  event: KnownJson;
  opens_at: string;
  marks_until: string;
  people: (GuestJson & { key: string; how: DoorGuest['how']; at: string | null })[];
} & DoorCount;

type MarkJson = { how: DoorGuest['how']; at: string | null } & DoorCount;

type MostVisitedJson = {
  month: string;
  communities: {
    id: string;
    name: string;
    kind: string;
    events: number;
    guests: number;
    yours: boolean;
  }[];
};

/** Not a host, or not any more; or one the team has not verified, who runs no door either. */
const NOT_HOST = ['42501', 'CF164'];

const notThere = (error: DbError) => NOT_HOST.includes(error.code ?? '');

const closedOf = ({ details }: DbError): DoorClosed =>
  details === 'not_yet' ? 'notYet' : details === 'cancelled' ? 'cancelled' : 'over';

/** Why there is no ticket. Null for an error that is none: it did not get there, or works again soon. */
export function ticketRefusalOf(error: DbError): TicketRefusal | null {
  switch (error.code) {
    case 'P0002':
    case 'CF164':
    case 'CF250':
      return 'noTicket';
    case 'CF251':
      return error.details === 'cancelled' ? 'cancelled' : 'over';
    case '42501':
      return 'signedOut';
    default:
      return null;
  }
}

const guestOf = ({ name, picture }: GuestJson, photoOf: PhotoOf) => ({
  name,
  initials: name && initials(name),
  picture: name && photoOf(picture),
});

const countOf = ({ here, guests }: DoorCount): DoorCount => ({ here, guests });

/**
 * What the server says on the person's own line about a ticket, for the one on screen. The line itself is
 * the chats' (./chats): the phone holds one, and it is open whenever the app is in front.
 */
const ticketListeners = new Map<string, Set<() => void>>();
/** The events whose page and Home read again for it already. */
const told = new Set<string>();

export function ticketSignal(eventId: string): void {
  told.add(eventId);
  ticketListeners.get(eventId)?.forEach((listener) => listener());
}

export function liveDoor({
  client,
  signedInUser,
  changed,
}: {
  /** Throws while the phone has no connection. */
  client: () => TypedSupabaseClient | null;
  signedInUser: (db: TypedSupabaseClient) => Promise<string | null>;
  /** Every screen that shows the person's own data reads again. */
  changed: () => void;
}): DoorSource {
  const photosOf = friendPhotos();

  async function signedIn(): Promise<TypedSupabaseClient | null> {
    const db = client();
    return db && (await signedInUser(db)) ? db : null;
  }

  return {
    me: () => storedUserId(),

    async openTicket(eventId) {
      const db = await signedIn();
      if (!db) return { ok: false, why: 'signedOut' };
      const { data, error } = await db.rpc('open_ticket', { p_event_id: eventId });
      if (error) {
        const why = ticketRefusalOf(error);
        if (!why) throw error;
        return { ok: false, why };
      }
      const json = data as TicketJson;
      const event = knownEventOf(json.event, dateNow());
      if (json.state === 'in') return { ok: true, ticket: { state: 'in', at: json.at, event } };
      return {
        ok: true,
        ticket: {
          state: 'ready',
          code: json.code,
          freshFor: json.fresh_for,
          name: json.name,
          event,
          opensAt: json.opens_at,
          serverNow: json.now,
        },
      };
    },

    async ticketState(eventId) {
      const db = await signedIn();
      if (!db) return { in: false, at: null };
      const { data, error } = await db.rpc('ticket_state', { p_event_id: eventId });
      if (error) throw error;
      const state = data as { in: boolean; at: string | null };
      // The message on their line was lost. The event's page and Home say it too.
      if (state.in && !told.has(eventId)) {
        told.add(eventId);
        changed();
      }
      return { in: state.in, at: state.at };
    },

    watchTicket(eventId, onChange) {
      const listeners = ticketListeners.get(eventId) ?? new Set();
      ticketListeners.set(eventId, listeners);
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
        if (listeners.size === 0) ticketListeners.delete(eventId);
      };
    },

    async door(eventId) {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('event_door', { p_event_id: eventId });
      if (error) {
        if (notThere(error)) return null;
        throw error;
      }
      const json = data as DoorJson;
      const photoOf = await photosOf(db, json.people.map(photographed));
      return {
        event: knownEventOf(json.event, dateNow()),
        opensAt: json.opens_at,
        marksUntil: json.marks_until,
        ...countOf(json),
        people: json.people.map((person) => ({
          key: person.key,
          ...guestOf(person, photoOf),
          how: person.how,
          at: person.at,
        })),
      };
    },

    async doorCount(eventId) {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('event_door_count', { p_event_id: eventId });
      if (!error) return countOf(data as DoorCount);
      if (notThere(error)) return null;
      throw error;
    },

    async scan(eventId, { code, tryId, letIn }): Promise<ScanAnswer> {
      const db = await signedIn();
      if (!db) return { kind: 'closed', why: 'notHost' };
      const { data, error } = await db.rpc('scan_ticket', {
        p_event_id: eventId,
        p_code: code,
        p_try: tryId,
        p_let_in: letIn,
      });
      if (error) {
        if (notThere(error)) return { kind: 'closed', why: 'notHost' };
        if (error.code === 'CF251') return { kind: 'closed', why: closedOf(error) };
        throw error;
      }
      const json = data as ScanJson;
      switch (json.status) {
        case 'in': {
          const { guest, payment } = json;
          // They are in, whether or not their picture loads.
          const photoOf = await photosOf(db, [guest && photographed(guest)]);
          return {
            kind: 'in',
            guest: guest && guestOf(guest, photoOf),
            payment: payment && { id: payment.id },
            ...countOf(json),
          };
        }
        case 'used':
          return { kind: 'used', at: json.at, ...countOf(json) };
        case 'other_event':
          return { kind: 'otherEvent' };
        case 'gave_up':
          return { kind: 'gaveUp', canLetIn: json.can_let_in };
        default:
          return { kind: 'outOfDate' };
      }
    },

    async mark(eventId, key, came) {
      const db = await signedIn();
      if (!db) return { ok: false, why: 'notHost' };
      const { data, error } = await db.rpc('mark_guest', {
        p_event_id: eventId,
        p_key: key,
        p_came: came,
      });
      if (!error) {
        const json = data as MarkJson;
        return { ok: true, how: json.how, at: json.at, ...countOf(json) };
      }
      if (notThere(error)) return { ok: false, why: 'notHost' };
      switch (error.code) {
        case 'CF251':
        case 'CF252':
          return { ok: false, why: 'closed' };
        case 'CF253':
          return { ok: false, why: 'scanned' };
        case 'CF254':
          return { ok: false, why: 'gone' };
        default:
          throw error;
      }
    },

    async mostVisited() {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('most_visited');
      if (error) throw error;
      const { month, communities } = data as MostVisitedJson;
      return {
        month,
        communities: communities.map(({ id, name, kind, events, guests, yours }) => ({
          id,
          name,
          kind,
          initials: initials(name),
          events,
          guests,
          yours,
        })),
      } satisfies MostVisited;
    },
  };
}

/** Whose picture is loaded: none of somebody without a name here. */
const photographed = ({ name, picture }: GuestJson) => ({
  name: name ?? '',
  initials: '',
  picture: name && picture,
});
