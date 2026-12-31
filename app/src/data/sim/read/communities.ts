// Communities and events (pages 12, 13 and 17, 9.4, 11.2, Home's next event and the map): what
// the screens read, from the communities part and the moment.
import { isHere, hasCard } from '../../../lib/cafe';
import { initials } from '../../../lib/staffCopy';
import { monthName } from '../../../lib/dates';
import { CITY, PAST_ATTENDANCE } from '../../invented';
import { walkMinutesTo } from '../../invented/explore';
import type {
  Announcement,
  CommunitiesTab,
  CommunityBoard,
  CommunityMark,
  CommunityPhoto,
  CommunityPage,
  CommunityRow,
  CommunitySettings,
  EventButtonState,
  EventCard,
  KnownEvent,
  EventCheckIn,
  EventPage,
  EventRequest,
  JoinRequest,
  LockedEvent,
  MapCafe,
  MapEvent,
  MyMembership,
  MyRsvp,
  HomeEvent,
  ManagedNeed,
  OrganiserView,
  ReportTarget,
} from '../../types';
import type { NearEvent } from '../../types/hangouts';
import { managedNeedOf } from '../../communityTypes';
import { dayOnlyCafe, endOfDay } from '../../eventDay';
import { eventsTabOf, soonestFirst } from '../../eventsTab';
import {
  announcementReach,
  attendanceOfVisit,
  attendedCount,
  communityBoard,
  communityOf,
  eventOf,
  eventState,
  inviteLink,
  inviteOf,
  goingCount,
  inScanWindow,
  isLocked,
  isOrganiser,
  membershipOf,
  memberCount,
  needsNameAsk,
  nextAnnouncementAt,
  openRequestsAt,
  personName,
  placesLeft,
  requestClosed,
  rsvpOf,
  SCAN_FROM_MS,
  TEAM,
  showsName,
  waitlistOf,
  waitlistPosition,
  walkInOpen,
} from '../rules/communities';
import {
  announcementSaysWhere,
  announcementTells,
  eventAccess,
  mayAttend,
  shownArea,
  shownDay,
  shownTitle,
  stillComing,
} from '../rules/eventAccess';
import { hasTicket } from '../rules/door';
import { paymentAt, priceOf } from '../rules/payments';
import { isVerified } from '../rules/verification';
import { requestFor } from '../rules/communityRequests';
import { DAY_MS, dayKey, dayStart, MINUTE_MS, minutesOfDay } from '../time';
import type { CommunitiesPart, SimCommunity, SimCommunityEvent, World } from '../types';
import { asCafe, cafeById, cityOf, type View } from './view';

const msOf = (at: string) => Date.parse(at);
const userOf = (world: World) => world.auth.session?.userId ?? null;

export const markOf = (c: SimCommunity): CommunityMark => ({
  id: c.id,
  name: c.name,
  kind: c.kind,
  initials: c.initials,
});

/** A café with its live rating where the city has one. */
function liveCafe(view: View, cafeId: string): MapCafe | undefined {
  return cityOf(view).cafes.find((c) => c.id === cafeId) ?? cafeById(cafeId);
}

function phaseOf(event: SimCommunityEvent, now: number): EventCard['phase'] {
  const state = eventState(event, now);
  if (state === 'cancelled' || state === 'declined' || state === 'lapsed') return 'cancelled';
  if (state === 'done') return 'over';
  return inScanWindow(event, now) ? 'now' : 'upcoming';
}

export function myRsvp(
  part: CommunitiesPart,
  event: SimCommunityEvent,
  userId: string | null,
  now: number,
): MyRsvp {
  const row = userId ? rsvpOf(part, event.id, userId) : undefined;
  if (!row || row.status === 'cancelled') return { status: 'none' };
  if (requestClosed(event, row, now)) return { status: 'closed' };
  if (row.status === 'waitlist') {
    return { status: 'waitlist', position: waitlistPosition(part, event.id, row.userId) ?? 1 };
  }
  return (row.status === 'going' || row.status === 'held') && row.walkIn
    ? { status: row.status, walkIn: true }
    : { status: row.status };
}

/** The person on the phone was verified, so events have a time and a café. */
const verifiedHere = (world: World) => {
  const userId = userOf(world);
  return userId !== null && isVerified(world.verification, userId);
};

/** An event as the person on the phone may know it; null when there is no such event for them. */
export function eventCardOf(world: World, event: SimCommunityEvent, now: number): EventCard | null {
  const access = eventAccess(world, event, userOf(world));
  const card = access === 'none' ? null : knownEventOf(world, event, now);
  return card && access === 'locked' ? lockedCard(world, event, card, now) : card;
}

function lockedCard(
  world: World,
  event: SimCommunityEvent,
  { cafeHasCard: _, ...card }: KnownEvent,
  now: number,
): EventCard {
  return {
    ...card,
    title: shownTitle(world, event),
    cafe: dayOnlyCafe(shownArea(event.cafeId)),
    startsAt: shownDay(event),
    endsAt: endOfDay(event.startsAt),
    going: null,
    capacity: 0,
    placesLeft: null,
    audience: 'open',
    approval: false,
    walkIns: false,
    walkInOpen: false,
    ticket: false,
    perk: 'none',
    // Never "on now", and not over before its day is: that would say the time.
    phase:
      card.phase === 'cancelled'
        ? 'cancelled'
        : now < msOf(endOfDay(event.startsAt))
          ? 'upcoming'
          : 'over',
    dayOnly: true,
    verification: 'needed',
    // As the server's: no place in the queue, and no word that the asking is closed.
    mine:
      card.mine.status === 'waitlist'
        ? { status: 'waitlist', position: 1 }
        : card.mine.status === 'closed'
          ? { status: 'pending' }
          : card.mine,
    price: null,
    payment: null,
  };
}

export function knownEventOf(
  world: World,
  event: SimCommunityEvent,
  now: number,
): KnownEvent | null {
  const part = world.communities;
  const community = communityOf(part, event.communityId);
  const cafe = cafeById(event.cafeId);
  if (!community || !cafe) return null;
  return {
    id: event.id,
    title: event.title,
    community: markOf(community),
    cafe: asCafe(cafe),
    cafeHasCard: hasCard(cafe),
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    going: goingCount(part, event),
    capacity: event.capacity,
    placesLeft: placesLeft(part, event),
    audience: event.audience,
    approval: event.approval,
    walkIns: event.walkIns,
    walkInOpen: walkInOpen(event, now),
    perk: event.perk,
    phase: phaseOf(event, now),
    mine: myRsvp(part, event, userOf(world), now),
    ticket: hasTicket(world, event, userOf(world), now),
    price: priceOf(world, event),
    payment: paymentAt(world, event.id, userOf(world), now),
  };
}

/** Confirmed events still to come or on now, soonest first. */
function liveEvents(part: CommunitiesPart, now: number): SimCommunityEvent[] {
  return part.events
    .filter((e) => eventState(e, now) === 'confirmed')
    .sort((a, b) => msOf(a.startsAt) - msOf(b.startsAt));
}

const cards = (world: World, events: SimCommunityEvent[], now: number) =>
  events.flatMap((e) => eventCardOf(world, e, now) ?? []);

/** The cards of what is on or still to come for the person on the phone, as community_events has them. */
const comingCards = (world: World, now: number, communityId?: string): EventCard[] =>
  cards(
    world,
    world.communities.events.filter(
      (e) =>
        (communityId === undefined || e.communityId === communityId) &&
        stillComing(world, e, userOf(world), now),
    ),
    now,
  ).sort(soonestFirst);

/**
 * The button's state (12.7), as the server's event_button gives it: walking in while it is on, else
 * null once the event has started, for a person who may not be there and for one who is in already.
 */
export function buttonOf(
  card: KnownEvent,
  now: number,
  { may = true, scanned = false }: { may?: boolean; scanned?: boolean } = {},
): EventButtonState | null {
  if (card.phase === 'cancelled') return { kind: 'cancelled' };
  if (!may || scanned || card.phase === 'over') return null;
  const { mine } = card;
  if (mine.status === 'going' && mine.walkIn) return { kind: 'walkedIn' };
  if (mine.status === 'held') {
    const { state, until = null, deadline = null } = card.payment ?? {};
    return state === 'sent' ? { kind: 'paymentSent' } : { kind: 'pay', until, deadline };
  }
  if (
    mine.status !== 'going' &&
    mine.status !== 'declined' &&
    card.walkInOpen &&
    card.placesLeft > 0
  ) {
    return { kind: 'walkIn', placesLeft: card.placesLeft };
  }
  // Until the start, also in the half hour before it: a place can still be taken and given back.
  if (now >= msOf(card.startsAt)) return null;
  switch (card.mine.status) {
    case 'going':
      return { kind: 'youAreGoing' };
    case 'waitlist':
      return { kind: 'onWaitlist', position: card.mine.position };
    case 'pending':
      return { kind: 'requestSent' };
    default:
      if (card.approval) return { kind: 'request' };
      return card.placesLeft > 0
        ? { kind: 'going', placesLeft: card.placesLeft }
        : { kind: 'joinWaitlist' };
  }
}

// ---------------------------------------------------------------------------------------------
// The map and Home

/**
 * The events behind the line above the map, for somebody who is not verified: the title, the day and the
 * area. By day, then by community: an order by the time would say it.
 */
export function nearEventsOf(world: World, now: number): Omit<NearEvent, 'group'>[] {
  const userId = userOf(world);
  const last = dayStart(now) + 7 * DAY_MS;
  return world.communities.events
    .filter((e) => stillComing(world, e, userId, now))
    .filter((e) => msOf(e.startsAt) >= dayStart(now) && msOf(e.startsAt) < last)
    .flatMap((event) => {
      const community = communityOf(world.communities, event.communityId);
      if (!community || eventAccess(world, event, userId) !== 'locked') return [];
      return [
        {
          id: event.id,
          title: shownTitle(world, event),
          day: dayKey(msOf(event.startsAt)),
          area: shownArea(event.cafeId),
          community: { id: community.id, name: community.name, mark: false },
        },
      ];
    })
    .sort(
      (a, b) =>
        a.day.localeCompare(b.day) ||
        a.community.name.localeCompare(b.community.name) ||
        a.title.localeCompare(b.title),
    );
}

/**
 * The events the map and a café's page show: confirmed, on now or still to come, from today to six
 * days on. None for a person who is not verified: a mark over a café says where it is.
 */
export function mapEventsOf(world: World, now: number): MapEvent[] {
  if (!verifiedHere(world)) return [];
  const userId = userOf(world);
  const today = dayStart(now);
  return liveEvents(world.communities, now).flatMap((event) => {
    if (eventAccess(world, event, userId) !== 'full') return [];
    const start = msOf(event.startsAt);
    const end = msOf(event.endsAt);
    const community = communityOf(world.communities, event.communityId);
    if (end <= now || !community) return [];
    const day = Math.round((dayStart(start) - today) / DAY_MS);
    if (day < 0 || day > 6) return [];
    const starts = minutesOfDay(start);
    return [
      {
        id: event.id,
        cafeId: event.cafeId,
        community: { id: community.id, name: community.name, kind: community.kind },
        day,
        starts,
        ends: starts + Math.round((end - start) / MINUTE_MS),
        going: goingCount(world.communities, event),
        capacity: event.capacity,
        title: event.title,
        placesLeft: placesLeft(world.communities, event),
        audience: event.audience,
        approval: event.approval,
        walkInOpen: walkInOpen(event, now),
        mine: myRsvp(world.communities, event, userId, now),
      },
    ];
  });
}

/** The next event the customer goes to or hosts, for Home. */
export function homeEventOf(world: World, userId: string, now: number): HomeEvent | null {
  const part = world.communities;
  const card = comingCards(world, now).find(
    (e) => isOrganiser(part, e.community.id, userId) || e.mine.status === 'going',
  );
  const event = card && eventOf(part, card.id);
  if (!event) return null;
  const place = cafeById(event.cafeId);
  return {
    id: card.id,
    title: card.title,
    community: { id: card.community.id, name: card.community.name },
    cafe: card.cafe,
    place: card.dayOnly || !place ? null : { lat: place.lat, lon: place.lon },
    startsAt: card.startsAt,
    endsAt: card.endsAt,
    audience: card.audience,
    ...(card.dayOnly ? { dayOnly: true, verification: card.verification } : {}),
    hosting: isOrganiser(part, event.communityId, userId),
    ticket: card.ticket,
    checkedIn: part.attendance.some((a) => a.eventId === event.id && a.userId === userId),
  };
}

// ---------------------------------------------------------------------------------------------
// The Communities tab and the community page

function membershipView(
  part: CommunitiesPart,
  communityId: string,
  userId: string | null,
): MyMembership {
  const m = userId ? membershipOf(part, communityId, userId) : undefined;
  return {
    kind: m?.kind ?? 'none',
    alerts: m?.alerts ?? { events: false, announcements: false },
    organiser: userId ? isOrganiser(part, communityId, userId) : false,
    showName: userId ? showsName(part, userId) : false,
  };
}

function rowOf(world: World, community: SimCommunity, now: number): CommunityRow {
  const part = world.communities;
  const userId = userOf(world);
  const next = comingCards(world, now, community.id)[0];
  const home = community.cafeIds[0] ? cafeById(community.cafeIds[0]) : undefined;
  return {
    community: markOf(community),
    tag: community.tag,
    often: community.often,
    meetsAt: home && verifiedHere(world) ? asCafe(home) : null,
    next: next ?? null,
    me: membershipView(part, community.id, userId).kind,
  };
}

/** The Communities tab: yours first, then by next event (12.1); everything to discover (12.2). */
export function communitiesTabOf(view: View): CommunitiesTab {
  const { world, now } = view;
  const part = world.communities;
  const userId = userOf(world);
  const rows = part.communities.map((c) => rowOf(world, c, now));
  const soonest = (r: CommunityRow) => (r.next ? msOf(r.next.startsAt) : Infinity);
  const byNext = (a: CommunityRow, b: CommunityRow) =>
    soonest(a) === soonest(b)
      ? a.community.name.localeCompare(b.community.name)
      : soonest(a) - soonest(b);
  const runs = (r: CommunityRow) => userId !== null && isOrganiser(part, r.community.id, userId);
  const mine = rows.filter((r) => r.me !== 'none' && !runs(r)).sort(byNext);
  const managed = rows.filter(runs).sort(byNext);
  const mineIds = new Set([...mine, ...managed].map((r) => r.community.id));
  return {
    ...eventsTabOf(comingCards(world, now), (id) => mineIds.has(id), now),
    mine,
    discover: rows.filter((r) => r.me === 'none' && !runs(r)),
    managed,
    request: userId === null ? null : requestFor(part, userId),
    signedIn: userId !== null,
  };
}

/** What waits in each community the person organises, for its row on the tab (12.15). */
export function managedNeedsOf(view: View, ids: string[]): Record<string, ManagedNeed> {
  const needs: Record<string, ManagedNeed> = {};
  for (const id of ids) {
    const events = organiserViewOf(view, id)?.events ?? [];
    const need = managedNeedOf(
      events.map((e) => ({
        state: e.state,
        pending: e.pending,
        cafe: e.cafe.name,
        changeCafe: e.change?.cafe.name ?? null,
      })),
    );
    if (need) needs[id] = need;
  }
  return needs;
}

export function communityPageOf(view: View, communityId: string): CommunityPage | null {
  const { world, now, position } = view;
  const part = world.communities;
  const community = communityOf(part, communityId);
  if (!community) return null;
  const userId = userOf(world);
  const verified = verifiedHere(world);
  const upcoming = comingCards(world, now, communityId);
  const past = part.events
    .filter((e) => e.communityId === communityId && eventState(e, now) === 'done')
    .filter((e) => eventAccess(world, e, userId) === 'full')
    .sort((a, b) => msOf(b.startsAt) - msOf(a.startsAt))
    .flatMap((e) => {
      const cafe = cafeById(e.cafeId);
      return cafe
        ? [
            {
              id: e.id,
              title: e.title,
              startsAt: e.startsAt,
              cafe: asCafe(cafe),
              attended: attendedCount(part, e),
            },
          ]
        : [];
    });
  const roles = part.roles.filter((r) => r.communityId === communityId);
  const announcements: Announcement[] = part.announcements
    .filter((a) => a.communityId === communityId && !a.deletedAt)
    .filter((a) => {
      const about = a.eventId ? eventOf(part, a.eventId) : undefined;
      return !about || eventAccess(world, about, userId) !== 'none';
    })
    .sort((a, b) => msOf(b.at) - msOf(a.at))
    // Whoever wrote it reads it.
    .map((a) => ({
      a,
      hidden: !verified && a.authorId !== userId && announcementTells(world, a),
    }))
    .map(({ a, hidden }) => ({
      id: a.id,
      author: personName(world, a.authorId),
      role: roles.find((r) => r.userId === a.authorId)?.role ?? 'organiser',
      at: a.at,
      text: hidden ? '' : a.text,
      eventId: a.eventId,
      ...(hidden ? { needsVerification: true } : {}),
    }));
  return {
    community: {
      ...markOf(community),
      area: community.area,
      often: community.often,
      about: community.about,
      whatsapp: community.whatsapp,
      photos: community.photos,
      mark: Boolean(community.mark),
    },
    organisers: roles.map((r) => ({ name: personName(world, r.userId), role: r.role })),
    members: memberCount(part, communityId),
    me: membershipView(part, communityId, userId),
    welcome: userId !== null && (part.welcome[userId] ?? []).includes(communityId),
    nextEvent: upcoming[0] ?? null,
    upcoming,
    meetsAt: (verified ? community.cafeIds : []).flatMap((id) => {
      const cafe = liveCafe(view, id);
      return cafe ? [{ cafe, walkMinutes: position ? walkMinutesTo(position, cafe) : null }] : [];
    }),
    past,
    announcements,
    signedIn: userId !== null,
  };
}

// ---------------------------------------------------------------------------------------------
// The event page

export function eventPageOf(view: View, eventId: string): EventPage | LockedEvent | null {
  const { world, now, position } = view;
  const part = world.communities;
  const event = eventOf(part, eventId);
  if (!event) return null;
  const userId = userOf(world);
  const access = eventAccess(world, event, userId);
  if (access === 'none') return null;
  const card = knownEventOf(world, event, now);
  const cafe = liveCafe(view, event.cafeId);
  if (!card || !cafe) return null;
  if (access === 'locked') {
    return { locked: true, card: lockedCard(world, event, card, now), signedIn: userId !== null };
  }
  const goingRows = part.rsvps.filter((r) => r.eventId === eventId && r.status === 'going');
  const shownRows = goingRows
    .filter((r) => showsName(part, r.userId))
    .sort((a, b) => (a.userId === userId ? -1 : b.userId === userId ? 1 : 0));
  const shown = shownRows.map((r) => {
    const name = personName(world, r.userId);
    return { id: r.userId, name, initials: initials(name) };
  });
  const mineScan = userId
    ? part.attendance.find((a) => a.eventId === eventId && a.userId === userId)
    : undefined;
  const next = liveEvents(part, now).find(
    (e) =>
      e.communityId === event.communityId &&
      e.id !== eventId &&
      msOf(e.startsAt) > now &&
      eventAccess(world, e, userId) !== 'none',
  );
  const over = card.phase === 'over';
  const organiser = userId !== null && isOrganiser(part, event.communityId, userId);
  const byTeam = event.cancelledBy === TEAM;
  return {
    ...card,
    description: event.description,
    cafeDetails: cafe,
    walkMinutes: position ? walkMinutesTo(position, cafe) : null,
    near: isHere(position, cafe),
    button: organiser
      ? null
      : buttonOf(card, now, {
          may: mayAttend(world, event, userId),
          scanned: mineScan !== undefined,
        }),
    shown,
    hiddenGoing: card.going - shown.length,
    myNameShown: userId ? showsName(part, userId) : false,
    askName: userId !== null && needsNameAsk(part, userId),
    checkedIn: mineScan !== undefined,
    attended: attendedCount(part, event),
    wasThere: over && mineScan !== undefined,
    missed: over && !mineScan && card.mine.status === 'going',
    next: next ? eventCardOf(world, next, now) : null,
    organiser,
    organisers: part.roles
      .filter((r) => r.communityId === event.communityId)
      .map((r) => personName(world, r.userId).split(' ')[0]!),
    cancelled:
      event.status === 'cancelled' && event.cancelledAt
        ? {
            by: byTeam ? 'Commotion' : personName(world, event.cancelledBy ?? event.proposedBy),
            at: event.cancelledAt,
            // The team tells only the hosts why.
            reason: byTeam && !organiser ? null : event.cancelReason,
          }
        : null,
    signedIn: userId !== null,
  };
}

// ---------------------------------------------------------------------------------------------
// Settings, leaving and reports

export function communitySettingsOf(view: View, communityId: string): CommunitySettings | null {
  const { world, now } = view;
  const part = world.communities;
  const community = communityOf(part, communityId);
  const userId = userOf(world);
  if (!community || !userId) return null;
  const stillGoing = part.events.filter(
    (e) =>
      e.communityId === communityId &&
      msOf(e.startsAt) > now &&
      eventState(e, now) === 'confirmed' &&
      ['going', 'waitlist', 'pending'].includes(rsvpOf(part, e.id, userId)?.status ?? ''),
  );
  return {
    community: markOf(community),
    me: membershipView(part, communityId, userId),
    stillGoing: cards(world, stillGoing, now),
  };
}

/** The marks organisers picked here, by community. */
export const marksOf = (world: World): Record<string, CommunityPhoto> =>
  Object.fromEntries(
    world.communities.communities.flatMap(({ id, mark }) =>
      mark ? [[id, { path: mark, uri: mark }]] : [],
    ),
  );

/** The community an invite code opens; null for an unknown code. */
export function inviteMarkOf(world: World, code: string): CommunityMark | null {
  const invite = inviteOf(world.communities, code);
  const community = invite && communityOf(world.communities, invite.communityId);
  return community ? markOf(community) : null;
}

export function reportTargetOf(
  world: World,
  kind: 'community' | 'event',
  id: string,
): ReportTarget | null {
  const part = world.communities;
  if (kind === 'community') {
    const community = communityOf(part, id);
    return community ? { kind, id, name: community.name, community: community.name } : null;
  }
  const event = eventOf(part, id);
  // One this person may not know of is not there for them.
  if (!event || eventAccess(world, event, userOf(world)) === 'none') return null;
  const card = eventCardOf(world, event, msOf(event.startsAt));
  return card ? { kind, id, name: card.title, community: card.community.name } : null;
}

// ---------------------------------------------------------------------------------------------
// The community board (11.2)

export function communityBoardOf(view: View): CommunityBoard {
  const { world, now } = view;
  const part = world.communities;
  const userId = userOf(world);
  const rows = communityBoard(part, CITY, now).flatMap((s, i) => {
    const community = communityOf(part, s.communityId);
    if (!community) return [];
    return [
      {
        rank: i + 1,
        community: markOf(community),
        events: s.events,
        cafes: verifiedHere(world) ? s.cafeIds.flatMap((id) => cafeById(id)?.name ?? []) : [],
        attended: s.attended,
        yours: userId !== null && membershipOf(part, community.id, userId)?.kind === 'member',
      },
    ];
  });
  return { season: monthName(new Date(now)), rows };
}

// ---------------------------------------------------------------------------------------------
// Being scanned (9.4) and the counter (14.3, 17.1)

/** What a visit's scan at an event gave; null when the visit did not check in. */
export function eventCheckInOf(world: World, visitId: string, now: number): EventCheckIn | null {
  const part = world.communities;
  const attendance = attendanceOfVisit(part, visitId);
  const event = attendance && eventOf(part, attendance.eventId);
  const card = event && knownEventOf(world, event, now);
  const visit = world.loyalty.visits.find((v) => v.id === visitId);
  if (!attendance || !event || !card || !visit) return null;
  return {
    event: card,
    xp: attendance.xp,
    noXp: attendance.noXp,
    // With a place taken by walking in, or let in by the barista.
    walkIn: attendance.walkIn || rsvpOf(part, event.id, attendance.userId)?.walkIn === true,
    bonusPunches: event.perk === 'double_punch' ? visit.drinks : 0,
    perk: event.perk,
  };
}

export function eventRequestOf(world: World, eventId: string, now: number): EventRequest | null {
  const part = world.communities;
  const event = eventOf(part, eventId);
  const community = event && communityOf(part, event.communityId);
  if (!event || !community) return null;
  const held =
    community.pastEventsBefore +
    part.events.filter(
      (e) =>
        e.communityId === community.id &&
        eventState(e, now) === 'done' &&
        msOf(e.startsAt) >= msOf(part.startedAt),
    ).length;
  const change = event.change;
  const answered =
    !change && event.status !== 'requested' && event.answeredBy && event.answeredAt
      ? {
          by: personName(world, event.answeredBy),
          at: event.answeredAt,
          accepted: event.status === 'confirmed',
        }
      : null;
  return {
    eventId,
    community: { ...markOf(community), pastEvents: held },
    organiser: personName(world, event.proposedBy),
    title: event.title,
    startsAt: change?.startsAt ?? event.startsAt,
    endsAt: change?.endsAt ?? event.endsAt,
    capacity: event.capacity,
    audience: event.audience,
    approval: event.approval,
    repeat: event.repeat,
    note: event.note,
    answerBy: change?.answerBy ?? event.answerBy,
    isChange: change !== null,
    answered,
  };
}

/** The requests a café has to answer, soonest first. */
export function eventRequestsAt(world: World, cafeId: string, now: number): EventRequest[] {
  return openRequestsAt(world.communities, cafeId, now).flatMap(
    (e) => eventRequestOf(world, e.id, now) ?? [],
  );
}

// ---------------------------------------------------------------------------------------------
// Organisers (13.1 to 13.12)

export function organiserViewOf(view: View, communityId: string): OrganiserView | null {
  const { world, now } = view;
  const part = world.communities;
  const userId = userOf(world);
  const page = communityPageOf(view, communityId);
  if (!page || !userId || !isOrganiser(part, communityId, userId)) return null;
  const verified = verifiedHere(world);
  const events = part.events
    .filter((e) => e.communityId === communityId)
    .filter((e) => eventState(e, now) !== 'done' || msOf(e.endsAt) > now - DAY_MS)
    .sort((a, b) => msOf(a.startsAt) - msOf(b.startsAt))
    .flatMap((e) => {
      const known = knownEventOf(world, e, now);
      if (!known) return [];
      // Not verified: when and how many, and never where.
      const card = verified
        ? known
        : {
            ...known,
            cafeHasCard: undefined,
            title: shownTitle(world, e),
            cafe: dayOnlyCafe(shownArea(e.cafeId)),
            verification: 'needed' as const,
          };
      const changeCafe = e.change ? cafeById(e.change.cafeId) : undefined;
      return [
        {
          ...card,
          state: eventState(e, now),
          pending: part.rsvps.filter((r) => r.eventId === e.id && r.status === 'pending').length,
          waitlist: waitlistOf(part, e.id).length,
          change:
            e.change && changeCafe
              ? {
                  cafe: verified ? asCafe(changeCafe) : dayOnlyCafe(shownArea(changeCafe.id)),
                  startsAt: e.change.startsAt,
                  endsAt: e.change.endsAt,
                  answerBy: e.change.answerBy,
                }
              : null,
          asked: e.asked !== false,
          answerBy: e.asked === false ? null : e.answerBy,
          locked: isLocked(e, now),
          attended: attendedCount(part, e),
          repeat: e.seriesId ? e.repeat : 'none',
          declineReason: verified ? e.declineReason : null,
          cancelReason: verified ? e.cancelReason : null,
          description:
            verified || !announcementSaysWhere(world, communityId, e.description)
              ? e.description
              : '',
        },
      ];
    });
  const reach = announcementReach(part, communityId);
  const next = nextAnnouncementAt(part, communityId, now);
  const code = part.invites.find((i) => i.communityId === communityId)?.code ?? null;
  return {
    community: page.community,
    events,
    reach: { members: reach.members, followers: reach.followers },
    nextAnnouncementAt: next === null ? null : new Date(next).toISOString(),
    inviteCode: code,
    inviteLink: code ? inviteLink(code) : null,
    you: personName(world, userId),
    cafes: cityOf(view).cafes,
  };
}

/** People asking to join an approval event, with how many of the community's events they came to. */
export function joinRequestsOf(world: World, eventId: string, now: number): JoinRequest[] {
  const part = world.communities;
  const event = eventOf(part, eventId);
  if (!event) return [];
  const theirs = new Set(
    part.events.filter((e) => e.communityId === event.communityId).map((e) => e.id),
  );
  return part.rsvps
    .filter((r) => r.eventId === eventId && r.status === 'pending' && !requestClosed(event, r, now))
    .sort((a, b) => msOf(a.joinedAt) - msOf(b.joinedAt))
    .map((r) => {
      const name = personName(world, r.userId);
      return {
        userId: r.userId,
        name,
        initials: initials(name),
        cameTo:
          (PAST_ATTENDANCE[r.userId] ?? 0) +
          part.attendance.filter((a) => a.userId === r.userId && theirs.has(a.eventId)).length,
      };
    });
}

/** Scans count from this long before the start: the event page's "on now" begins then. */
export const ON_NOW_FROM_MS = SCAN_FROM_MS;
