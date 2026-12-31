// The communities part: communities, who runs and follows them, their events, RSVPs, attendance,
// announcements, invites and reports (pages 12, 13 and 17). Its rules are in ../rules/communities.
import type { CommunityReportReason } from '../../communityTypes';
import type { CommunityPhoto, CommunityRequest } from '../../types';

/** What kind of group, for the Communities tab's chips (12.2). */
export type CommunityTag = 'Books' | 'Running' | 'Games' | 'Writing' | 'Poetry' | 'Drawing';

export type SimCommunity = {
  id: string;
  name: string;
  /** "Book circle". */
  kind: string;
  tag: CommunityTag;
  /** Where it mostly meets, "Gulberg". */
  area: string;
  /** "Last Thursday of the month". */
  often: string;
  /** Up to 400 characters. */
  about: string;
  /** A WhatsApp group link, or null. */
  whatsapp: string | null;
  /** What the community has supplied, up to 6 in its order. An invented one has no picture. */
  photos: CommunityPhoto[];
  /** The picture the organiser picked as its mark (13.2). */
  mark?: string | null;
  /** Until a community supplies its mark, its initials show in Lora (CLAUDE.md, Communities). */
  initials: string;
  /** Its partner cafés, most used first ("Meets at"). */
  cafeIds: string[];
  /** Invented members and followers who are not accounts in the world. */
  others: { members: number; followers: number };
  /** Events held at partner cafés before the world began, for "11 past events" (17.1). */
  pastEventsBefore: number;
  createdAt: string;
};

/** Organisers and co-hosts: one to three per community, set by the Commotion team. */
export type SimCommunityRole = {
  communityId: string;
  userId: string;
  role: 'organiser' | 'cohost';
};

/** A person who follows (event alerts) or joined (counts as a member). */
export type SimMembership = {
  communityId: string;
  userId: string;
  kind: 'member' | 'follower';
  since: string;
  alerts: { events: boolean; announcements: boolean };
};

/** An event's life (CLAUDE.md, Events). Lapsed and done are read from the clock, not stored. */
export type SimEventStatus = 'requested' | 'confirmed' | 'declined' | 'cancelled';

export type EventRepeat = 'none' | 'weekly' | 'monthly';

/** Who may come. */
export type EventAudience = 'open' | 'women';

/** What the host café gives at the event. Only the café sets it. */
export type EventPerk = 'none' | 'double_punch';

/** A new time or café, waiting on the café's yes. The old one stands until then. */
export type EventChange = {
  cafeId: string;
  startsAt: string;
  endsAt: string;
  requestedAt: string;
  answerBy: string;
};

export type SimCommunityEvent = {
  id: string;
  communityId: string;
  cafeId: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  /** 4 to 60. */
  capacity: number;
  audience: EventAudience;
  /** The organisers answer each person. */
  approval: boolean;
  walkIns: boolean;
  repeat: EventRepeat;
  /** The events of one repeating run share it; the café says yes once for the run. */
  seriesId: string | null;
  status: SimEventStatus;
  proposedBy: string;
  /** False: the café has no card, so nobody was asked. Absent means it was asked. */
  asked?: boolean;
  /** When it was posted here; absent for the events the world began with. */
  postedAt?: string;
  /** To the café. */
  note: string;
  requestedAt: string;
  /** 48 hours after the request: no answer means it lapses. */
  answerBy: string;
  answeredAt: string | null;
  /** The staff member or owner who answered. */
  answeredBy: string | null;
  declineReason: string | null;
  perk: EventPerk;
  change: EventChange | null;
  cancelledAt: string | null;
  /** The organiser who cancelled it, or the team (`TEAM`). */
  cancelledBy: string | null;
  cancelReason: string | null;
  /** Invented people who are not accounts (`guestId`): going, and the first so many of them scanned. */
  others: { going: number; checkedIn: number };
};

/** `held`: a place at an event with a price, while the person pays and the organisers look. */
export type RsvpStatus = 'going' | 'held' | 'waitlist' | 'pending' | 'declined' | 'cancelled';

export type SimRsvp = {
  eventId: string;
  userId: string;
  status: RsvpStatus;
  /** When they first asked: the waitlist goes in this order. */
  joinedAt: string;
  /** When the organiser moved them onto the waitlist: approval events go in this order (13.11). */
  queuedAt: string | null;
  changedAt: string;
  /** Going by walking in: it can be given back while the event is on, until the scan. */
  walkIn?: boolean;
  /** They had cancelled before: not their first Going (18.3). */
  again?: boolean;
};

/**
 * Being there, recorded by a host at the door: unique on (eventId, userId). It stands by itself: no
 * visit, no punches and no XP are behind it, and it stays when a punch is undone.
 */
export type SimAttendance = {
  eventId: string;
  userId: string;
  how: 'scan' | 'hand';
  /** The host. */
  setBy: string;
  /** The reading that recorded it: asked again, it gets the same answer. Null for a mark by hand. */
  tryId: string | null;
  at: string;
};

export type SimAnnouncement = {
  id: string;
  communityId: string;
  authorId: string;
  text: string;
  eventId: string | null;
  /** A message about a changed or cancelled event does not count toward one a day. */
  kind: 'post' | 'event_change';
  at: string;
  deletedAt: string | null;
};

export type SimInvite = { code: string; communityId: string; createdBy: string; at: string };

export { COMMUNITY_REPORT_REASONS, type CommunityReportReason } from '../../communityTypes';

export type SimCommunityReport = {
  id: string;
  userId: string;
  target: { kind: 'community' | 'event'; id: string };
  reason: CommunityReportReason;
  note: string;
  /** Safety reports go to the top of the team's list. */
  safety: boolean;
  at: string;
};

/** A community's guests of a month from before the world began. */
export type GuestsBefore = {
  communityId: string;
  guests: number;
  events: number;
  /** When it had that many: of two with as many, the first is above. */
  reachedAt: number;
};

/** Someone asking the Commotion team for a community (12.17). */
export type SimCommunityRequest = CommunityRequest & { userId: string };

export type CommunitiesPart = {
  communities: SimCommunity[];
  roles: SimCommunityRole[];
  memberships: SimMembership[];
  /** Names of invented people who RSVP or are organisers but are not accounts. */
  people: Record<string, string>;
  /**
   * The answer to 12.14 Show your name?, by person: one for every community, changed in 12.9. Absent
   * means never asked, which is hidden.
   */
  nameAnswer: Record<string, boolean>;
  events: SimCommunityEvent[];
  rsvps: SimRsvp[];
  attendance: SimAttendance[];
  announcements: SimAnnouncement[];
  invites: SimInvite[];
  /** By person: communities whose welcome line (12.5) is still to show. */
  welcome: Record<string, string[]>;
  reports: SimCommunityReport[];
  /** In the order they were sent. Absent in a world kept from before there were any. */
  requests?: SimCommunityRequest[];
  /** When the world began: events before it are counted in guestsBefore, not again. */
  startedAt: string;
  /** Guests of the month the world began in, from before it, by month: "2026-10". */
  guestsBefore: Record<string, GuestsBefore[]>;
  seq: number;
};
