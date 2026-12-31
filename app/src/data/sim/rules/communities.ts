// The communities and events server, simulated (D63): plain functions over the world's
// communities part, with the rules from CLAUDE.md (Communities, Events) and pages 12, 13 and 17.
// - Follow means event alerts; join means you count as a member. Member lists are hidden, and each
//   person may show their name: hidden until the first Going or Request to join asks (12.14),
//   that answer counts for every community until changed for one (12.9).
// - Announcements are from organisers only, at most one a day; messages about a changed or
//   cancelled event do not count.
// - Events are at any café, inside its hours where it confirmed them, for 4 to 60 people. A café with
//   a punch card is asked: it accepts or declines within 48 hours or the request lapses; the first
//   answer counts. A new time or café is a new request and the old one stands until it is accepted.
//   At a café without a card nobody is asked: the event, or its new time, is so at once.
//   Time and café are locked in the last 3 hours; cancelling still works.
// - Whoever runs a community takes no place at its events and is in no number of them.
// - RSVP: going, waitlist (in order of joining), pending (approval events), declined, cancelled.
//   When someone going cancels, the first on the waitlist is going and gets a push. Anyone can
//   cancel until the start.
// - Being there counts only from a barista's scan at the host café, from 30 minutes before the
//   start to the end, written with the visit. The scan may have no drinks. Walk-ins count where the
//   organisers left them on, while there is room; a person can also take a place themselves then.
//   Who may know of an event, and who may be at it, is in ./eventAccess. +30 XP once per event, at most 2 events a day; none for the organisers or the
//   host café's staff. The café's double punch adds a punch for every drink.
// Nothing here keeps state: each takes the part (and what else it reads) and returns it changed.
import { hasCard } from '../../../lib/cafe';
import { insideHours } from '../../../lib/eventHours';
import { lahore, lahoreMoment } from '../../../lib/lahore';
import type { PageInput, Posted } from '../../communityTypes';
import { BRANDS, CITY_CAFES, STAFF } from '../../invented';
import { DAY_MS, HOUR_MS, MINUTE_MS, dayKey, dayStart, minutesOfDay, seasonKey } from '../time';
import type {
  CommunitiesPart,
  CommunityReportReason,
  EventAudience,
  EventPerk,
  EventRepeat,
  InboxPart,
  LoyaltyPart,
  SimAttendance,
  SimCommunityEvent,
  SimMembership,
  SimReward,
  SimRsvp,
  SimVisit,
  World,
  XpRow,
} from '../types';
import { COMMUNITY_REPORT_REASONS } from '../types';
import { sendPush } from './inbox';
import { REWARD_LIFE_MS } from './loyalty';

export const CAPACITY_MIN = 4;
export const CAPACITY_MAX = 60;
export const ANSWER_WITHIN_MS = 48 * HOUR_MS;
/** Time and café are locked this long before the start. */
export const LOCK_BEFORE_MS = 3 * HOUR_MS;
/** Scans count from this long before the start until the end. */
export const SCAN_FROM_MS = 30 * MINUTE_MS;
export const EVENT_XP = 30;
export const EVENT_XP_PER_DAY = 2;
export const ABOUT_MAX = 400;
export const PHOTOS_MAX = 6;
export const ANNOUNCEMENT_MAX = 300;
export const KIND_MAX = 40;
/** How many events a repeating proposal makes: the café says yes once for the run. */
export const REPEAT_RUN = { none: 1, weekly: 4, monthly: 3 } as const;

const iso = (ms: number) => new Date(ms).toISOString();
const msOf = (at: string) => Date.parse(at);

function nextId(part: CommunitiesPart, prefix: string): [string, CommunitiesPart] {
  const seq = part.seq + 1;
  return [`${prefix}${seq}`, { ...part, seq }];
}

// ---------------------------------------------------------------------------------------------
// Who is who

export const communityOf = (part: CommunitiesPart, id: string) =>
  part.communities.find((c) => c.id === id);

export const eventOf = (part: CommunitiesPart, id: string) => part.events.find((e) => e.id === id);

/** The Commotion team, as who cancelled an event. */
export const TEAM = 'team';

/** Whether the café has a punch card: then it is asked before an event is held there. */
const isAsked = (cafeId: string) => {
  const cafe = CITY_CAFES.find((c) => c.id === cafeId);
  return cafe !== undefined && hasCard(cafe);
};

/** Organisers and co-hosts both run the community. */
export const isOrganiser = (part: CommunitiesPart, communityId: string, userId: string) =>
  part.roles.some((r) => r.communityId === communityId && r.userId === userId);

export const membershipOf = (
  part: CommunitiesPart,
  communityId: string,
  userId: string,
): SimMembership | undefined =>
  part.memberships.find((m) => m.communityId === communityId && m.userId === userId);

/** Staff of the café's brand, who earn nothing there (CLAUDE.md, Trust). */
export function worksAt(cafeId: string, userId: string): boolean {
  const brand = BRANDS.find((b) => b.cafeIds.includes(cafeId));
  const cafes = brand?.cafeIds ?? [cafeId];
  return STAFF.some((s) => s.userId === userId && cafes.includes(s.cafeId) && !s.left);
}

/** A person's name as an event or approval list shows it. */
export function personName(world: World, userId: string): string {
  const account = world.auth.accounts.find((a) => a.id === userId);
  return (
    account?.name ??
    world.communities.people[userId] ??
    STAFF.find((s) => s.id === userId)?.name ??
    'Someone'
  );
}

// ---------------------------------------------------------------------------------------------
// Event state and places

/** An event's state at a moment: a request lapses after 48 hours, a confirmed event is done. */
export type EventState = 'requested' | 'lapsed' | 'confirmed' | 'declined' | 'cancelled' | 'done';

/** A request lapses at the earlier of its 48 hours and the event's start. */
export const requestDeadline = (event: SimCommunityEvent) =>
  Math.min(msOf(event.answerBy), msOf(event.startsAt));

/**
 * A new time or café lapses at the earliest of its 48 hours, the old start and the new start.
 * Null when nothing is waiting.
 */
export const changeDeadline = (event: SimCommunityEvent) =>
  event.change
    ? Math.min(msOf(event.change.answerBy), msOf(event.startsAt), msOf(event.change.startsAt))
    : null;

/** Whether a staff member is an owner of the café asked (or of its brand): only owners answer. */
export function ownsCafe(cafeId: string, staffId: string): boolean {
  const brand = BRANDS.find((b) => b.cafeIds.includes(cafeId));
  const cafes = brand?.cafeIds ?? [cafeId];
  return STAFF.some(
    (s) => s.id === staffId && s.role === 'owner' && cafes.includes(s.cafeId) && !s.left,
  );
}

export function eventState(event: SimCommunityEvent, now: number): EventState {
  if (event.status === 'requested') return now >= requestDeadline(event) ? 'lapsed' : 'requested';
  if (event.status === 'confirmed' && now >= msOf(event.endsAt)) return 'done';
  return event.status;
}

/** Whether a scan at the host café counts as being there. */
export const inScanWindow = (event: SimCommunityEvent, now: number) =>
  now >= msOf(event.startsAt) - SCAN_FROM_MS && now < msOf(event.endsAt);

export const rsvpsOf = (part: CommunitiesPart, eventId: string) =>
  part.rsvps.filter((r) => r.eventId === eventId);

export const rsvpOf = (part: CommunitiesPart, eventId: string, userId: string) =>
  part.rsvps.find((r) => r.eventId === eventId && r.userId === userId);

/** People going: the accounts who said so and the invented others. Whoever runs it is no guest. */
export function goingCount(part: CommunitiesPart, event: SimCommunityEvent): number {
  const guests = rsvpsOf(part, event.id).filter(
    (r) => r.status === 'going' && !isOrganiser(part, event.communityId, r.userId),
  );
  return guests.length + event.others.going;
}

/** Places that somebody pays for, or that the organisers look at: taken, and nobody's yet. */
const heldCount = (part: CommunitiesPart, event: SimCommunityEvent) =>
  rsvpsOf(part, event.id).filter((r) => r.status === 'held').length;

/** Who ran the event when they were scanned at it: no guest, and in no number. */
const asHost = (a: SimAttendance) => a.noXp === 'organiser';

/** Walk-ins scanned so far: they take places too. */
export function walkInCount(part: CommunitiesPart, event: SimCommunityEvent): number {
  return (
    part.attendance.filter((a) => a.eventId === event.id && a.walkIn && !asHost(a)).length +
    event.others.walkIns
  );
}

export function placesLeft(part: CommunitiesPart, event: SimCommunityEvent): number {
  const taken = goingCount(part, event) + heldCount(part, event) + walkInCount(part, event);
  return Math.max(0, event.capacity - taken);
}

/** Everyone scanned in: from the list and walk-ins. */
export function attendedCount(part: CommunitiesPart, event: SimCommunityEvent): number {
  return (
    part.attendance.filter((a) => a.eventId === event.id && !asHost(a)).length +
    event.others.checkedIn +
    event.others.walkIns
  );
}

/** The waitlist in order: of joining, or of the organiser's approval (13.11). */
export function waitlistOf(part: CommunitiesPart, eventId: string): SimRsvp[] {
  return rsvpsOf(part, eventId)
    .filter((r) => r.status === 'waitlist')
    .sort(
      (a, b) =>
        msOf(a.queuedAt ?? a.joinedAt) - msOf(b.queuedAt ?? b.joinedAt) ||
        a.userId.localeCompare(b.userId),
    );
}

/** 1 for the first on the waitlist; null when not on it. */
export function waitlistPosition(part: CommunitiesPart, eventId: string, userId: string) {
  const index = waitlistOf(part, eventId).findIndex((r) => r.userId === userId);
  return index < 0 ? null : index + 1;
}

// ---------------------------------------------------------------------------------------------
// Show my name

/** Whether 12.14 still has to ask this person: once, at the first Going or Request to join. */
export const needsNameAsk = (part: CommunitiesPart, userId: string) => !(userId in part.nameAnswer);

/** Whether their name shows on event pages: one answer for every community, hidden until given. */
export const showsName = (part: CommunitiesPart, userId: string): boolean =>
  part.nameAnswer[userId] ?? false;

/** The answer to 12.14. Closing it is hidden, and it never asks again. */
export function answerNameAsk(
  part: CommunitiesPart,
  userId: string,
  show: boolean,
): CommunitiesPart {
  return needsNameAsk(part, userId) ? setShowName(part, userId, show) : part;
}

/** Show my name (12.9), for every community. Answering it counts as asked. */
export const setShowName = (
  part: CommunitiesPart,
  userId: string,
  show: boolean,
): CommunitiesPart => ({ ...part, nameAnswer: { ...part.nameAnswer, [userId]: show } });

// ---------------------------------------------------------------------------------------------
// Following, joining and leaving

export type Refusal = { ok: false; reason: string };
export type Done<T = object> = { ok: true } & T;
export type Act<T = object> = {
  part: CommunitiesPart;
  inbox?: InboxPart;
  result: Done<T> | Refusal;
};

const refuse = (part: CommunitiesPart, reason: string): Act<never> => ({
  part,
  result: { ok: false, reason },
});

const withoutMembership = (part: CommunitiesPart, communityId: string, userId: string) =>
  part.memberships.filter((m) => !(m.communityId === communityId && m.userId === userId));

/** Join: counts as a member and turns alerts on. A follower's alert settings are kept (12.8). */
export function join(part: CommunitiesPart, communityId: string, userId: string, now: number): Act {
  if (!communityOf(part, communityId)) return refuse(part, 'not_found');
  const was = membershipOf(part, communityId, userId);
  if (was?.kind === 'member') return { part, result: { ok: true } };
  const member: SimMembership = {
    communityId,
    userId,
    kind: 'member',
    since: iso(now),
    alerts: was?.alerts ?? { events: true, announcements: true },
  };
  return {
    part: { ...part, memberships: [...withoutMembership(part, communityId, userId), member] },
    result: { ok: true },
  };
}

/** Follow: event alerts only, not counted as a member. A member who follows stays a member. */
export function follow(
  part: CommunitiesPart,
  communityId: string,
  userId: string,
  now: number,
): Act {
  if (!communityOf(part, communityId)) return refuse(part, 'not_found');
  if (membershipOf(part, communityId, userId)) return { part, result: { ok: true } };
  const follower: SimMembership = {
    communityId,
    userId,
    kind: 'follower',
    since: iso(now),
    alerts: { events: true, announcements: true },
  };
  return { part: { ...part, memberships: [...part.memberships, follower] }, result: { ok: true } };
}

/**
 * Leave or unfollow: alerts stop and they no longer count. Places at events stay until cancelled
 * (12.10). An organiser cannot leave: that goes through the Commotion team.
 */
export function leave(part: CommunitiesPart, communityId: string, userId: string): Act {
  if (isOrganiser(part, communityId, userId)) return refuse(part, 'organiser');
  return {
    part: { ...part, memberships: withoutMembership(part, communityId, userId) },
    result: { ok: true },
  };
}

/** A switch in 12.9: changes at once. */
export function setAlerts(
  part: CommunitiesPart,
  communityId: string,
  userId: string,
  alerts: Partial<SimMembership['alerts']>,
): Act {
  const was = membershipOf(part, communityId, userId);
  if (!was) return refuse(part, 'not_member');
  const next = { ...was, alerts: { ...was.alerts, ...alerts } };
  return {
    part: {
      ...part,
      memberships: part.memberships.map((m) => (m === was ? next : m)),
    },
    result: { ok: true },
  };
}

/** Members, accounts and invented. Member lists are never shown, only the count. */
export function memberCount(part: CommunitiesPart, communityId: string): number {
  const community = communityOf(part, communityId);
  return (
    (community?.others.members ?? 0) +
    part.memberships.filter((m) => m.communityId === communityId && m.kind === 'member').length
  );
}

// ---------------------------------------------------------------------------------------------
// Invite links

export const inviteLink = (code: string) => `https://thecommotion.app/i/${code}`;

export const inviteOf = (part: CommunitiesPart, code: string) =>
  part.invites.find((i) => i.code === code);

/** Opening an invite and signing in: already a member, with the welcome line to show once. */
export function joinFromInvite(
  part: CommunitiesPart,
  code: string,
  userId: string,
  now: number,
): Act<{ communityId: string }> {
  const invite = inviteOf(part, code);
  if (!invite) return refuse(part, 'not_found');
  const joined = join(part, invite.communityId, userId, now);
  if (!joined.result.ok) return refuse(part, joined.result.reason);
  const welcome = part.welcome[userId] ?? [];
  return {
    part: {
      ...joined.part,
      welcome: {
        ...joined.part.welcome,
        [userId]: welcome.includes(invite.communityId) ? welcome : [...welcome, invite.communityId],
      },
    },
    result: { ok: true, communityId: invite.communityId },
  };
}

/** The welcome line (12.5) has shown. */
export function welcomeShown(
  part: CommunitiesPart,
  communityId: string,
  userId: string,
): CommunitiesPart {
  const welcome = part.welcome[userId];
  if (!welcome?.includes(communityId)) return part;
  return {
    ...part,
    welcome: { ...part.welcome, [userId]: welcome.filter((id) => id !== communityId) },
  };
}

/** An organiser's invite link: one per community, made the first time it is shared. */
export function inviteFor(
  part: CommunitiesPart,
  communityId: string,
  userId: string,
  now: number,
): Act<{ code: string }> {
  if (!isOrganiser(part, communityId, userId)) return refuse(part, 'not_organiser');
  const have = part.invites.find((i) => i.communityId === communityId);
  if (have) return { part, result: { ok: true, code: have.code } };
  const code = `${communityId}-${part.seq + 1}`;
  return {
    part: {
      ...part,
      seq: part.seq + 1,
      invites: [...part.invites, { code, communityId, createdBy: userId, at: iso(now) }],
    },
    result: { ok: true, code },
  };
}

// ---------------------------------------------------------------------------------------------
// RSVP

export type RsvpResult = { status: SimRsvp['status']; position: number | null };

/** Pushes to some people, in one go. */
function pushAll(
  inbox: InboxPart,
  userIds: readonly string[],
  push: {
    title: string;
    body: string;
    link: string | null;
    about?: string;
    kind?: 'event' | 'walk_in';
    personId?: string;
  },
  now: number,
): InboxPart {
  return userIds.reduce(
    (box, userId) => sendPush(box, { userId, kind: 'community', ...push }, now),
    inbox,
  );
}

/** What a person can still give up. */
const HOLDS: readonly string[] = ['going', 'held', 'waitlist', 'pending'];

const eventLink = (eventId: string) => `/communities/event/${eventId}`;
const communityLink = (communityId: string) => `/communities/${communityId}`;
/** The hosts' own page of it. */
export const manageLink = (communityId: string, eventId: string) =>
  `/organiser/${communityId}/event/${eventId}`;

function setRsvp(
  part: CommunitiesPart,
  eventId: string,
  userId: string,
  status: SimRsvp['status'],
  now: number,
  queued = false,
): CommunitiesPart {
  const was = rsvpOf(part, eventId, userId);
  const at = iso(now);
  const row: SimRsvp = was
    ? {
        ...was,
        status,
        changedAt: at,
        // Back from cancelled: a new place in the queue.
        joinedAt: was.status === 'cancelled' || was.status === 'declined' ? at : was.joinedAt,
        queuedAt: status === 'waitlist' ? (queued ? at : (was.queuedAt ?? at)) : null,
        walkIn: false,
        again: was.again || (was.status === 'cancelled' && status !== 'cancelled'),
      }
    : {
        eventId,
        userId,
        status,
        joinedAt: at,
        queuedAt: status === 'waitlist' ? at : null,
        changedAt: at,
      };
  return {
    ...part,
    rsvps: [...part.rsvps.filter((r) => !(r.eventId === eventId && r.userId === userId)), row],
  };
}

/**
 * The event button's main tap: Going where there is a place, Join waitlist where it is full, and
 * Request to join where the organiser approves each person. Two taps on the last place: the
 * first gets it, the second joins the waitlist.
 */
export function rsvp(
  part: CommunitiesPart,
  eventId: string,
  userId: string,
  now: number,
): Act<RsvpResult> {
  const event = eventOf(part, eventId);
  if (!event) return refuse(part, 'not_found');
  if (isOrganiser(part, event.communityId, userId)) return refuse(part, 'host');
  if (eventState(event, now) !== 'confirmed') return refuse(part, 'not_open');
  if (now >= msOf(event.startsAt)) return refuse(part, 'started');
  const was = rsvpOf(part, eventId, userId);
  if (was && HOLDS.includes(was.status)) {
    return {
      part,
      result: { ok: true, status: was.status, position: waitlistPosition(part, eventId, userId) },
    };
  }
  if (was?.status === 'declined') return refuse(part, 'declined');
  const status: SimRsvp['status'] = event.approval
    ? 'pending'
    : placesLeft(part, event) > 0
      ? 'going'
      : 'waitlist';
  const next = setRsvp(part, eventId, userId, status, now);
  return {
    part: next,
    result: { ok: true, status, position: waitlistPosition(next, eventId, userId) },
  };
}

const scannedIn = (part: CommunitiesPart, eventId: string, userId: string) =>
  part.attendance.some((a) => a.eventId === eventId && a.userId === userId);

/** Whether a place can be taken by walking in: where they are on, from 30 minutes before the start. */
export const walkInOpen = (event: SimCommunityEvent, now: number) =>
  event.walkIns && eventState(event, now) === 'confirmed' && inScanWindow(event, now);

/**
 * Walk in: a place at once, with no approval, while the event is on and there is room. The people
 * on the waitlist go first. The organisers get a notice with who it is.
 */
export function walkIn(
  part: CommunitiesPart,
  inbox: InboxPart,
  eventId: string,
  userId: string,
  firstName: string,
  now: number,
): Act {
  const event = eventOf(part, eventId);
  if (!event) return refuse(part, 'not_found');
  if (isOrganiser(part, event.communityId, userId)) return refuse(part, 'host');
  if (event.status !== 'confirmed') return refuse(part, 'not_open');
  const was = rsvpOf(part, eventId, userId)?.status;
  if (was === 'declined') return refuse(part, 'declined');
  if (was === 'going' || was === 'held') return { part, result: { ok: true } };
  if (!event.walkIns) return refuse(part, 'no_walk_ins');
  if (!inScanWindow(event, now)) return refuse(part, 'not_on');
  const moved = moveUp(part, inbox, event, now);
  if (rsvpOf(moved.part, eventId, userId)?.status === 'going') {
    return { ...moved, result: { ok: true } };
  }
  if (placesLeft(moved.part, event) === 0) return refuse(part, 'full');
  const placed = setRsvp(moved.part, eventId, userId, 'going', now);
  return {
    part: {
      ...placed,
      rsvps: placed.rsvps.map((r) =>
        r.eventId === eventId && r.userId === userId ? { ...r, walkIn: true } : r,
      ),
    },
    inbox: pushAll(
      moved.inbox,
      part.roles
        .filter((r) => r.communityId === event.communityId && r.userId !== userId)
        .map((r) => r.userId),
      {
        title: `${firstName} is walking in`,
        body: `${event.title}.`,
        link: manageLink(event.communityId, eventId),
        kind: 'walk_in',
        personId: userId,
      },
      now,
    ),
    result: { ok: true },
  };
}

/** Moves the waitlist up while there are places, with a push to each person who gets one. */
export function moveUp(
  part: CommunitiesPart,
  inbox: InboxPart,
  event: SimCommunityEvent,
  now: number,
): { part: CommunitiesPart; inbox: InboxPart } {
  let next = part;
  let box = inbox;
  while (placesLeft(next, event) > 0) {
    const first = waitlistOf(next, event.id)[0];
    if (!first) break;
    next = setRsvp(next, event.id, first.userId, 'going', now);
    box = pushAll(
      box,
      [first.userId],
      {
        title: 'You have a place',
        body: `A place opened at ${event.title}. You are going.`,
        link: eventLink(event.id),
        about: event.id,
        kind: 'event',
      },
      now,
    );
  }
  return { part: next, inbox: box };
}

/**
 * Cancel a place, leave the waitlist or take back a request: anyone, until the start. A place
 * given up goes to the first on the waitlist, who gets a push.
 */
export function cancelRsvp(
  part: CommunitiesPart,
  inbox: InboxPart,
  eventId: string,
  userId: string,
  now: number,
): Act {
  const event = eventOf(part, eventId);
  const was = rsvpOf(part, eventId, userId);
  if (!event || !was || !HOLDS.includes(was.status)) {
    return refuse(part, 'not_going');
  }
  // A place taken by walking in can go back while the event is on, until the scan.
  const canGiveBack =
    was.walkIn === true && now < msOf(event.endsAt) && !scannedIn(part, eventId, userId);
  if (now >= msOf(event.startsAt) && !canGiveBack) return refuse(part, 'started');
  const cancelled = setRsvp(part, eventId, userId, 'cancelled', now);
  const hadPlace = was.status === 'going' || was.status === 'held';
  if (!hadPlace || eventState(event, now) !== 'confirmed') {
    return { part: cancelled, inbox, result: { ok: true } };
  }
  const moved = moveUp(cancelled, inbox, event, now);
  return { ...moved, result: { ok: true } };
}

/**
 * Somebody now runs the community: what they hold at its events to come is given up, and each place
 * goes to the first on the waitlist.
 */
export function hostGivesUp(
  part: CommunitiesPart,
  inbox: InboxPart,
  communityId: string,
  userId: string,
  now: number,
): { part: CommunitiesPart; inbox: InboxPart } {
  let next = { part, inbox };
  for (const event of part.events) {
    if (event.communityId !== communityId || now >= msOf(event.startsAt)) continue;
    const {
      part: given,
      inbox: box,
      result,
    } = cancelRsvp(next.part, next.inbox, event.id, userId, now);
    if (result.ok) next = { part: given, inbox: box ?? next.inbox };
  }
  return next;
}

// ---------------------------------------------------------------------------------------------
// Organisers: approval events (13.10 to 13.12)

export type Answer = 'approve' | 'waitlist' | 'decline';

/**
 * The organiser answers one request. Approve while there is room; once full, Waitlist puts them
 * on it in the order approved. Either way they get a push. Organisers see names, never numbers.
 */
export function answerRequest(
  part: CommunitiesPart,
  inbox: InboxPart,
  eventId: string,
  personId: string,
  answer: Answer,
  organiserId: string,
  now: number,
): Act {
  const event = eventOf(part, eventId);
  if (!event) return refuse(part, 'not_found');
  if (!isOrganiser(part, event.communityId, organiserId)) return refuse(part, 'not_organiser');
  if (rsvpOf(part, eventId, personId)?.status !== 'pending') return refuse(part, 'no_request');
  if (now >= msOf(event.startsAt)) return refuse(part, 'started');
  if (answer === 'approve' && placesLeft(part, event) === 0) return refuse(part, 'full');
  const status = answer === 'approve' ? 'going' : answer === 'waitlist' ? 'waitlist' : 'declined';
  const next = setRsvp(part, eventId, personId, status, now, true);
  const body =
    status === 'going'
      ? `You are going to ${event.title}.`
      : status === 'waitlist'
        ? `${event.title} is full. You are on the waitlist.`
        : `The organisers could not give you a place at ${event.title}.`;
  return {
    part: next,
    inbox: pushAll(
      inbox,
      [personId],
      { title: event.title, body, link: eventLink(eventId), kind: 'event' },
      now,
    ),
    result: { ok: true },
  };
}

/** Requests not answered by the start close (13.10): read as closed, not stored. */
export const requestClosed = (event: SimCommunityEvent, rsvpRow: SimRsvp, now: number) =>
  rsvpRow.status === 'pending' && now >= msOf(event.startsAt);

// ---------------------------------------------------------------------------------------------
// Organisers: posting, changing and cancelling (13.5, 13.8, 13.9)

export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 400;
export const NOTE_MAX = 300;
/** Postings of one community in 24 hours, a repeating run counted once. */
export const POSTS_A_DAY = 10;

export type EventInput = {
  /** The id its form made, which the first event of it gets. */
  id?: string;
  communityId: string;
  cafeId: string;
  title: string;
  description: string;
  startsAt: number;
  endsAt: number;
  capacity: number;
  audience: EventAudience;
  approval?: boolean;
  walkIns?: boolean;
  repeat: EventRepeat;
  note: string;
};

/** Why a time cannot be picked at a café, or null when it can: any café, in the hours it confirmed. */
export function timeProblem(cafeId: string, startsAt: number, endsAt: number, now: number) {
  const cafe = CITY_CAFES.find((c) => c.id === cafeId);
  if (!cafe) return 'not_partner';
  if (endsAt <= startsAt) return 'ends_before_start';
  if (startsAt <= now) return 'in_the_past';
  // The hours rule lives in lib/eventHours, which the organiser's picker reads too.
  return insideHours(cafe, startsAt, endsAt) ? null : 'cafe_closed';
}

const capacityOk = (n: number) => Number.isInteger(n) && n >= CAPACITY_MIN && n <= CAPACITY_MAX;

function addMonths(ms: number, months: number): number {
  const { year, month, date, hour, minute } = lahore(ms);
  return lahoreMoment(year, month + months, date, hour, minute);
}

/** What posting it answered, also when the same form comes again. */
const postedAnswer = (part: CommunitiesPart, event: SimCommunityEvent): Done<Posted> => ({
  ok: true,
  eventIds: part.events
    .filter((e) => e.id === event.id || (e.seriesId !== null && e.seriesId === event.seriesId))
    .map((e) => e.id),
  live: event.asked === false,
  answerBy: event.asked === false ? null : event.answerBy,
});

/**
 * Post an event. A café with a punch card has 48 hours to answer; at one without, it is live at once. A
 * repeating one makes a run. The same form sent again is the event that is there.
 */
export function postEvent(
  part: CommunitiesPart,
  input: EventInput,
  organiserId: string,
  now: number,
): Act<Posted> {
  if (!isOrganiser(part, input.communityId, organiserId)) return refuse(part, 'not_organiser');
  const sent = input.id === undefined ? undefined : eventOf(part, input.id);
  if (sent) {
    return sent.communityId === input.communityId
      ? { part, result: postedAnswer(part, sent) }
      : refuse(part, 'not_found');
  }
  if (!input.title.trim()) return refuse(part, 'no_title');
  if (input.title.trim().length > TITLE_MAX) return refuse(part, 'title');
  if (input.description.trim().length > DESCRIPTION_MAX) return refuse(part, 'description');
  if (input.note.trim().length > NOTE_MAX) return refuse(part, 'note');
  if (!capacityOk(input.capacity)) return refuse(part, 'capacity');
  const problem = timeProblem(input.cafeId, input.startsAt, input.endsAt, now);
  if (problem) return refuse(part, problem);
  const today = part.events.filter(
    (e) => e.communityId === input.communityId && e.postedAt && now - msOf(e.postedAt) < DAY_MS,
  );
  if (new Set(today.map((e) => e.seriesId ?? e.id)).size >= POSTS_A_DAY) return refuse(part, 'day');
  const asked = isAsked(input.cafeId);
  const run = REPEAT_RUN[input.repeat];
  let next = part;
  let seriesId: string | null = null;
  if (run > 1) [seriesId, next] = nextId(next, 's');
  const ids: string[] = [];
  for (let i = 0; i < run; i++) {
    const shift = (ms: number) =>
      input.repeat === 'monthly' ? addMonths(ms, i) : ms + i * 7 * DAY_MS;
    let id = input.id;
    if (i > 0 || id === undefined) [id, next] = nextId(next, 'e');
    ids.push(id);
    next = {
      ...next,
      events: [
        ...next.events,
        {
          id,
          communityId: input.communityId,
          cafeId: input.cafeId,
          title: input.title.trim(),
          description: input.description.trim(),
          startsAt: iso(shift(input.startsAt)),
          endsAt: iso(shift(input.endsAt)),
          capacity: input.capacity,
          audience: input.audience,
          approval: input.approval ?? input.audience === 'women',
          walkIns: input.walkIns ?? false,
          repeat: input.repeat,
          seriesId,
          status: asked ? 'requested' : 'confirmed',
          asked,
          postedAt: iso(now),
          proposedBy: organiserId,
          // It is for the café that is asked.
          note: asked ? input.note.trim() : '',
          requestedAt: iso(now),
          // The run is answered once: by its first start at the latest.
          answerBy: iso(Math.min(now + ANSWER_WITHIN_MS, input.startsAt)),
          answeredAt: null,
          answeredBy: null,
          declineReason: null,
          perk: 'none',
          change: null,
          cancelledAt: null,
          cancelledBy: null,
          cancelReason: null,
          others: { going: 0, checkedIn: 0, walkIns: 0 },
        },
      ],
    };
  }
  return { part: next, result: postedAnswer(next, eventOf(next, ids[0]!)!) };
}

export type EventEdit = {
  capacity?: number;
  description?: string;
  /** A new time or café: a new request where the café has a card. */
  cafeId?: string;
  startsAt?: number;
  endsAt?: number;
  walkIns?: boolean;
};

/** Whether time and café are locked: the last 3 hours before the start. */
export const isLocked = (event: SimCommunityEvent, now: number) =>
  now >= msOf(event.startsAt) - LOCK_BEFORE_MS;

/**
 * Change an event (13.8). Places and description change at once, never below the people going;
 * more places move the waitlist up at once. A new time or café is a new request where the café has a
 * card, and the old one stands until it says yes. Where it has none nobody is asked: it moves at once, a
 * request that waits is taken back, and an event no café had accepted yet is live. Time and café are
 * locked in the last 3 hours.
 */
export function changeEvent(
  part: CommunitiesPart,
  inbox: InboxPart,
  eventId: string,
  edit: EventEdit,
  organiserId: string,
  now: number,
): Act<{ requested: boolean }> {
  const event = eventOf(part, eventId);
  if (!event) return refuse(part, 'not_found');
  if (!isOrganiser(part, event.communityId, organiserId)) return refuse(part, 'not_organiser');
  const state = eventState(event, now);
  if (state !== 'confirmed' && state !== 'requested') return refuse(part, 'not_open');
  if (edit.capacity !== undefined) {
    if (!capacityOk(edit.capacity)) return refuse(part, 'capacity');
    const taken = goingCount(part, event) + heldCount(part, event) + walkInCount(part, event);
    if (edit.capacity < taken) {
      return refuse(part, 'below_going');
    }
  }
  const cafeId = edit.cafeId ?? event.cafeId;
  const startsAt = edit.startsAt ?? msOf(event.startsAt);
  const endsAt = edit.endsAt ?? msOf(event.endsAt);
  const moves =
    cafeId !== event.cafeId || startsAt !== msOf(event.startsAt) || endsAt !== msOf(event.endsAt);
  if (moves) {
    if (isLocked(event, now)) return refuse(part, 'locked');
    const problem = timeProblem(cafeId, startsAt, endsAt, now);
    if (problem) return refuse(part, problem);
  }
  let changed: SimCommunityEvent = {
    ...event,
    capacity: edit.capacity ?? event.capacity,
    description: edit.description?.trim() ?? event.description,
    walkIns: edit.walkIns ?? event.walkIns,
  };
  // Nobody has to be asked.
  const atOnce = moves && !isAsked(cafeId);
  if (atOnce) {
    changed = {
      ...changed,
      cafeId,
      startsAt: iso(startsAt),
      endsAt: iso(endsAt),
      status: 'confirmed',
      asked: false,
      change: null,
      // A perk is what a café with a card gives.
      perk: 'none',
      answeredAt: null,
      answeredBy: null,
      declineReason: null,
    };
  } else if (moves && state === 'requested') {
    // Not accepted yet: the request itself changes, and the café's 48 hours start again.
    changed = {
      ...changed,
      cafeId,
      startsAt: iso(startsAt),
      endsAt: iso(endsAt),
      requestedAt: iso(now),
      answerBy: iso(Math.min(now + ANSWER_WITHIN_MS, startsAt)),
    };
  } else if (moves) {
    changed = {
      ...changed,
      change: {
        cafeId,
        startsAt: iso(startsAt),
        endsAt: iso(endsAt),
        requestedAt: iso(now),
        answerBy: iso(Math.min(now + ANSWER_WITHIN_MS, msOf(event.startsAt), startsAt)),
      },
    };
  }
  let next: CommunitiesPart = {
    ...part,
    events: part.events.map((e) => (e.id === eventId ? changed : e)),
  };
  let box = inbox;
  if (changed.capacity > event.capacity && state === 'confirmed') {
    ({ part: next, inbox: box } = moveUp(next, box, changed, now));
  }
  if (atOnce && state === 'confirmed') box = tellMoved(next, box, changed, now);
  return { part: next, inbox: box, result: { ok: true, requested: moves && !atOnce } };
}

/** People with a place, on the waitlist or asking hear of a new time or café. */
const tellMoved = (
  part: CommunitiesPart,
  inbox: InboxPart,
  event: SimCommunityEvent,
  now: number,
): InboxPart =>
  pushAll(
    inbox,
    peopleWaitingOn(part, event.id),
    {
      title: event.title,
      body: 'The time or café changed.',
      link: eventLink(event.id),
      kind: 'event',
    },
    now,
  );

/** Everyone holding a place, a waitlist spot or a request. */
const peopleWaitingOn = (part: CommunitiesPart, eventId: string) =>
  rsvpsOf(part, eventId)
    .filter((r) => HOLDS.includes(r.status))
    .map((r) => r.userId);

/**
 * Cancel an event (13.9): it cannot be undone. Everyone going or waiting gets a push. For a
 * repeating event, 'rest' cancels this one and all that are left of the run. The organisers do it, or
 * the team (`TEAM`), whose reason only the organisers read.
 */
export function cancelEvent(
  part: CommunitiesPart,
  inbox: InboxPart,
  eventId: string,
  organiserId: string,
  reason: string,
  scope: 'one' | 'rest',
  now: number,
): Act<{ cancelled: string[] }> {
  const event = eventOf(part, eventId);
  if (!event) return refuse(part, 'not_found');
  const byTeam = organiserId === TEAM;
  if (!byTeam && !isOrganiser(part, event.communityId, organiserId)) {
    return refuse(part, 'not_organiser');
  }
  const state = eventState(event, now);
  if (state !== 'confirmed' && state !== 'requested') return refuse(part, 'not_open');
  const targets = part.events.filter(
    (e) =>
      e.id === eventId ||
      (scope === 'rest' &&
        event.seriesId !== null &&
        e.seriesId === event.seriesId &&
        msOf(e.startsAt) > msOf(event.startsAt) &&
        ['confirmed', 'requested'].includes(eventState(e, now))),
  );
  const ids = new Set(targets.map((e) => e.id));
  const at = iso(now);
  let box = inbox;
  for (const target of targets) {
    box = pushAll(
      box,
      peopleWaitingOn(part, target.id),
      {
        title: `${target.title} is cancelled`,
        body: byTeam
          ? 'Commotion cancelled this event.'
          : reason.trim() || 'The organisers cancelled this event.',
        link: eventLink(target.id),
        kind: 'event',
        about: target.id,
      },
      now,
    );
  }
  if (byTeam) {
    box = pushAll(
      box,
      part.roles.filter((r) => r.communityId === event.communityId).map((r) => r.userId),
      {
        title: `${event.title} is cancelled`,
        body: `Commotion cancelled ${targets.length > 1 ? 'these events' : 'this event'}: ${reason.trim()}`,
        link: eventLink(eventId),
        kind: 'event',
        about: eventId,
      },
      now,
    );
  }
  return {
    part: {
      ...part,
      events: part.events.map((e) =>
        ids.has(e.id)
          ? {
              ...e,
              status: 'cancelled',
              cancelledAt: at,
              cancelledBy: organiserId,
              cancelReason: reason.trim() || null,
            }
          : e,
      ),
    },
    inbox: box,
    result: { ok: true, cancelled: [...ids] },
  };
}

// ---------------------------------------------------------------------------------------------
// The host café answers (14.3, 17.1)

/** The requests a café has to answer: new events and new times, not lapsed. Soonest first. */
export function openRequestsAt(part: CommunitiesPart, cafeId: string, now: number) {
  return part.events
    .filter((e) => {
      if (e.change) return e.change.cafeId === cafeId && now < changeDeadline(e)!;
      return e.cafeId === cafeId && eventState(e, now) === 'requested';
    })
    .filter((e) => !e.seriesId || firstOfSeries(part, e).id === e.id)
    .sort((a, b) => msOf(a.startsAt) - msOf(b.startsAt));
}

function firstOfSeries(part: CommunitiesPart, event: SimCommunityEvent): SimCommunityEvent {
  if (!event.seriesId) return event;
  // One that moved to a café without a card is no longer asked about.
  const run = part.events.filter((e) => e.seriesId === event.seriesId && e.asked !== false);
  return run.sort((a, b) => msOf(a.startsAt) - msOf(b.startsAt))[0] ?? event;
}

export type CafeAnswer = { accept: true; perk: EventPerk } | { accept: false; reason: string };

/**
 * Accept or decline a request, on the owner's phone or the counter phone with an owner's PIN.
 * The first answer counts; a later one hears who answered and when. A repeating event is
 * answered once for the run. Only the café sets the perk.
 */
export function answerEvent(
  part: CommunitiesPart,
  inbox: InboxPart,
  eventId: string,
  answer: CafeAnswer,
  ownerId: string,
  now: number,
): Act<{ already: { by: string; at: string } | null }> {
  const event = eventOf(part, eventId);
  if (!event) return refuse(part, 'not_found');
  const at = iso(now);
  const organisers = part.roles
    .filter((r) => r.communityId === event.communityId)
    .map((r) => r.userId);
  const cafeName = (id: string) => CITY_CAFES.find((c) => c.id === id)?.name ?? 'The café';

  if (!ownsCafe(event.change?.cafeId ?? event.cafeId, ownerId)) return refuse(part, 'not_owner');

  if (event.change) {
    if (now >= changeDeadline(event)!) {
      return refuse(part, 'lapsed');
    }
    const change = event.change;
    const changed: SimCommunityEvent = answer.accept
      ? {
          ...event,
          cafeId: change.cafeId,
          startsAt: change.startsAt,
          endsAt: change.endsAt,
          change: null,
          asked: true,
          perk: answer.perk,
          answeredAt: at,
          answeredBy: ownerId,
        }
      : { ...event, change: null };
    let box = pushAll(
      inbox,
      organisers,
      {
        title: event.title,
        body: answer.accept
          ? `${cafeName(change.cafeId)} accepted the new time.`
          : `${cafeName(change.cafeId)} declined the new time. The old one stands.`,
        link: eventLink(eventId),
      },
      now,
    );
    if (answer.accept) box = tellMoved(part, box, event, now);
    return {
      part: { ...part, events: part.events.map((e) => (e.id === eventId ? changed : e)) },
      inbox: box,
      result: { ok: true, already: null },
    };
  }

  const state = eventState(event, now);
  if (state === 'lapsed') return refuse(part, 'lapsed');
  if (state !== 'requested') {
    return event.answeredBy && event.answeredAt
      ? { part, result: { ok: true, already: { by: event.answeredBy, at: event.answeredAt } } }
      : refuse(part, 'not_open');
  }
  const run = new Set(
    event.seriesId
      ? part.events
          .filter((e) => e.seriesId === event.seriesId && e.status === 'requested')
          .map((e) => e.id)
      : [eventId],
  );
  const reason = answer.accept ? null : answer.reason.trim() || null;
  return {
    part: {
      ...part,
      events: part.events.map((e) =>
        run.has(e.id)
          ? {
              ...e,
              status: answer.accept ? 'confirmed' : 'declined',
              perk: answer.accept ? answer.perk : 'none',
              answeredAt: at,
              answeredBy: ownerId,
              declineReason: reason,
            }
          : e,
      ),
    },
    inbox: pushAll(
      inbox,
      organisers,
      {
        title: event.title,
        body: answer.accept
          ? `${cafeName(event.cafeId)} accepted your event.`
          : `${cafeName(event.cafeId)} declined your event.`,
        link: answer.accept ? eventLink(eventId) : communityLink(event.communityId),
      },
      now,
    ),
    result: { ok: true, already: null },
  };
}

// ---------------------------------------------------------------------------------------------
// The page and announcements (13.2 to 13.4)

/** A WhatsApp group invite link. */
export const isWhatsAppGroupLink = (link: string) =>
  /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{10,}$/.test(link.trim());

/** Edit the page: the name is fixed. Changes show at once. */
export function editPage(
  part: CommunitiesPart,
  communityId: string,
  edit: PageInput,
  organiserId: string,
): Act {
  const community = communityOf(part, communityId);
  if (!community) return refuse(part, 'not_found');
  if (!isOrganiser(part, communityId, organiserId)) return refuse(part, 'not_organiser');
  if (edit.about !== undefined && edit.about.length > ABOUT_MAX) return refuse(part, 'about');
  if (edit.kind !== undefined && (!edit.kind.trim() || edit.kind.length > KIND_MAX)) {
    return refuse(part, 'kind');
  }
  if (edit.photos && edit.photos.length > PHOTOS_MAX) return refuse(part, 'photos');
  // Somebody else changed them while this page was open.
  if (edit.had && edit.had.join() !== community.photos.map((p) => p.path).join()) {
    return refuse(part, 'changed');
  }
  const photos = edit.photos?.map(
    ({ path, uri }, i) =>
      community.photos.find((p) => p.path === path) ?? {
        path: `${communityId}/${part.seq + 1}-${i}`,
        uri,
      },
  );
  const whatsapp = edit.whatsapp === undefined ? community.whatsapp : edit.whatsapp?.trim() || null;
  if (whatsapp && !isWhatsAppGroupLink(whatsapp)) return refuse(part, 'whatsapp');
  return {
    part: {
      ...part,
      seq: part.seq + 1,
      communities: part.communities.map((c) =>
        c.id === communityId
          ? {
              ...c,
              kind: edit.kind?.trim() ?? c.kind,
              about: edit.about?.trim() ?? c.about,
              photos: photos ?? c.photos,
              ...(edit.mark === undefined ? {} : { mark: edit.mark && edit.mark.uri }),
              whatsapp,
            }
          : c,
      ),
    },
    result: { ok: true },
  };
}

/** Who an announcement reaches: members, and followers with announcement alerts on. */
export function announcementReach(part: CommunitiesPart, communityId: string) {
  const community = communityOf(part, communityId);
  const here = part.memberships.filter((m) => m.communityId === communityId);
  return {
    members: memberCount(part, communityId),
    followers:
      (community?.others.followers ?? 0) +
      here.filter((m) => m.kind === 'follower' && m.alerts.announcements).length,
    /** The accounts that get a push. */
    pushTo: here.filter((m) => m.alerts.announcements).map((m) => m.userId),
  };
}

/** When the community may post its next announcement; null when it may now. One a day. */
export function nextAnnouncementAt(
  part: CommunitiesPart,
  communityId: string,
  now: number,
): number | null {
  const today = dayKey(now);
  const posted = part.announcements.some(
    (a) => a.communityId === communityId && a.kind === 'post' && dayKey(msOf(a.at)) === today,
  );
  return posted ? dayStart(now) + DAY_MS : null;
}

/**
 * Post an announcement: up to 300 characters, optionally about one event. It stays on the page
 * and goes out as a push. One a day; a deleted one still counted, as its push went out.
 */
export function announce(
  part: CommunitiesPart,
  inbox: InboxPart,
  communityId: string,
  text: string,
  eventId: string | null,
  organiserId: string,
  now: number,
): Act<{ id: string; members: number; followers: number }> {
  const community = communityOf(part, communityId);
  if (!community) return refuse(part, 'not_found');
  if (!isOrganiser(part, communityId, organiserId)) return refuse(part, 'not_organiser');
  const body = text.trim();
  if (!body || body.length > ANNOUNCEMENT_MAX) return refuse(part, 'length');
  if (eventId && eventOf(part, eventId)?.communityId !== communityId) return refuse(part, 'event');
  if (nextAnnouncementAt(part, communityId, now) !== null) return refuse(part, 'one_a_day');
  const [id, next] = nextId(part, 'a');
  const reach = announcementReach(part, communityId);
  return {
    part: {
      ...next,
      announcements: [
        ...next.announcements,
        {
          id,
          communityId,
          authorId: organiserId,
          text: body,
          eventId,
          kind: 'post',
          at: iso(now),
          deletedAt: null,
        },
      ],
    },
    inbox: pushAll(
      inbox,
      reach.pushTo.filter((u) => u !== organiserId),
      {
        title: community.name,
        body,
        link: eventId ? eventLink(eventId) : communityLink(communityId),
      },
      now,
    ),
    result: { ok: true, id, members: reach.members, followers: reach.followers },
  };
}

/** Takes an announcement off the page. A push already sent cannot be called back. */
export function deleteAnnouncement(
  part: CommunitiesPart,
  announcementId: string,
  organiserId: string,
  now: number,
): Act {
  const found = part.announcements.find((a) => a.id === announcementId && !a.deletedAt);
  if (!found) return refuse(part, 'not_found');
  if (!isOrganiser(part, found.communityId, organiserId)) return refuse(part, 'not_organiser');
  return {
    part: {
      ...part,
      announcements: part.announcements.map((a) =>
        a.id === announcementId ? { ...a, deletedAt: iso(now) } : a,
      ),
    },
    result: { ok: true },
  };
}

// ---------------------------------------------------------------------------------------------
// Reports (12.11)

/**
 * The organisers are never told who reported, and nothing is hidden by it. Safety reports go first on
 * the team's list. One open report for each person and thing; the team answers none here.
 */
export function reportCommunity(
  part: CommunitiesPart,
  userId: string,
  target: { kind: 'community' | 'event'; id: string },
  reason: CommunityReportReason,
  note: string,
  now: number,
): Act {
  const known =
    target.kind === 'community' ? communityOf(part, target.id) : eventOf(part, target.id);
  if (!known || !COMMUNITY_REPORT_REASONS.includes(reason)) return refuse(part, 'not_found');
  const sent = part.reports.some(
    (r) => r.userId === userId && r.target.kind === target.kind && r.target.id === target.id,
  );
  if (sent) return { part, result: { ok: true } };
  const [id, next] = nextId(part, 'rp');
  return {
    part: {
      ...next,
      reports: [
        ...next.reports,
        {
          id,
          userId,
          target,
          reason,
          note: note.trim(),
          safety: reason === COMMUNITY_REPORT_REASONS[0],
          at: iso(now),
        },
      ],
    },
    result: { ok: true },
  };
}

// ---------------------------------------------------------------------------------------------
// Being there: the scan at the host café (9.4)

/** The event on at a café for scanning: the one that started first, if two overlap. */
export function eventOnAt(
  part: CommunitiesPart,
  cafeId: string,
  now: number,
): SimCommunityEvent | undefined {
  return part.events
    .filter((e) => e.cafeId === cafeId && e.status === 'confirmed' && inScanWindow(e, now))
    .sort((a, b) => msOf(a.startsAt) - msOf(b.startsAt))[0];
}

/**
 * What a scan at an event means for one person: on the list, a walk-in where those are on and there
 * is room, or a normal visit: not on the list, whatever the reason, or already checked in.
 */
export type EventScanKind = 'listed' | 'walkIn' | 'notOnList' | 'already';

export type EventScan = {
  event: SimCommunityEvent;
  kind: EventScanKind;
  /** Whether this scan checks them in. */
  checksIn: boolean;
  /** The perk applies only to someone it checks in. */
  perk: EventPerk;
  /** XP the event would pay: 30, or 0 with why. */
  xp: number;
  noXp: SimAttendance['noXp'];
};

/** Events today that paid XP to this person. */
function eventXpToday(part: CommunitiesPart, userId: string, now: number): number {
  const today = dayKey(now);
  return part.attendance.filter(
    (a) => a.userId === userId && a.xp > 0 && dayKey(msOf(a.at)) === today,
  ).length;
}

export function eventScanOf(
  part: CommunitiesPart,
  cafeId: string,
  userId: string,
  now: number,
  /** Whether this person may be at an event at all (./eventAccess). */
  may: (event: SimCommunityEvent) => boolean = () => true,
): EventScan | null {
  const event = eventOnAt(part, cafeId, now);
  if (!event) return null;
  const place = rsvpOf(part, event.id, userId);
  const kind: EventScanKind = scannedIn(part, event.id, userId)
    ? 'already'
    : !may(event)
      ? 'notOnList'
      : place?.status === 'going'
        ? 'listed'
        : event.walkIns && place?.status !== 'declined' && placesLeft(part, event) > 0
          ? 'walkIn'
          : 'notOnList';
  const checksIn = kind === 'listed' || kind === 'walkIn';
  const noXp: SimAttendance['noXp'] = isOrganiser(part, event.communityId, userId)
    ? 'organiser'
    : worksAt(cafeId, userId)
      ? 'staff'
      : eventXpToday(part, userId, now) >= EVENT_XP_PER_DAY
        ? 'daily_limit'
        : null;
  return {
    event,
    kind,
    checksIn,
    perk: checksIn ? event.perk : 'none',
    xp: checksIn && !noXp ? EVENT_XP : 0,
    noXp: checksIn ? noXp : null,
  };
}

/** Punches added to a visit's card on top of its drinks, each full card a reward, as the visit's. */
function bonusPunches(
  loyalty: LoyaltyPart,
  visit: SimVisit,
  extra: number,
  now: number,
): LoyaltyPart {
  if (extra <= 0) return loyalty;
  const brand = BRANDS.find((b) => b.id === visit.brandId)!;
  const card = loyalty.cards.find((c) => c.userId === visit.userId && c.brandId === brand.id)!;
  let punches = card.punches + extra;
  let seq = loyalty.seq;
  const made: SimReward[] = [];
  while (punches >= brand.slots) {
    seq += 1;
    made.push({
      id: `r${seq}`,
      userId: visit.userId,
      brandId: brand.id,
      cafeId: visit.cafeId,
      visitId: visit.id,
      item: brand.rewardItem,
      earnedAt: iso(now),
      expiresAt: iso(now + REWARD_LIFE_MS),
      redeemedAt: null,
      redeemedCafeId: null,
      redeemedStaffId: null,
      voidedAt: null,
    });
    punches -= brand.slots;
  }
  return {
    ...loyalty,
    seq,
    cards: loyalty.cards.map((c) => (c === card ? { ...c, punches } : c)),
    rewards: [...loyalty.rewards, ...made],
    visits: loyalty.visits.map((v) =>
      v.id === visit.id
        ? {
            ...v,
            punchesNet: v.punchesNet + extra - made.length * brand.slots,
            rewardIds: [...v.rewardIds, ...made.map((r) => r.id)],
          }
        : v,
    ),
  };
}

/** What being there added to a visit, for the counter's answer and 9.4. */
export type Attended = {
  eventId: string;
  walkIn: boolean;
  xp: number;
  noXp: SimAttendance['noXp'];
  bonusPunches: number;
};

/**
 * Writes being there with a visit just recorded, in the same change: the attendance (once per
 * event and person), the event's XP on the ledger, and the perk's extra punches. Undoing the
 * visit takes all three back. A visit that does not check in changes nothing.
 */
export function attendWithVisit(
  part: CommunitiesPart,
  loyalty: LoyaltyPart,
  visitId: string,
  now: number,
  may: (event: SimCommunityEvent, userId: string) => boolean = () => true,
): { part: CommunitiesPart; loyalty: LoyaltyPart; attended: Attended | null } {
  const visit = loyalty.visits.find((v) => v.id === visitId);
  if (!visit) return { part, loyalty, attended: null };
  const scan = eventScanOf(part, visit.cafeId, visit.userId, now, (e) => may(e, visit.userId));
  if (!scan?.checksIn) return { part, loyalty, attended: null };
  const at = iso(now);
  let nextLoyalty = loyalty;
  if (scan.xp > 0) {
    const cafe = CITY_CAFES.find((c) => c.id === visit.cafeId);
    const seq = loyalty.seq + 1;
    const row: XpRow = {
      id: `x${seq}`,
      userId: visit.userId,
      season: seasonKey(cafe?.city ?? 'Lahore', now),
      delta: scan.xp,
      source: 'event',
      cafeId: visit.cafeId,
      visitId: visit.id,
      at,
      reverses: null,
    };
    nextLoyalty = { ...nextLoyalty, seq, xp: [...nextLoyalty.xp, row] };
  }
  const extra = scan.perk === 'double_punch' ? visit.drinks : 0;
  nextLoyalty = bonusPunches(nextLoyalty, visit, extra, now);
  const row: SimAttendance = {
    eventId: scan.event.id,
    userId: visit.userId,
    visitId: visit.id,
    walkIn: scan.kind === 'walkIn',
    xp: scan.xp,
    noXp: scan.noXp,
    at,
  };
  return {
    part: { ...part, attendance: [...part.attendance, row] },
    loyalty: nextLoyalty,
    attended: {
      eventId: scan.event.id,
      walkIn: row.walkIn,
      xp: scan.xp,
      noXp: scan.noXp,
      bonusPunches: extra,
    },
  };
}

/** Undoing a visit takes back the being there it wrote. Its XP is reversed with the visit's. */
export function undoAttendance(part: CommunitiesPart, visitId: string): CommunitiesPart {
  if (!part.attendance.some((a) => a.visitId === visitId)) return part;
  return { ...part, attendance: part.attendance.filter((a) => a.visitId !== visitId) };
}

export const attendanceOfVisit = (part: CommunitiesPart, visitId: string) =>
  part.attendance.find((a) => a.visitId === visitId);

// ---------------------------------------------------------------------------------------------
// The community board (11.2)

export type CommunityStanding = {
  communityId: string;
  attended: number;
  events: number;
  cafeIds: string[];
  reachedAt: number;
};

/**
 * Communities by verified attendances at their events this season, never by members. Ties go to
 * whoever reached the total first.
 */
export function communityBoard(
  part: CommunitiesPart,
  city: string,
  now: number,
): CommunityStanding[] {
  const season = seasonKey(city, now);
  const rows = new Map<string, CommunityStanding>();
  const row = (communityId: string) => {
    const have = rows.get(communityId);
    if (have) return have;
    const made: CommunityStanding = {
      communityId,
      attended: 0,
      events: 0,
      cafeIds: [],
      reachedAt: 0,
    };
    rows.set(communityId, made);
    return made;
  };
  for (const seed of part.seasonBefore[season] ?? []) {
    const r = row(seed.communityId);
    r.attended += seed.attended;
    r.events += seed.events;
    for (const id of seed.cafeIds) if (!r.cafeIds.includes(id)) r.cafeIds.push(id);
    r.reachedAt = Math.max(r.reachedAt, seed.reachedAt);
  }
  for (const event of part.events) {
    if (seasonKey(city, msOf(event.startsAt)) !== season) continue;
    if (msOf(event.startsAt) < msOf(part.startedAt)) continue;
    const state = eventState(event, now);
    const started = msOf(event.startsAt) - SCAN_FROM_MS <= now;
    if (!(state === 'done' || (state === 'confirmed' && started))) continue;
    const r = row(event.communityId);
    r.events += 1;
    if (!r.cafeIds.includes(event.cafeId)) r.cafeIds.push(event.cafeId);
    const scans = part.attendance.filter((a) => a.eventId === event.id);
    r.attended += scans.length + event.others.checkedIn + event.others.walkIns;
    for (const a of scans) r.reachedAt = Math.max(r.reachedAt, msOf(a.at));
    if (event.others.checkedIn + event.others.walkIns > 0) {
      r.reachedAt = Math.max(r.reachedAt, Math.min(now, msOf(event.startsAt)));
    }
  }
  return [...rows.values()]
    .filter((r) => r.attended > 0)
    .sort(
      (a, b) =>
        b.attended - a.attended ||
        a.reachedAt - b.reachedAt ||
        a.communityId.localeCompare(b.communityId),
    );
}

/** Minutes after midnight, for the map and lists. */
export const startMinutes = (event: SimCommunityEvent) => minutesOfDay(msOf(event.startsAt));
