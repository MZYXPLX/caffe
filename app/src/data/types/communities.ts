// Communities and their events (pages 12, 13 and 17, 9.4 and 11.2): what the screens read.
import type { CafeHours } from '../../lib/eventHours';
import type { Cafe, MapCafe, Place } from './cafes';
import type { EventPayment, EventPrice, HoldTime } from './payments';

/** A community event at a partner café, as the Explore map shows it. */
export type MapEvent = {
  id: string;
  cafeId: string;
  community: { id: string; name: string; kind: string };
  /** Days from today: 0 is today. */
  day: number;
  /** Minutes after midnight. */
  starts: number;
  ends: number;
  /** Null in a copy: how many go changes, and with it the places left. */
  going: number | null;
  /** Places, 4 to 60 (CLAUDE.md, Events). */
  capacity: number;
  title?: string;
  placesLeft?: number | null;
  audience?: EventAudience;
  approval?: boolean;
  /** Now: from 30 minutes before the start to the end, where walk-ins are on. */
  walkInOpen?: boolean;
  mine?: MyRsvp;
};

/**
 * A picture of a community's own. `uri` is a link that is good for a short time, or null: then the
 * screens show a marked place for it. `path` stays the same.
 */
export type CommunityPhoto = { path: string; uri: string | null };

/** A community as a mark, a row or a header shows it. Its initials until it supplies a mark. */
export type CommunityMark = { id: string; name: string; kind: string; initials: string };

/** The kinds the Communities tab can filter by (12.2). */
export const COMMUNITY_TAGS = ['Books', 'Running', 'Games', 'Writing', 'Poetry'] as const;

/** Where the customer stands with an event. */
export type MyRsvp =
  | { status: 'none' }
  /** `walkIn`: they took the place from the event's page or the café's, while it was on. */
  | { status: 'going'; walkIn?: boolean }
  /** A place at a paid event that is not theirs yet: they pay, or the organisers look (D127). */
  | { status: 'held'; walkIn?: boolean }
  | { status: 'waitlist'; position: number }
  | { status: 'pending' }
  | { status: 'declined' }
  /** An approval request that got no answer before the start. */
  | { status: 'closed' };

/**
 * The event button (12.7): one of seven states, always in the same place. `going` offers Going,
 * `youAreGoing` offers Cancel, `joinWaitlist`, `onWaitlist` offers Leave waitlist, `request`,
 * `requestSent`, and `cancelled`. While it is on, `walkIn` takes a place and `walkedIn` has one that
 * can be given back until the scan. At a paid event `pay` has a place that is held while they pay, and
 * `paymentSent` one the organisers are looking at.
 */
export type EventButtonState =
  | { kind: 'going'; placesLeft: number }
  | { kind: 'youAreGoing' }
  | { kind: 'joinWaitlist' }
  | { kind: 'onWaitlist'; position: number }
  | { kind: 'request' }
  | { kind: 'requestSent' }
  | { kind: 'walkIn'; placesLeft: number }
  | { kind: 'walkedIn' }
  | ({ kind: 'pay' } & HoldTime)
  | { kind: 'paymentSent' }
  | { kind: 'cancelled' };

/** Before, during (from 30 minutes before the start, 12.12), after (12.13), or called off. */
export type EventPhase = 'upcoming' | 'now' | 'over' | 'cancelled';

/** Who may come. Whether the organisers approve each person is apart: `approval`. */
export type EventAudience = 'open' | 'women';

export type EventPerk = 'none' | 'double_punch';

/** One event as lists, Home and the map's cards show it. */
export type EventCard = {
  id: string;
  title: string;
  community: CommunityMark;
  cafe: Cafe;
  /** The café has a Commotion punch card. Absent where that is not known: locked, or a copy. */
  cafeHasCard?: boolean;
  startsAt: string;
  endsAt: string;
  /** Both null in a copy (../copies.ts): there is no Going and no Join waitlist without them. */
  going: number | null;
  capacity: number;
  placesLeft: number | null;
  audience: EventAudience;
  /** The organisers answer each person. */
  approval: boolean;
  /** People without a place may walk in while it is on and there is room. */
  walkIns: boolean;
  /** Now: from 30 minutes before the start to the end. */
  walkInOpen: boolean;
  /** What the host café gives at it. */
  perk: EventPerk;
  phase: EventPhase;
  mine: MyRsvp;
  /**
   * There is a ticket to open: a place that is theirs, until the event is over. A paid one from "Received",
   * or from 1 hour before the start while its proof waits. Never for a host.
   */
  ticket: boolean;
  /**
   * `needed`: the person is not verified, so "Verify to see where". Then `cafe` is only the
   * neighbourhood, `startsAt` only the day, and `going` and `placesLeft` are null. Never from a copy.
   */
  verification?: 'needed' | null;
  /** There is no time and no café here: the person may not see them, or it is a copy (../copies.ts). */
  dayOnly?: boolean;
  /** Null or absent: it is free, or its price is not for this person to see. */
  price?: EventPrice | null;
  /** The person's own newest payment at it. Never from a copy, like the price. */
  payment?: EventPayment | null;
};

/** An event's page for a person who may know of it and not where it is: they are not verified. */
export type LockedEvent = { locked: true; card: EventCard; signedIn: boolean };

/** An event the server has just answered for. */
export type KnownEvent = EventCard & { going: number; placesLeft: number };

/** A person who chose to show their name. */
export type ShownPerson = { id: string; name: string; initials: string };

/** One event's page (12.6, 12.7, 12.12, 12.13). */
export type EventPage = KnownEvent & {
  locked?: false;
  description: string;
  cafeDetails: Cafe & Place & Pick<MapCafe, 'punches'>;
  walkMinutes: number | null;
  /** Within 150 m of the café: Check in; elsewhere Route. */
  near: boolean;
  /** The button; null once it has started or is over, and for whoever runs it: hosts take no place. */
  button: EventButtonState | null;
  /** Only people who chose to show their name, the customer first if they do. */
  shown: ShownPerson[];
  /** Going who did not show their name. */
  hiddenGoing: number;
  /** Whether the customer's name shows: one answer for every community. */
  myNameShown: boolean;
  /** 12.14 asks before the first Going or Request to join. */
  askName: boolean;
  /** A host scanned the person's ticket, or marked them: "You're in". Theirs to know at any time. */
  checkedIn: boolean;
  /** How many came, never who: the hosts' at any time, everybody else's once it is over. Null if not told. */
  attended: number | null;
  /** Over: "You were there". */
  wasThere: boolean;
  /** Over: they had a place and nobody scanned or marked them. */
  missed: boolean;
  /** The next event of the community, for "See what is next". */
  next: EventCard | null;
  organiser: boolean;
  /** First names of who answers a request: "Zara or Omar". */
  organisers: string[];
  /**
   * Who cancelled it, when, and why if they said; null where that is not kept. `by` is "Commotion"
   * when the team did it.
   */
  cancelled: { by: string; at: string; reason?: string | null } | null;
  signedIn: boolean;
};

/** Where the customer stands with a community. */
export type MyMembership = {
  kind: 'none' | 'member' | 'follower';
  /** What this community may tell them about. Theirs for this community alone. */
  alerts: { events: boolean; announcements: boolean };
  organiser: boolean;
  /** One answer for every community. */
  showName: boolean;
};

export type Announcement = {
  id: string;
  author: string;
  role: 'organiser' | 'cohost';
  at: string;
  /** Empty when `needsVerification`. */
  text: string;
  eventId: string | null;
  /** It says where an event is, and the person is not verified. */
  needsVerification?: boolean;
};

/** A café a community meets at, on its page. */
export type MeetingCafe = Cafe & Place & Pick<MapCafe, 'punches' | 'rating' | 'reviews'>;

/** A community's page (12.3 to 12.5, 12.8, 13.1). */
export type CommunityPage = {
  community: CommunityMark & {
    area: string;
    often: string;
    about: string;
    whatsapp: string | null;
    /** Up to 6, in the organisers' order. */
    photos: CommunityPhoto[];
    /** It supplied its own mark. The picture: useCommunityMark (../communityMarks.ts). */
    mark?: boolean;
  };
  organisers: { name: string; role: 'organiser' | 'cohost' }[];
  members: number;
  me: MyMembership;
  /** Joined from an invite: the welcome line shows once (12.5). */
  welcome: boolean;
  nextEvent: EventCard | null;
  /** Every event to come, soonest first, the next one included. */
  upcoming: EventCard[];
  meetsAt: { cafe: MeetingCafe; walkMinutes: number | null }[];
  /** How many came, never who. */
  past: { id: string; title: string; startsAt: string; cafe: Cafe; attended: number }[];
  announcements: Announcement[];
  signedIn: boolean;
};

/** A row of the Communities tab. */
export type CommunityRow = {
  community: CommunityMark;
  tag: string;
  often: string;
  /** "Book circle · meets at Juniper". */
  meetsAt: Cafe | null;
  next: EventCard | null;
  me: MyMembership['kind'];
};

/** The Communities tab (12.1, 12.2). Parts with nothing in them are empty and left out. */
export type CommunitiesTab = {
  /**
   * The event on top: today's, else that of the first day that has one. The person's own first, then
   * the next to start (../eventsTab.ts). It stays until it is over.
   */
  top: EventCard | null;
  /** Every other event of the next 7 days, of all communities, soonest first. */
  week: EventCard[];
  /** Theirs: joined or followed, then by next event. */
  mine: CommunityRow[];
  discover: CommunityRow[];
  /** The ones the person organises (12.15, 12.16); in no other part. Absent in an older saved copy. */
  managed?: CommunityRow[];
  /** Their request for a community, or null. Absent when it could not be read: then there is no +. */
  request?: CommunityRequest | null;
  signedIn: boolean;
};

/** What a Managed by you row says first: people who wait, then a café that has not answered. */
export type ManagedNeed = { kind: 'people'; count: number } | { kind: 'cafe'; cafe: string };

/** Roughly how many people, and how often (12.17), as the form offers them. */
export const REQUEST_PEOPLE = ['Under 10', '10 to 30', '30 to 100', 'Over 100'] as const;
export const REQUEST_OFTEN = [
  'Every week',
  'Twice a month',
  'Every month',
  'Now and then',
] as const;

/** What a person fills in to ask for a community (12.17). `kind` is one of COMMUNITY_TAGS. */
export type CommunityRequestInput = {
  name: string;
  kind: string;
  about: string;
  /** An Instagram or WhatsApp group link. */
  link: string;
  people: string;
  often: string;
};

/** A person's request for a community (12.18 to 12.21): one at a time, answered by the team. */
export type CommunityRequest = CommunityRequestInput & {
  id: string;
  status: 'waiting' | 'declined' | 'approved';
  sentAt: string;
  /** Seven days after it was sent. */
  answerBy: string;
  answeredAt: string | null;
  /** Declined: why, in the team's own words. */
  reason: string | null;
  /** False once one was declined for breaking the rules: they cannot ask again. */
  canSendAgain: boolean;
  /** Approved: the community it became. */
  communityId: string | null;
};

/** 12.9 and 12.10: one community's settings, and what leaving would leave. */
export type CommunitySettings = {
  community: CommunityMark;
  me: MyMembership;
  /** Events the customer is still going to or waiting for. */
  stillGoing: EventCard[];
};

/** What a report is about (12.11). */
export type ReportTarget = {
  kind: 'community' | 'event';
  id: string;
  name: string;
  /** The community's name, for its mark; the same as `name` for a community. */
  community: string;
};

/** The community board (11.2): by verified attendances this season, never by members. */
export type CommunityBoard = {
  /** "December". */
  season: string;
  rows: {
    rank: number;
    community: CommunityMark;
    events: number;
    cafes: string[];
    attended: number;
    yours: boolean;
  }[];
};

/** What being scanned at an event gave (9.4). */
export type EventCheckIn = {
  event: EventCard;
  /** Event XP: 30, or 0 with why. */
  xp: number;
  noXp: 'organiser' | 'staff' | 'daily_limit' | null;
  walkIn: boolean;
  /** Extra punches from the café's perk. */
  bonusPunches: number;
  perk: EventPerk;
};

/** An event request the café answers (14.3, 17.1). */
export type EventRequest = {
  eventId: string;
  community: CommunityMark & { pastEvents: number };
  organiser: string;
  title: string;
  startsAt: string;
  endsAt: string;
  capacity: number;
  audience: EventAudience;
  approval: boolean;
  repeat: 'none' | 'weekly' | 'monthly';
  note: string;
  answerBy: string;
  /** A new time or café for an event already accepted. */
  isChange: boolean;
  /** Already answered elsewhere: who and when. */
  answered: { by: string; at: string; accepted: boolean } | null;
};

/** One event in the organiser's list (13.6). */
export type OrganiserEvent = KnownEvent & {
  state: 'requested' | 'lapsed' | 'confirmed' | 'declined' | 'cancelled' | 'done';
  /**
   * Whether the café was asked. Confirmed without being asked is "Posted", with it "Accepted". A café
   * that got its card later does not change it.
   */
  asked: boolean;
  /** People waiting for the organiser's answer. */
  pending: number;
  waitlist: number;
  change: { cafe: Cafe; startsAt: string; endsAt: string; answerBy: string } | null;
  /** Until when the café may answer; null where nobody was asked. */
  answerBy: string | null;
  locked: boolean;
  attended: number;
  /** What the organiser wrote about it; changed in 13.8. */
  description?: string;
  /** A repeating event: cancelling asks whether it is this one or all that are left (13.9). */
  repeat?: 'none' | 'weekly' | 'monthly';
  /** Why the café said no, the last time it was asked. */
  declineReason?: string | null;
  /** Why it was cancelled, as the hosts read it: in their own words, or the team's. */
  cancelReason?: string | null;
};

/** A person asking to join an approval event (13.10). Names and past events, never numbers. */
export type JoinRequest = { userId: string; name: string; initials: string; cameTo: number };

/** The organiser's tools for one community (13.1 to 13.12). */
export type OrganiserView = {
  community: CommunityPage['community'];
  events: OrganiserEvent[];
  reach: { members: number; followers: number };
  /** When the next announcement may go out; null when it may now. */
  nextAnnouncementAt: string | null;
  /** Events with a message due that does not count as the day's announcement. Real data only. */
  messagesDue?: { eventId: string; what: 'cancelled' | 'changed' }[];
  inviteCode: string | null;
  /** The invite link the door QR opens (13.7): the community, ready to join. */
  inviteLink?: string | null;
  /** The organiser on the phone, as the page names them: "Zara Iqbal". */
  you?: string;
  /**
   * Every active café, with its hours: an event can be at any of them. One with a card (`hasCard`) is
   * asked first. There can be some hundreds.
   */
  cafes: (MapCafe & Pick<CafeHours, 'week'>)[];
};
