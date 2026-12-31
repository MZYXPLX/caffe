// Tickets and the door of an event, simulated: plain functions over the world, with the rules of
// docs/contracts/door.md.
// - A code says nothing by itself. It works for 2 minutes and 20 seconds: the phone fetches the next one
//   after 2. Two phones of one person can each show one, and the first scan ends both.
// - A host scans from 30 minutes before the start to the end, and marks by hand until 24 hours after it.
// - Being there stands by itself: no visit, no punches, no XP. It stays when a punch is undone.
// - Names are for the hosts of that event, of people with a place, while people can be marked. Of
//   somebody blocked, either way, the hosts read "Guest with a ticket" and nothing else.
// - The café's double punch: 2 punches for the first 3 drinks of each guest whose ticket was scanned.
import { hasCard } from '../../../lib/cafe';
import { clock } from '../../../lib/dates';
import { initials } from '../../../lib/staffCopy';
import { CITY_CAFES } from '../../invented';
import type { DoorClosed, DoorCount, DoorGuest, MarkAnswer, ScanAnswer } from '../../types/door';
import { DOOR_BEFORE_MS, TICKET_PREFIX } from '../../types/door';
import type { InboxPart, SimAttendance, SimCommunityEvent, SimTicket, World } from '../types';
import { DAY_MS } from '../time';
import {
  attendanceAt,
  attendedCount,
  eventOf,
  eventState,
  goingCount,
  guestId,
  guestOf,
  inScanWindow,
  isOrganiser,
  manageLink,
  personName,
  placesLeft,
  rsvpOf,
  setRsvp,
} from './communities';
import { eventAccess, mayAttend } from './eventAccess';
import { sendPush } from './inbox';
import type { DoublePunch } from './loyalty';
import { apart } from './pages';
import { priceOf } from './payments';
import { isVerified } from './verification';

/** Seconds a code shows for. */
export const FRESH_FOR = 120;
/** How long it works: the phone has 20 seconds to fetch the next one. */
export const CODE_LIVES_MS = 140_000;
/** After the end a guest can still be marked by hand for this long. */
export const MARKS_FOR_MS = DAY_MS;
/** Drinks of each guest that get a second punch at one event. */
export const DOUBLED_DRINKS = 3;

const iso = (ms: number) => new Date(ms).toISOString();
const msOf = (at: string) => Date.parse(at);

export const opensAt = (event: SimCommunityEvent) => msOf(event.startsAt) - DOOR_BEFORE_MS;
export const marksUntil = (event: SimCommunityEvent) => msOf(event.endsAt) + MARKS_FOR_MS;

// ---------------------------------------------------------------------------------------------
// Who has a place, and who came

/** The invented guests who are no account may be there: they have had a place from the start. */
const mayCome = (world: World, event: SimCommunityEvent, userId: string) =>
  guestOf(userId) !== null || mayAttend(world, event, userId);

/** Whether this person has a place that is theirs. No host has one. */
function hasPlace(world: World, event: SimCommunityEvent, userId: string): boolean {
  const guest = guestOf(userId);
  if (guest) return guest.eventId === event.id && guest.n < event.others.going;
  return (
    rsvpOf(world.communities, event.id, userId)?.status === 'going' &&
    !isOrganiser(world.communities, event.communityId, userId)
  );
}

/** Everybody with a place, walk-ins too. */
export function guestsOf(world: World, event: SimCommunityEvent): string[] {
  const named = world.communities.rsvps
    .filter((r) => r.eventId === event.id && hasPlace(world, event, r.userId))
    .map((r) => r.userId);
  return [...named, ...Array.from({ length: event.others.going }, (_, n) => guestId(event.id, n))];
}

/** What was recorded of a guest, by a scan or by hand. */
export function recordOf(
  world: World,
  event: SimCommunityEvent,
  userId: string,
): Pick<SimAttendance, 'how' | 'at'> | null {
  const row = attendanceAt(world.communities, event.id, userId);
  if (row) return row;
  // The invented ones who came before anybody played a host.
  const guest = guestOf(userId);
  return guest && guest.n < event.others.checkedIn ? { how: 'scan', at: event.startsAt } : null;
}

export const doorCountOf = (world: World, event: SimCommunityEvent): DoorCount => ({
  here: attendedCount(world.communities, event),
  guests: goingCount(world.communities, event),
});

/** The event, for somebody who runs it: verified, as every tool that names people needs. */
export function hostedBy(world: World, eventId: string, userId: string | null) {
  const event = eventOf(world.communities, eventId);
  return event &&
    userId !== null &&
    isOrganiser(world.communities, event.communityId, userId) &&
    isVerified(world.verification, userId)
    ? event
    : null;
}

// ---------------------------------------------------------------------------------------------
// The ticket

/** There is a ticket to open: a place that is theirs, until they are in or the event is over. */
export const hasTicket = (
  world: World,
  event: SimCommunityEvent,
  userId: string | null,
  now: number,
): boolean =>
  userId !== null &&
  eventState(event, now) === 'confirmed' &&
  hasPlace(world, event, userId) &&
  mayCome(world, event, userId) &&
  recordOf(world, event, userId) === null;

export type Opened =
  | { ok: true; state: 'ready'; code: string }
  | { ok: true; state: 'in'; at: string }
  | { ok: false; why: 'noTicket' | 'cancelled' | 'over' };

/** open_ticket: a new code each time, and the ones before go on until they run out. */
export function openTicket(
  world: World,
  eventId: string,
  userId: string,
  now: number,
  random: string,
): { patch: Pick<World, 'door'> | null; result: Opened } {
  const event = eventOf(world.communities, eventId);
  const no = (why: 'noTicket' | 'cancelled' | 'over') => ({
    patch: null,
    result: { ok: false as const, why },
  });
  const known = event && (guestOf(userId) || eventAccess(world, event, userId) === 'full');
  if (!event || !known || !hasPlace(world, event, userId) || !mayCome(world, event, userId)) {
    return no('noTicket');
  }
  if (event.status === 'cancelled') return no('cancelled');
  if (event.status !== 'confirmed') return no('noTicket');
  const record = recordOf(world, event, userId);
  if (record) return { patch: null, result: { ok: true, state: 'in', at: record.at } };
  if (now >= msOf(event.endsAt)) return no('over');
  const code = `${TICKET_PREFIX}${random.replace(/-/g, '').toUpperCase()}`;
  const live = world.door.tickets.filter((t) => t.until > now);
  const ticket: SimTicket = { code, eventId, userId, until: now + CODE_LIVES_MS };
  return {
    patch: { door: { ...world.door, tickets: [...live, ticket] } },
    result: { ok: true, state: 'ready', code },
  };
}

// ---------------------------------------------------------------------------------------------
// The scan

/** Why the door is closed at this moment; null while a host can scan. */
export function doorClosed(event: SimCommunityEvent, now: number): DoorClosed | null {
  if (event.status !== 'confirmed') return 'cancelled';
  if (inScanWindow(event, now)) return null;
  return now < opensAt(event) ? 'notYet' : 'over';
}

/** The payment that no host has answered yet. */
const unanswered = (world: World, eventId: string, userId: string) =>
  world.payments.payments.find(
    (p) => p.eventId === eventId && p.userId === userId && p.ended === null && p.state === 'sent',
  );

const saysIn = (world: World, event: SimCommunityEvent, host: string, userId: string) => {
  const hidden = apart(world, host, userId);
  const payment = hidden ? undefined : unanswered(world, event.id, userId);
  const name = personName(world, userId);
  return {
    kind: 'in' as const,
    guest: hidden ? null : { name, initials: initials(name), picture: null },
    payment: payment ? { id: payment.id } : null,
    ...doorCountOf(world, event),
  };
};

export type Reading = { code: string; tryId: string; letIn?: boolean };

/**
 * scan_ticket. The same reading again, by the same host, gets the same answer, also when the code has run
 * out by then: that is how a lost answer is asked for. Another reading of it is "already used".
 */
export function scanTicket(
  world: World,
  eventId: string,
  host: string | null,
  { code, tryId, letIn = false }: Reading,
  now: number,
): { patch: Pick<World, 'communities'> | null; result: ScanAnswer } {
  const say = (result: ScanAnswer) => ({ patch: null, result });
  const event = hostedBy(world, eventId, host);
  if (!event || host === null) return say({ kind: 'closed', why: 'notHost' });
  const first = world.communities.attendance.find(
    (a) => a.eventId === eventId && a.tryId === tryId && a.setBy === host,
  );
  if (first) return say(saysIn(world, event, host, first.userId));
  const closed = doorClosed(event, now);
  if (closed) return say({ kind: 'closed', why: closed });

  const ticket = world.door.tickets.find((t) => t.code === code && t.until > now);
  if (!ticket) return say({ kind: 'outOfDate' });
  if (ticket.eventId !== eventId) return say({ kind: 'otherEvent' });
  const { userId } = ticket;
  const record = recordOf(world, event, userId);
  if (record) return say({ kind: 'used', at: record.at, ...doorCountOf(world, event) });
  if (!mayCome(world, event, userId)) return say({ kind: 'outOfDate' });

  let { communities } = world;
  if (!hasPlace(world, event, userId)) {
    if (rsvpOf(communities, eventId, userId)?.status !== 'cancelled') {
      return say({ kind: 'outOfDate' });
    }
    const canLetIn = priceOf(world, event) === null && placesLeft(communities, event) > 0;
    if (!letIn || !canLetIn) return say({ kind: 'gaveUp', canLetIn });
    communities = setRsvp(communities, eventId, userId, 'going', now);
  }
  const row: SimAttendance = { eventId, userId, how: 'scan', setBy: host, tryId, at: iso(now) };
  communities = { ...communities, attendance: [...communities.attendance, row] };
  return {
    patch: { communities },
    result: saysIn({ ...world, communities }, event, host, userId),
  };
}

// ---------------------------------------------------------------------------------------------
// By hand

/**
 * A guest's key in a host's list: made for the place and the host who asks, and no user id. It changes when
 * one of the two blocks the other, so nobody can tell from it who that was.
 */
export function keyOf(world: World, eventId: string, host: string, userId: string): string {
  const text = [world.communities.startedAt, eventId, host, userId, apart(world, host, userId)];
  const parts = [1, 2, 3, 4].map((round) => {
    let hash = 0x811c9dc5 ^ round;
    for (const sign of text.join('|')) {
      hash = Math.imul(hash ^ sign.charCodeAt(0), 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
  });
  const hex = parts.join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Whether a host may read names now: from 30 minutes before the start until nobody can be marked. */
export const namesOpen = (event: SimCommunityEvent, now: number) =>
  event.status === 'confirmed' && now >= opensAt(event) && now < marksUntil(event);

/** Not recorded first, by name; then by when they came. Those with no name for this host are last. */
export function doorGuestsOf(
  world: World,
  event: SimCommunityEvent,
  host: string,
  now: number,
): DoorGuest[] {
  if (!namesOpen(event, now)) return [];
  return guestsOf(world, event)
    .map((userId): DoorGuest => {
      const name = apart(world, host, userId) ? null : personName(world, userId);
      const record = recordOf(world, event, userId);
      return {
        key: keyOf(world, event.id, host, userId),
        name,
        initials: name && initials(name),
        picture: null,
        how: record?.how ?? null,
        at: record?.at ?? null,
      };
    })
    .sort(
      (a, b) =>
        (a.at ?? '').localeCompare(b.at ?? '') ||
        Number(a.name === null) - Number(b.name === null) ||
        (a.name ?? '').localeCompare(b.name ?? '') ||
        a.key.localeCompare(b.key),
    );
}

/** mark_guest: a tap marks, a second one takes the mark back. A scan is not taken back here. */
export function markGuest(
  world: World,
  eventId: string,
  host: string | null,
  key: string,
  came: boolean,
  now: number,
): { patch: Pick<World, 'communities'> | null; result: MarkAnswer } {
  const no = (why: Extract<MarkAnswer, { ok: false }>['why']) => ({
    patch: null,
    result: { ok: false as const, why },
  });
  const event = hostedBy(world, eventId, host);
  if (!event || host === null) return no('notHost');
  if (!namesOpen(event, now)) return no('closed');
  const userId = guestsOf(world, event).find((id) => keyOf(world, eventId, host, id) === key);
  if (!userId) return no('gone');
  const record = recordOf(world, event, userId);
  const says = (after: World, is: typeof record) => ({
    ok: true as const,
    how: is?.how ?? null,
    at: is?.at ?? null,
    ...doorCountOf(after, event),
  });
  if (came === (record !== null)) return { patch: null, result: says(world, record) };
  if (!came && record?.how === 'scan') return no('scanned');
  const { attendance } = world.communities;
  const row: SimAttendance = {
    eventId,
    userId,
    how: 'hand',
    setBy: host,
    tryId: null,
    at: iso(now),
  };
  const communities = {
    ...world.communities,
    attendance: came
      ? [...attendance, row]
      : attendance.filter((a) => !(a.eventId === eventId && a.userId === userId)),
  };
  return {
    patch: { communities },
    result: says({ ...world, communities }, came ? row : null),
  };
}

// ---------------------------------------------------------------------------------------------
// The counter (17.2)

/**
 * The event whose double punch counts for this customer at this café: a host scanned their ticket, it is
 * not over, and some of their first 3 drinks are left. A mark by hand gives none.
 */
export function doublePunchAt(
  world: World,
  cafeId: string,
  userId: string,
  now: number,
): (DoublePunch & { event: SimCommunityEvent }) | null {
  const cafe = CITY_CAFES.find((c) => c.id === cafeId);
  if (!cafe || !hasCard(cafe)) return null;
  const events = world.communities.events
    .filter((e) => e.cafeId === cafeId && e.perk === 'double_punch' && e.status === 'confirmed')
    .filter((e) => now < msOf(e.endsAt))
    .filter((e) => attendanceAt(world.communities, e.id, userId)?.how === 'scan')
    .sort((a, b) => msOf(a.endsAt) - msOf(b.endsAt));
  for (const event of events) {
    const had = world.loyalty.visits
      .filter((v) => v.userId === userId && !v.undoneAt && v.doubled?.eventId === event.id)
      .reduce((sum, v) => sum + (v.doubled?.drinks ?? 0), 0);
    if (had < DOUBLED_DRINKS) {
      return { event, eventId: event.id, title: event.title, left: DOUBLED_DRINKS - had };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// The hosts' two reminders

/** Until when a guest can be marked, for the reminder: "until 11 pm tomorrow". */
const untilWhen = (event: SimCommunityEvent) =>
  `until ${clock(new Date(marksUntil(event)))} tomorrow`;

/**
 * To every host, once each and with no name in it: at the start that tickets can be scanned, and at the end
 * how many were not, where somebody with a place was not recorded.
 */
export function doorNotices(world: World, now: number): InboxPart {
  const { communities } = world;
  let { inbox } = world;
  const tell = (
    event: SimCommunityEvent,
    kind: 'scan_now' | 'not_scanned',
    at: number,
    title: string,
    body: string,
  ) => {
    for (const { userId } of communities.roles.filter((r) => r.communityId === event.communityId)) {
      if (!isVerified(world.verification, userId)) continue;
      if (
        inbox.pushes.some((p) => p.userId === userId && p.kind === kind && p.about === event.id)
      ) {
        continue;
      }
      const link = `${manageLink(event.communityId, event.id)}/${kind === 'scan_now' ? 'scan' : 'mark'}`;
      inbox = sendPush(inbox, { userId, kind, title, body, link, about: event.id }, at);
    }
  };
  for (const event of communities.events) {
    const [start, end] = [msOf(event.startsAt), msOf(event.endsAt)];
    if (event.status !== 'confirmed' || start < msOf(communities.startedAt)) continue;
    if (now >= start && now < end) {
      tell(event, 'scan_now', start, 'You can scan tickets now', `${event.title}.`);
    }
    if (now < end || now >= marksUntil(event)) continue;
    const { here, guests } = doorCountOf(world, event);
    if (guests <= here) continue;
    tell(
      event,
      'not_scanned',
      end,
      guests - here === 1 ? "1 guest wasn't scanned" : `${guests - here} guests weren't scanned`,
      `${event.title}. You can mark who came ${untilWhen(event)}.`,
    );
  }
  return inbox;
}
