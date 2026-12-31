// The communities part at the start of the world (pages 12, 13, 17 and 11.2), from the invented
// plans. Ayesha belongs to three communities and is going to Margin Notes tonight, with her name
// hidden; she is second on Tuesday Boards' waitlist. Margin Notes has an approval event with three
// people waiting, a request Juniper has not answered, one Nightjar declined, one posted at Fernhouse,
// which has no card and was not asked, and three past events.
import {
  AYESHA,
  AYESHA_COMMUNITIES,
  CITY_CAFES,
  BOOK_SWAP_EVENT,
  COMMUNITY_PEOPLE,
  COMMUNITY_PLANS,
  EVENT_PLANS,
  GARDEN_EVENT,
  HIRA,
  MARGIN_NOTES,
  MARGIN_NOTES_EVENT,
  TUESDAY_BOARDS_EVENT,
  WOMENS_READING_EVENT,
  WORLD_EVENTS,
  describe,
  type EventPlan,
  planDay,
  type EventSet,
} from '../../invented';
import { hasCard } from '../../../lib/cafe';
import { ANSWER_WITHIN_MS } from '../rules/communities';
import { HOUR_MS, MINUTE_MS, seasonKey } from '../time';
import type { CommunitiesPart, SimCommunityEvent, SimMembership, SimRsvp } from '../types';
import { daysBefore } from './world';

const iso = (ms: number) => new Date(ms).toISOString();

/** An event from its plan, on the world's calendar. */
export function eventFrom(plan: EventPlan, start: number): SimCommunityEvent {
  const day = planDay(plan.day, new Date(start));
  const startsAt = daysBefore(start, -day, Math.floor(plan.starts / 60), plan.starts % 60);
  const endsAt = daysBefore(start, -day, Math.floor(plan.ends / 60), plan.ends % 60);
  const status = plan.status ?? 'confirmed';
  // Asked a week before, or six hours ago for a request still waiting.
  const requestedAt = status === 'requested' ? start - 6 * HOUR_MS : startsAt - 7 * 24 * HOUR_MS;
  const begins = new Date(startsAt);
  const cafe = CITY_CAFES.find((c) => c.id === plan.cafeId);
  const asked = cafe !== undefined && hasCard(cafe);
  return {
    id: plan.id,
    communityId: plan.community.id,
    cafeId: plan.cafeId,
    title: typeof plan.title === 'function' ? plan.title(begins) : plan.title,
    description: describe(plan, begins),
    startsAt: iso(startsAt),
    endsAt: iso(endsAt),
    capacity: plan.capacity,
    audience: plan.audience ?? 'open',
    approval: plan.approval ?? plan.audience === 'women',
    walkIns: plan.walkIns ?? plan.audience !== 'women',
    repeat: plan.run?.repeat ?? 'none',
    seriesId: plan.run?.id ?? null,
    status,
    asked,
    proposedBy: COMMUNITY_PLANS.find((c) => c.id === plan.community.id)!.organisers[0]!,
    note: plan.note ?? '',
    requestedAt: iso(requestedAt),
    answerBy: iso(requestedAt + ANSWER_WITHIN_MS),
    answeredAt: status === 'requested' || !asked ? null : iso(requestedAt + 3 * HOUR_MS),
    answeredBy: status === 'requested' || !asked ? null : `${plan.cafeId}-owner`,
    declineReason: null,
    perk: plan.perk ?? 'none',
    change: null,
    cancelledAt: null,
    cancelledBy: null,
    cancelReason: null,
    others: { going: plan.going, checkedIn: plan.attended ?? 0, walkIns: 0 },
  };
}

/** The map boards' events (5.6 to 5.8) in place of the world's, keeping everyone's RSVPs. */
export function eventsFrom(set: EventSet, start: number): SimCommunityEvent[] {
  return EVENT_PLANS[set].map((plan) => eventFrom(plan, start));
}

const rsvpRow = (
  eventId: string,
  userId: string,
  status: SimRsvp['status'],
  at: number,
): SimRsvp => ({
  eventId,
  userId,
  status,
  joinedAt: iso(at),
  queuedAt: status === 'waitlist' ? iso(at) : null,
  changedAt: iso(at),
});

export function seedCommunities(start: number): CommunitiesPart {
  const day = (days: number) => daysBefore(start, days, 12, 0);
  const memberships: SimMembership[] = AYESHA_COMMUNITIES.map((communityId, i) => ({
    communityId,
    userId: AYESHA.id,
    kind: 'member',
    since: iso(day(120 - i * 30)),
    alerts: { events: true, announcements: true },
  }));

  const rsvps: SimRsvp[] = [
    // Margin Notes tonight: 14 going with these five; Fatima, Saad, Haris and Mahnoor show names.
    ...[AYESHA.id, 'p:fatima', 'p:saad', 'p:haris', 'p:mahnoor'].map((userId, i) =>
      rsvpRow(MARGIN_NOTES_EVENT, userId, 'going', day(10 - i)),
    ),
    // Tuesday Boards is full: Kamran's friend Ali is first on the waitlist, Ayesha second.
    rsvpRow(TUESDAY_BOARDS_EVENT, 'p:ali', 'waitlist', day(3)),
    rsvpRow(TUESDAY_BOARDS_EVENT, AYESHA.id, 'waitlist', day(2)),
    // The approval event: three people want to join (13.10).
    rsvpRow(WOMENS_READING_EVENT, 'p:fatima', 'pending', day(3)),
    rsvpRow(WOMENS_READING_EVENT, HIRA.id, 'pending', day(2)),
    rsvpRow(WOMENS_READING_EVENT, 'p:zainab', 'pending', day(1)),
  ];

  const season = seasonKey('Lahore', start);
  return {
    communities: COMMUNITY_PLANS.map((p) => ({
      id: p.id,
      name: p.name,
      kind: p.kind,
      tag: p.tag,
      area: p.area,
      often: p.often,
      about: p.about,
      whatsapp: p.whatsapp,
      photos: Array.from({ length: p.photos }, (_, i) => ({
        path: `${p.id}/photo-${i + 1}`,
        uri: null,
      })),
      initials: p.initials,
      cafeIds: p.cafeIds,
      others: p.others,
      pastEventsBefore: p.pastEventsBefore,
      createdAt: iso(day(400)),
    })),
    roles: COMMUNITY_PLANS.flatMap((p) =>
      p.organisers.map((userId, i) => ({
        communityId: p.id,
        userId,
        role: i === 0 ? ('organiser' as const) : ('cohost' as const),
      })),
    ),
    memberships,
    people: { ...COMMUNITY_PEOPLE },
    // Ayesha was asked at her first Going and kept her name hidden; these four show theirs.
    nameAnswer: {
      [AYESHA.id]: false,
      'p:zara': true,
      'p:omar': true,
      'p:fatima': true,
      'p:saad': true,
      'p:haris': true,
      'p:mahnoor': true,
    },
    events: WORLD_EVENTS.map((plan) => eventFrom(plan, start)),
    rsvps,
    attendance: [],
    announcements: [
      {
        id: 'a-margin-notes-1',
        communityId: MARGIN_NOTES,
        authorId: 'p:zara',
        text: "This month's book is on the shelf by the window at Juniper if you want to borrow a copy. We will pick next month's book at the end of the meet.",
        eventId: MARGIN_NOTES_EVENT,
        kind: 'post',
        at: iso(daysBefore(start, 7, 10, 30)),
        deletedAt: null,
      },
    ],
    invites: COMMUNITY_PLANS.map((p) => ({
      code: p.id,
      communityId: p.id,
      createdBy: p.organisers[0]!,
      at: iso(day(300)),
    })),
    welcome: {},
    reports: [],
    startedAt: iso(start),
    seasonBefore: {
      [season]: COMMUNITY_PLANS.flatMap((p, i) =>
        p.season
          ? [{ communityId: p.id, ...p.season, reachedAt: start - (i + 1) * 60 * MINUTE_MS }]
          : [],
      ),
    },
    seq: 0,
  };
}

/** Request ids of the boards, for other groups' tests and boards. */
export const SEEDED = {
  GARDEN_EVENT,
  BOOK_SWAP_EVENT,
  MARGIN_NOTES_EVENT,
  TUESDAY_BOARDS_EVENT,
  WOMENS_READING_EVENT,
};
