// Hangouts (docs/contracts/hangouts.md): somebody asks a few people to meet. Who sees one, who gets in
// and where it is are the server's to say; this is what its answers look like to the screens.
//
// The place is given to the starter and to who they accepted, and to nobody else. It is on the page of
// one hangout only, never in a list, and nothing here is kept on the phone with a place in it
// (copies.ts).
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

/** `on`: from the start until its chat closes, 24 hours later. */
export type HangoutStatus = 'coming' | 'on' | 'over' | 'cancelled';
/** `declined` is also somebody who was taken out: nobody is told which. */
export type MyPlace = 'starter' | 'going' | 'asked' | 'declined' | 'none';
/** The states of the button (21.7), and `verify` for somebody the team has not checked. */
export type HangoutButton =
  'verify' | 'ask' | 'requestSent' | 'youAreGoing' | 'full' | 'cancelled' | 'over';

export type Hangout = {
  id: string;
  title: string;
  /** Not verified: only the title, the day and the area are known. */
  locked: boolean;
  status: HangoutStatus;
  /** "2027-01-03". */
  day: string;
  /** Null when it is far from every neighbourhood with a partner café. */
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
  /** Their own hangout to come: one at a time. */
  own: string | null;
  /** Theirs, the ones they go to and the ones they asked for, the soonest first. */
  yours: Hangout[];
  /** The others to come that have room, the soonest first. */
  open: Hangout[];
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
  /** Who is going, in the order they were accepted, without the reader. */
  guests: HangoutPerson[];
  /** Null for everybody but the starter and who they accepted. */
  place: HangoutPlace | null;
  chatId: string | null;
};

export type HangoutRequests = {
  id: string;
  title: string;
  status: HangoutStatus;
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
  /** Null: not there, or not for this person. It never says which. */
  page(id: string): Promise<HangoutPage | null>;
  /** Null for anybody but the starter. */
  requests(id: string): Promise<HangoutRequests | null>;

  start(draft: HangoutDraft): Promise<HangoutAnswer<HangoutPage>>;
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
  start: refused,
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
