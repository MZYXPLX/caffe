// Hangouts (docs/contracts/hangouts.md): somebody asks a few people to meet. Who sees one, who gets in
// and where it is are the server's to say; this is what its answers look like to the screens.
//
// The place is given to the starter and to who they accepted. A friend of the starter gets it as well
// while one is on at a café (docs/LAUNCH-FLOWS.md, flow 13), and nobody else ever. Nothing here is kept
// on the phone with a place in it, nor any hangout that is on now (copies.ts).
import type { PageCommunity, PersonReportReason } from './people';

/** Somebody in a hangout: the first name, and what helps to judge a meeting. */
export type HangoutPerson = {
  id: string;
  name: string;
  initials: string;
  /** Ready to show: the main photo of their page, else their approved picture. Null: the initials. */
  photo: string | null;
  /** The month they joined, "2026-06". */
  since: string;
  communities: PageCommunity[];
};

/**
 * `on`: from the start until its chat closes, 24 hours later. One that was started at a café (`now`) is
 * on from the first moment until `until`, or until its starter leaves the café, and then `over`.
 */
export type HangoutStatus = 'coming' | 'on' | 'over' | 'cancelled';
/** `declined` is also somebody who was taken out: nobody is told which. */
export type MyPlace = 'starter' | 'going' | 'asked' | 'declined' | 'none';
/** The states of the button (21.7), and `verify` for somebody the team has not checked. */
export type HangoutButton =
  'verify' | 'ask' | 'requestSent' | 'youAreGoing' | 'full' | 'cancelled' | 'over';

export type Hangout = {
  id: string;
  title: string;
  /**
   * Not verified: only the title, the day and the area are known. Not so for a friend's that is on now:
   * its café is known, and the button is `verify`.
   */
  locked: boolean;
  /** Started at a café, and on at once. False for one that was planned, also while that is on. */
  now: boolean;
  status: HangoutStatus;
  /** ISO: when one that is `now` ends by itself. Null for a planned one, and while it is locked. */
  until: string | null;
  /**
   * The name of the café or the place, for who may know it: the starter, who they accepted, and a friend
   * of the starter while it is on now. Null for everybody else, and in a copy.
   */
  where: string | null;
  /** First names of who is going, in the order they were accepted. Only for the starter. */
  coming: string[] | null;
  /** "2027-01-03". */
  day: string;
  /**
   * The neighbourhood, or its group where few cafés are in it. Null, the city alone, where even that
   * would say too much, and far from every neighbourhood with a café.
   */
  area: string | null;
  city: string;
  /** Null while it is locked, or only a copy is known. */
  startsAt: string | null;
  womenOnly: boolean;
  /** How many can come, without the starter. */
  people: number | null;
  going: number | null;
  placesLeft: number | null;
  /** Null also when they deleted their account, or it began and this person is not in it. */
  starter: HangoutPerson | null;
  /** Null while only a copy is known. */
  mine: MyPlace | null;
  /** Only for the starter: how many wait for an answer. */
  waiting: number | null;
  /** Null for the starter, and for somebody who was declined. */
  button: HangoutButton | null;
};

export type HangoutsTab = {
  access: 'ok' | 'verify' | 'suspended';
  /** Their own planned hangout, still to come: one at a time. */
  own: string | null;
  /** Their own that is on now: one at a time as well, and neither counts against the other. */
  ownNow: string | null;
  /** On now: their own, then the ones they are in or asked for, then the ones they could join. */
  onNow: Hangout[];
  /** Planned ones: theirs, the ones they go to and the ones they asked for, the soonest first. */
  yours: Hangout[];
  /** The other planned ones that have room, the soonest first. */
  open: Hangout[];
};

/** A hangout behind the line above the map. `group`: "Gulberg" for Gulberg II; null without an area. */
export type NearHangout = Hangout & { group: string | null };

/** An event as somebody who is not verified may know it: never when or where. */
export type NearEvent = {
  id: string;
  title: string;
  /** "2027-01-03". */
  day: string;
  /** The neighbourhood, or the city where that would say which café it is. */
  area: string;
  group: string | null;
  /** `mark`: it supplied its own. The picture: useCommunityMark (../communityMarks.ts). */
  community: { id: string; name: string; mark: boolean };
};

/**
 * What the person could still join in the whole city in the next 7 days (flow 3): on now first, then the
 * soonest. Not their own, not one they asked for, go to or were declined from, and not a full one. For
 * the part around the person: `nearLine` (../near.ts).
 */
export type NearHangouts = {
  access: HangoutsTab['access'];
  /** Every group of neighbourhoods; one that has a single neighbourhood is there too. */
  groups: { group: string; areas: string[] }[];
  hangouts: NearHangout[];
  /** Empty for verified people: they see the marks of events on the map. */
  events: NearEvent[];
};

export type HangoutCafe = {
  id: string;
  name: string;
  area: string;
  city: string;
  address: string;
  lat: number;
  lon: number;
};
export type HangoutPlace =
  { kind: 'cafe'; cafe: HangoutCafe } | { kind: 'elsewhere'; name: string };

export type HangoutPage = Hangout & {
  /**
   * Who is going, in the order they were accepted, without the reader. Of one that is on now only for who
   * is in it: for everybody else it is empty, and only `placesLeft` says something.
   */
  guests: HangoutPerson[];
  /**
   * Null for everybody but the starter, who they accepted and, while it is on now, a friend of the
   * starter: with `mine` none or asked it means "You see the café because you are friends."
   */
  place: HangoutPlace | null;
  chatId: string | null;
};

export type HangoutRequests = {
  id: string;
  title: string;
  /** Started at a café: people ask and are answered while it is `on`. A planned one: while `coming`. */
  now: boolean;
  status: HangoutStatus;
  /** As `Hangout.until`. */
  until: string | null;
  people: number;
  going: number;
  /** Accept is grey (21.12). */
  full: boolean;
  /** In the order they asked. */
  waiting: HangoutPerson[];
  guests: HangoutPerson[];
};

/** Where it is, as the starter picked it. `near` is a spot in the area they chose for it. */
export type PlaceDraft =
  | { kind: 'cafe'; cafeId: string; name: string; area: string }
  | { kind: 'elsewhere'; name: string; area: string; near: { lat: number; lon: number } };

export type HangoutDraft = {
  title: string;
  /** ISO. */
  startsAt: string;
  people: number;
  womenOnly: boolean;
  place: PlaceDraft;
};
/** What is left out stays as it is. */
export type HangoutChanges = Partial<HangoutDraft>;

/** Starts one at the café the person is checked in at. It is on at once, for two hours. */
export type StartNow = {
  /**
   * A uuid, made once for each time the sheet opens (`uuid.v4()` of expo): trying again after a lost
   * connection gives the same hangout. It is not the hangout's id: that is in the answer.
   */
  id: string;
  /** The check-in it is started from (`CheckIn.id`). */
  checkInId: string;
  title: string;
  people: number;
  womenOnly: boolean;
};
/** What is chosen already when the sheet opens (flow 9). */
export const START_NOW_FIRST = { title: 'Coffee and a chat', people: 3 } as const;

export const HANGOUT_LIMITS = { title: 60, place: 120, least: 2, most: 8, daysAhead: 14 } as const;

/** The server's word (contract, "Refusals"). */
export type HangoutRefusal =
  | 'not_found'
  | 'verify'
  | 'terms'
  | 'suspended'
  | 'words'
  | 'contact'
  /** Too many in 24 hours: `until` says when it works again. */
  | 'day'
  /** They have one to come already: `hangoutId`. */
  | 'one_open'
  /** One of theirs is on now already: `hangoutId`. */
  | 'hangout_on'
  /** They are not checked in there any more, so there is no café to start it at. */
  | 'not_here'
  | 'full'
  | 'declined'
  | 'cancelled'
  | 'started'
  | 'over'
  | 'women'
  /** Fewer people than are going already. */
  | 'going'
  /** Who can ask is fixed once somebody is going. */
  | 'who'
  | 'place_in_title'
  | 'starts_at'
  | 'point'
  | 'signed_out'
  | 'refused';

export type HangoutAnswer<T> =
  { ok: true; data: T } | { ok: false; reason: HangoutRefusal; until?: string; hangoutId?: string };

/** Every read and write throws when it did not get there, and answers `ok: false` when refused. */
export type HangoutsSource = {
  /** Null when nobody is signed in. */
  tab(): Promise<HangoutsTab | null>;
  /** Null: not there, not for this person, or over without them. It never says which. */
  page(id: string): Promise<HangoutPage | null>;
  /** Null for anybody but the starter. */
  requests(id: string): Promise<HangoutRequests | null>;

  /** What is on around here, for the line above the map and its list. Null when signed out. */
  near(): Promise<NearHangouts | null>;

  start(draft: HangoutDraft): Promise<HangoutAnswer<HangoutPage>>;
  startNow(start: StartNow): Promise<HangoutAnswer<HangoutPage>>;
  change(id: string, changes: HangoutChanges): Promise<HangoutAnswer<HangoutPage>>;
  cancel(id: string): Promise<HangoutAnswer<HangoutPage>>;

  ask(id: string): Promise<HangoutAnswer<HangoutPage>>;
  /** Null after it: they do not see it any more, as when they hid who started it. */
  withdraw(id: string): Promise<HangoutAnswer<HangoutPage | null>>;
  leave(id: string): Promise<HangoutAnswer<HangoutPage | null>>;
  answer(id: string, personId: string, accept: boolean): Promise<HangoutAnswer<HangoutRequests>>;
  remove(id: string, personId: string): Promise<HangoutAnswer<HangoutRequests>>;

  /** The hangout, and with it who started it. */
  report(id: string, reason: PersonReportReason, note: string): Promise<HangoutAnswer<null>>;
  /** Somebody met in it, also when they left or blocked this person since. */
  reportPerson(
    id: string,
    personId: string,
    reason: PersonReportReason,
    note: string,
  ): Promise<HangoutAnswer<null>>;

  /** Reads again wherever hangouts show. */
  refresh(): void;
};

const no = async () => null;
const refused = async () => ({ ok: false as const, reason: 'signed_out' as const });

export const emptyHangouts: HangoutsSource = {
  tab: no,
  page: no,
  requests: no,
  near: no,
  start: refused,
  startNow: refused,
  change: refused,
  cancel: refused,
  ask: refused,
  withdraw: refused,
  leave: refused,
  answer: refused,
  remove: refused,
  report: refused,
  reportPerson: refused,
  refresh: () => {},
};
