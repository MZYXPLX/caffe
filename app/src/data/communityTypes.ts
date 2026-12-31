// What the community and event screens can ask of the data (pages 12, 13 and 17, 9.4, 11.2).
// Reads answer null where there is no data (production, or no such community); writes answer
// { ok: false, reason } when a rule refuses, with the rule's reason.
import type {
  CommunitiesTab,
  CommunityBoard,
  CommunityMark,
  CommunityPage,
  CommunityPhoto,
  CommunityRequest,
  CommunityRequestInput,
  CommunitySettings,
  EventAudience,
  EventCheckIn,
  EventPage,
  EventPerk,
  LockedEvent,
  EventRequest,
  JoinRequest,
  ManagedNeed,
  OrganiserView,
  ReportTarget,
  SeasonId,
} from './types';
import type { PriceTerms } from './types/payments';

export type CommunityResult<T = object> = ({ ok: true } & T) | { ok: false; reason: string };

/** Five reasons, safety first (12.11). */
export const COMMUNITY_REPORT_REASONS = [
  'Someone made me feel unsafe',
  'Rude, hateful or threatening',
  'Not what it says it is',
  'Selling or spam',
  'Something else',
] as const;

/** A note for the Commotion team with a report, in characters. */
export const COMMUNITY_REPORT_NOTE_MAX = 300;

export type CommunityReportReason = (typeof COMMUNITY_REPORT_REASONS)[number];

/** An event an organiser posts (13.5). Times are milliseconds since 1970. */
export type PostInput = {
  /**
   * A uuid, made once for each opened form (`uuid.v4()` of expo): trying again after a lost answer with
   * the same one gives the same event.
   */
  id: string;
  communityId: string;
  cafeId: string;
  title: string;
  description: string;
  startsAt: number;
  endsAt: number;
  capacity: number;
  audience: EventAudience;
  /** The organisers answer each person. Fixed once it is posted. */
  approval: boolean;
  walkIns: boolean;
  repeat: 'none' | 'weekly' | 'monthly';
  /** To the café, where it is asked. */
  note: string;
  /** For the whole run; null is free. Posted with it or not at all. */
  price: PriceTerms | null;
};

/** What came of it. A repeating event is several. */
export type Posted = {
  eventIds: string[];
  /** The café has no card, so nobody was asked: people can see it now. */
  live: boolean;
  /** Until when the café may answer; null where it was not asked. */
  answerBy: string | null;
};

/** What in an organiser's words says where an event is. A warning, never a refusal. */
export type TextWarning = 'cafe' | 'street';

/** What an organiser changes (13.8). A new time or café is asked of a café with a card. */
export type ChangeInput = {
  capacity?: number;
  description?: string;
  cafeId?: string;
  startsAt?: number;
  endsAt?: number;
  walkIns?: boolean;
};

export type PageInput = {
  kind?: string;
  about?: string;
  whatsapp?: string | null;
  /**
   * All of them in their order: one the page has by its `path`, one just picked with `path` null and
   * the file to send. The simulated world needs no file.
   */
  photos?: { path: string | null; uri: string | null; bytes?: Uint8Array }[];
  /** The paths the page had when it was opened, so that nobody else's change is undone. */
  had?: string[];
  /** The mark just picked, square; null takes the mark off. */
  mark?: { uri: string; bytes?: Uint8Array } | null;
};

export type CommunitiesSource = {
  /** The simulated world: an invented photo stands in for the phone's own picker. */
  invented: boolean;
  /** Whether events have a waitlist, approval, their organiser's tools and the café's answer. */
  eventLife: boolean;
  // Customers
  tab(): Promise<CommunitiesTab | null>;
  community(id: string): Promise<CommunityPage | null>;
  /** Null for no such event and for one that is not for this person alike: the two are the same. */
  event(id: string): Promise<EventPage | LockedEvent | null>;
  settings(communityId: string): Promise<CommunitySettings | null>;
  /** Null for what this person cannot see, as if there were none. */
  reportTarget(kind: 'community' | 'event', id: string): Promise<ReportTarget | null>;
  /** Every community's own mark, by its id; null where nobody is signed in to see them. */
  marks(): Promise<Record<string, CommunityPhoto> | null>;
  /** The community an invite link opens (6.8, 12.5); null for an unknown code. */
  invite(code: string): Promise<CommunityMark | null>;
  /** The community board (11.2) of a season, "2026-11", or of the running one. */
  board(season?: SeasonId): Promise<CommunityBoard | null>;
  /** What a visit's scan at an event gave (9.4); null when it did not check in. */
  eventCheckIn(visitId: string): Promise<EventCheckIn | null>;
  join(communityId: string): Promise<CommunityResult>;
  /** To hear of its events without being a member. A member is never a follower as well. */
  follow(communityId: string): Promise<CommunityResult>;
  /** Leave, or unfollow. Places at events stay until cancelled. */
  leave(communityId: string): Promise<CommunityResult>;
  /** What this community may tell the person about. Refused as not_in for who is not in it. */
  setAlerts(
    communityId: string,
    alerts: { events?: boolean; announcements?: boolean },
  ): Promise<CommunityResult>;
  /** Show my name (12.9): one answer for every community, wherever it is changed. */
  setShowName(show: boolean): Promise<CommunityResult>;
  /** The answer to 12.14; closing it is false. */
  answerNameAsk(show: boolean): Promise<CommunityResult>;
  /**
   * Going, Join waitlist or Request to join, by the event. `held` at a paid event: now they pay.
   * Refused as host for who runs it, as walking in is.
   */
  rsvp(eventId: string): Promise<CommunityResult<{ status: string; position: number | null }>>;
  /** Cancel, Leave waitlist, take back a request, or give back a place taken by walking in. */
  cancelRsvp(eventId: string): Promise<CommunityResult>;
  /** Takes a place while the event is on, where walk-ins are on and there is room. */
  walkIn(eventId: string): Promise<CommunityResult<{ held: boolean }>>;
  /**
   * To the Commotion team, which answers within 3 days. Nothing is hidden by it, and the organisers
   * are not told. The same thing again while the first is open is the same report. Refusals:
   * not_found, and day for more than 50 in 24 hours.
   */
  report(
    target: { kind: 'community' | 'event'; id: string },
    reason: CommunityReportReason,
    note: string,
  ): Promise<CommunityResult>;
  /** The welcome line of 12.5 has shown. */
  welcomeShown(communityId: string): Promise<void>;
  /** Signed in from an invite link: joins, with the welcome line to show. */
  joinFromInvite(code: string): Promise<CommunityResult<{ communityId: string }>>;

  // Asking for a community (12.17 to 12.21). Refusals: name_taken, bad_link, already_waiting,
  // already_organiser, not_allowed.
  /** The person's latest request, or null when there is none or they took it back. */
  communityRequest(): Promise<CommunityRequest | null>;
  sendCommunityRequest(input: CommunityRequestInput): Promise<CommunityResult>;
  withdrawCommunityRequest(): Promise<CommunityResult>;

  // Organisers (page 13)
  /** What waits in each of these communities the person organises, by id (12.15). */
  managedNeeds(communityIds: string[]): Promise<Record<string, ManagedNeed> | null>;
  organiser(communityId: string): Promise<OrganiserView | null>;
  joinRequests(eventId: string): Promise<JoinRequest[] | null>;
  /** What in these words says where the event is. Empty when nothing does, or it cannot be asked. */
  textWarnings(
    communityId: string,
    text: string,
    about?: { cafeId?: string; eventId?: string },
  ): Promise<TextWarning[]>;
  /**
   * All of it or nothing, and never twice. Refusals: signed_out, not_organiser, verify; of the form
   * no_title, title, description, note (too long), capacity, words; of the café and the time
   * not_partner (no longer there), ends_before_start, in_the_past, cafe_closed; of the price
   * not_approved, price, refund_rule, refund_text, method, account_name, account_number, bank; day for
   * the eleventh in 24 hours; not_saved when the answer did not come: send the same form again.
   */
  post(input: PostInput): Promise<CommunityResult<Posted>>;
  /** `requested`: a new time or café waits for the café's answer. False: all of it is so now. */
  change(eventId: string, input: ChangeInput): Promise<CommunityResult<{ requested: boolean }>>;
  cancelEvent(eventId: string, reason: string, scope: 'one' | 'rest'): Promise<CommunityResult>;
  answerJoin(
    eventId: string,
    userId: string,
    answer: 'approve' | 'waitlist' | 'decline',
  ): Promise<CommunityResult>;
  announce(
    communityId: string,
    text: string,
    eventId: string | null,
  ): Promise<CommunityResult<{ id: string; members: number; followers: number }>>;
  deleteAnnouncement(id: string): Promise<CommunityResult>;
  /**
   * Refusals: changed (another organiser saved the pictures meanwhile), removed (the team took one
   * off), small, too_big, not_a_picture and day beside those of its words.
   */
  editPage(communityId: string, input: PageInput): Promise<CommunityResult>;

  // The host café (14.3, 17.1)
  // `shiftToken` is the owner's shift on the counter phone; without it, the owner signed in on
  // their own phone.
  requests(cafeId: string, shiftToken?: string): Promise<EventRequest[] | null>;
  request(eventId: string, shiftToken?: string): Promise<EventRequest | null>;
  /** Accept with a perk, or decline with a reason. `staffId` is the owner who answered. */
  answerEvent(
    eventId: string,
    answer: { accept: true; perk: EventPerk } | { accept: false; reason: string },
    staffId: string,
    shiftToken?: string,
  ): Promise<CommunityResult<{ already: { by: string; at: string } | null }>>;
};

const no = async () => null;
const refused = async () => ({ ok: false as const, reason: 'no_data' });

/** Knows nothing: what a production build reads until the server source exists. */
export const emptyCommunities: CommunitiesSource = {
  invented: false,
  eventLife: false,
  tab: no,
  community: no,
  event: no,
  settings: no,
  reportTarget: no,
  marks: async () => ({}),
  invite: no,
  board: no,
  eventCheckIn: no,
  join: refused,
  follow: refused,
  leave: refused,
  setAlerts: refused,
  setShowName: refused,
  answerNameAsk: refused,
  rsvp: refused,
  cancelRsvp: refused,
  walkIn: refused,
  report: refused,
  welcomeShown: async () => {},
  joinFromInvite: refused,
  communityRequest: no,
  sendCommunityRequest: refused,
  withdrawCommunityRequest: refused,
  managedNeeds: no,
  organiser: no,
  joinRequests: no,
  textWarnings: async () => [],
  post: refused,
  change: refused,
  cancelEvent: refused,
  answerJoin: refused,
  announce: refused,
  deleteAnnouncement: refused,
  editPage: refused,
  requests: no,
  request: no,
  answerEvent: refused,
};

/** The one thing a Managed by you row says (12.15), or null when nobody waits. Soonest first. */
export function managedNeedOf(
  events: { state: string; pending: number; cafe: string; changeCafe: string | null }[],
): ManagedNeed | null {
  const count = events.reduce((n, e) => n + (e.state === 'confirmed' ? e.pending : 0), 0);
  if (count > 0) return { kind: 'people', count };
  const asked = events.find((e) => e.state === 'requested' || e.changeCafe !== null);
  return asked ? { kind: 'cafe', cafe: asked.changeCafe ?? asked.cafe } : null;
}
