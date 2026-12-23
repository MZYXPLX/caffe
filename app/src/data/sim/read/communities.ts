// Communities and events (pages 12, 13 and 17, 9.4, 11.2, Home's next event and the map): what
// the screens read, from the communities part and the moment.
import { isHere } from '../../../lib/cafe';
import { initials } from '../../../lib/staffCopy';
import { monthName } from '../../../lib/dates';
import { CITY, PAST_ATTENDANCE } from '../../invented';
import { walkMinutesTo } from '../../invented/explore';
import type {
  Announcement,
  CommunitiesTab,
  CommunityBoard,
  CommunityMark,
  CommunityPage,
  CommunityRow,
  CommunitySettings,
  EventButtonState,
  EventCard,
  KnownEvent,
  EventCheckIn,
  EventPage,
  EventRequest,
  EventScanView,
  JoinRequest,
  MapCafe,
  MapEvent,
  MyMembership,
  MyRsvp,
  NextEvent,
  ManagedNeed,
  OrganiserView,
  ReportTarget,
} from '../../types';
import { managedNeedOf } from '../../communityTypes';
import {
  announcementReach,
  attendanceOfVisit,
  attendedCount,
  communityBoard,
  communityOf,
  eventOf,
  eventScanOf,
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
  showsName,
  waitlistOf,
  waitlistPosition,
} from '../rules/communities';
import { requestFor } from '../rules/communityRequests';
import { DAY_MS, dayStart, MINUTE_MS, minutesOfDay } from '../time';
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
  return { status: row.status };
}

export function eventCardOf(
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
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    going: goingCount(part, event),
    capacity: event.capacity,
    placesLeft: placesLeft(part, event),
    audience: event.audience,
    perk: event.perk,
    phase: phaseOf(event, now),
    mine: myRsvp(part, event, userOf(world), now),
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

/** The button's state (12.7); null once the event has started. */
export function buttonOf(card: KnownEvent, now: number): EventButtonState | null {
  if (card.phase === 'cancelled') return { kind: 'cancelled' };
  if (card.phase !== 'upcoming' || now >= msOf(card.startsAt)) return null;
  switch (card.mine.status) {
    case 'going':
      return { kind: 'youAreGoing' };
    case 'waitlist':
      return { kind: 'onWaitlist', position: card.mine.position };
    case 'pending':
      return { kind: 'requestSent' };
    default:
      if (card.audience !== 'open') return { kind: 'request' };
      return card.placesLeft > 0
        ? { kind: 'going', placesLeft: card.placesLeft }
        : { kind: 'joinWaitlist' };
  }
}

// ---------------------------------------------------------------------------------------------
// The map and Home

/** The events the map shows: confirmed, on now or still to come, from today to six days on. */
export function mapEventsOf(world: World, now: number): MapEvent[] {
  const today = dayStart(now);
  return liveEvents(world.communities, now).flatMap((event) => {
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
      },
    ];
  });
}

/** The next event the customer is going to, for Home. */
export function nextEventOf(world: World, userId: string, now: number): NextEvent | null {
  const part = world.communities;
  const next = liveEvents(part, now).find(
    (e) => msOf(e.endsAt) > now && rsvpOf(part, e.id, userId)?.status === 'going',
  );
  const community = next && communityOf(part, next.communityId);
  const host = next && cafeById(next.cafeId);
  if (!next || !community || !host) return null;
  return {
    id: next.id,
    title: next.title,
    community: community.name,
    cafe: asCafe(host),
    startsAt: next.startsAt,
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
    showName: userId ? showsName(part, userId, communityId) : false,
  };
}

function rowOf(world: World, community: SimCommunity, now: number): CommunityRow {
  const part = world.communities;
  const userId = userOf(world);
  const next = liveEvents(part, now).find((e) => e.communityId === community.id);
  const home = community.cafeIds[0] ? cafeById(community.cafeIds[0]) : undefined;
  return {
    community: markOf(community),
    tag: community.tag,
    often: community.often,
    meetsAt: home ? asCafe(home) : null,
    next: next ? eventCardOf(world, next, now) : null,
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
  const weekEnd = dayStart(now) + 7 * DAY_MS;
  const week = liveEvents(part, now).filter(
    (e) =>
      msOf(e.startsAt) < weekEnd &&
      msOf(e.endsAt) > now &&
      (mineIds.has(e.communityId) ||
        (userId !== null &&
          ['going', 'waitlist', 'pending'].includes(rsvpOf(part, e.id, userId)?.status ?? ''))),
  );
  return {
    week: cards(world, week, now),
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
  const upcoming = cards(
    world,
    liveEvents(part, now).filter((e) => e.communityId === communityId),
    now,
  );
  const past = part.events
    .filter((e) => e.communityId === communityId && eventState(e, now) === 'done')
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
    .sort((a, b) => msOf(b.at) - msOf(a.at))
    .map((a) => ({
      id: a.id,
      author: personName(world, a.authorId),
      role: roles.find((r) => r.userId === a.authorId)?.role ?? 'organiser',
      at: a.at,
      text: a.text,
      eventId: a.eventId,
    }));
  const reach = announcementReach(part, communityId);
  return {
    community: {
      ...markOf(community),
      area: community.area,
      often: community.often,
      about: community.about,
      whatsapp: community.whatsapp,
      photos: community.photos,
      mark: community.mark ?? false,
    },
    organisers: roles.map((r) => ({ name: personName(world, r.userId), role: r.role })),
    members: memberCount(part, communityId),
    followers: reach.followers,
    me: membershipView(part, communityId, userId),
    welcome: userId !== null && (part.welcome[userId] ?? []).includes(communityId),
    nextEvent: upcoming[0] ?? null,
    upcoming,
    meetsAt: community.cafeIds.flatMap((id) => {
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

export function eventPageOf(view: View, eventId: string): EventPage | null {
  const { world, now, position } = view;
  const part = world.communities;
  const event = eventOf(part, eventId);
  if (!event) return null;
  const card = eventCardOf(world, event, now);
  const cafe = liveCafe(view, event.cafeId);
  if (!card || !cafe) return null;
  const userId = userOf(world);
  const goingRows = part.rsvps.filter((r) => r.eventId === eventId && r.status === 'going');
  const shownRows = goingRows
    .filter((r) => showsName(part, r.userId, event.communityId))
    .sort((a, b) => (a.userId === userId ? -1 : b.userId === userId ? 1 : 0));
  const shown = shownRows.map((r) => {
    const name = personName(world, r.userId);
    return { id: r.userId, name, initials: initials(name) };
  });
  const mineScan = userId
    ? part.attendance.find((a) => a.eventId === eventId && a.userId === userId)
    : undefined;
  const scan = userId ? eventScanOf(part, event.cafeId, userId, now) : null;
  const next = liveEvents(part, now).find(
    (e) => e.communityId === event.communityId && e.id !== eventId && msOf(e.startsAt) > now,
  );
  const over = card.phase === 'over';
  return {
    ...card,
    description: event.description,
    cafeDetails: cafe,
    walkMinutes: position ? walkMinutesTo(position, cafe) : null,
    near: isHere(position, cafe),
    button: buttonOf(card, now),
    shown,
    hiddenGoing: card.going - shown.length,
    myNameShown: userId ? showsName(part, userId, event.communityId) : false,
    askName: userId !== null && needsNameAsk(part, userId),
    checkedIn: mineScan !== undefined,
    walkIn:
      card.phase === 'now' &&
      card.mine.status !== 'going' &&
      scan?.event.id === eventId &&
      scan.kind === 'walkIn',
    attended: attendedCount(part, event),
    myAttendance: over && mineScan ? { xp: mineScan.xp, noXp: mineScan.noXp } : null,
    missed: over && !mineScan && card.mine.status === 'going',
    next: next ? eventCardOf(world, next, now) : null,
    organiser: userId !== null && isOrganiser(part, event.communityId, userId),
    organisers: part.roles
      .filter((r) => r.communityId === event.communityId)
      .map((r) => personName(world, r.userId).split(' ')[0]!),
    cancelled:
      event.status === 'cancelled' && event.cancelledAt
        ? { by: personName(world, event.cancelledBy ?? event.proposedBy), at: event.cancelledAt }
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
  const community = event && communityOf(part, event.communityId);
  return event && community ? { kind, id, name: event.title, community: community.name } : null;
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
        cafes: s.cafeIds.flatMap((id) => cafeById(id)?.name ?? []),
        attended: s.attended,
        yours: userId !== null && membershipOf(part, community.id, userId)?.kind === 'member',
      },
    ];
  });
  return { season: monthName(new Date(now)), rows };
}

// ---------------------------------------------------------------------------------------------
// Being scanned (9.4) and the counter (14.3, 17.1 to 17.4)

/** What a visit's scan at an event gave; null when the visit did not check in. */
export function eventCheckInOf(world: World, visitId: string, now: number): EventCheckIn | null {
  const part = world.communities;
  const attendance = attendanceOfVisit(part, visitId);
  const event = attendance && eventOf(part, attendance.eventId);
  const card = event && eventCardOf(world, event, now);
  const visit = world.loyalty.visits.find((v) => v.id === visitId);
  if (!attendance || !event || !card || !visit) return null;
  return {
    event: card,
    xp: attendance.xp,
    noXp: attendance.noXp,
    walkIn: attendance.walkIn,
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

export function eventScanViewOf(
  world: World,
  cafeId: string,
  userId: string,
  now: number,
): EventScanView | null {
  const part = world.communities;
  const scan = eventScanOf(part, cafeId, userId, now);
  const community = scan && communityOf(part, scan.event.communityId);
  if (!scan || !community) return null;
  return {
    eventId: scan.event.id,
    title: scan.event.title,
    community: markOf(community),
    kind: scan.kind,
    checksIn: scan.checksIn,
    perk: scan.perk,
    xp: scan.xp,
    noXp: scan.noXp,
    going: scan.going,
    checkedIn: scan.checkedIn,
    walkIns: scan.walkIns,
    placesLeft: scan.placesLeft,
  };
}

// ---------------------------------------------------------------------------------------------
// Organisers (13.1 to 13.12)

export function organiserViewOf(view: View, communityId: string): OrganiserView | null {
  const { world, now } = view;
  const part = world.communities;
  const userId = userOf(world);
  const page = communityPageOf(view, communityId);
  if (!page || !userId || !isOrganiser(part, communityId, userId)) return null;
  const events = part.events
    .filter((e) => e.communityId === communityId)
    .filter((e) => eventState(e, now) !== 'done' || msOf(e.endsAt) > now - DAY_MS)
    .sort((a, b) => msOf(a.startsAt) - msOf(b.startsAt))
    .flatMap((e) => {
      const card = eventCardOf(world, e, now);
      if (!card) return [];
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
                  cafe: asCafe(changeCafe),
                  startsAt: e.change.startsAt,
                  endsAt: e.change.endsAt,
                  answerBy: e.change.answerBy,
                }
              : null,
          answerBy: e.answerBy,
          locked: isLocked(e, now),
          attended: attendedCount(part, e),
          repeat: e.seriesId ? e.repeat : 'none',
          description: e.description,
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
