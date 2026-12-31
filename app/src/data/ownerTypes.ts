// What the café owner's screens can ask of the data (page 14). The owner is the person signed in
// on their own phone with their own number: no PIN here. Reads answer null where there is no data
// or the person does not own the café; writes answer { ok: false, reason } when a rule refuses.
// Event requests (14.3) are the communities part's: `communitiesData().requests` and
// `answerEvent`, the same request the counter phone answers (17.1).
import type { CafeLook } from '../lib/cafeIcon';
import type { CafeRank, EventPerk, MapCafe } from './types';

export type OwnerResult<T = object> = ({ ok: true } & T) | { ok: false; reason: string };

/** A café the signed-in person owns: for the switch next to the name (14.1). */
export type OwnedCafe = { id: string; name: string };

/** One of the four numbers of the last 7 full days, and the same seven days before. */
export type WeekFigure = { now: number; before: number };

/** Manage café (14.1), or its first week (14.2) while nobody has been scanned. */
export type ManageCafe = {
  cafe: MapCafe;
  /** The owner's staff id: who answers an event request (14.3). */
  staffId: string;
  /** Every café this person owns, this one included. */
  cafes: OwnedCafe[];
  /** Nobody has been scanned here yet (14.2): no numbers and no chart. */
  firstWeek: boolean;
  /** The last 7 full days: the first and last day (ISO, local midnight). */
  from: string;
  to: string;
  visits: WeekFigure;
  punches: WeekFigure;
  rewards: WeekFigure;
  newCards: WeekFigure;
  /** Visits on each of those days, the oldest first. */
  days: { day: string; visits: number }[];
  /** Event requests waiting for an answer, the soonest to lapse first. Null: not known. */
  requests: { count: number; firstId: string | null; answerBy: string | null } | null;
  reviews: { rating: number | null; count: number; rank: CafeRank | null; noReply: number };
  look: CafeLook;
  /** "6 punches = 1 free drink". Set by the Commotion team. */
  punchCard: string;
  /** Who works at the counter, by name. Changed by the Commotion team. */
  staff: string[];
};

export type OwnerReviewFilter = 'noReply' | 'all' | 'reported';

export const OWNER_REVIEW_FILTERS: { key: OwnerReviewFilter; label: string }[] = [
  { key: 'noReply', label: 'No reply yet' },
  { key: 'all', label: 'All' },
  { key: 'reported', label: 'Reported' },
];

/** One review as the owner sees it. The owner never sees a phone number. */
export type OwnerReview = {
  id: string;
  name: string;
  initials: string;
  visitedAt: string;
  /** From a check-in at a café without a punch card ("Checked in"), not from a barista's scan. It stays. */
  checkedIn: boolean;
  stars: number;
  text: string;
  /** The café's reply, if it wrote one. */
  reply: string | null;
  /** This café reported it, and the Commotion team is checking. */
  reported: boolean;
};

/** Your café's reviews (14.4). */
export type OwnerReviews = {
  cafe: MapCafe;
  rating: number | null;
  count: number;
  rank: CafeRank | null;
  /** How many each filter holds. */
  counts: Record<OwnerReviewFilter, number>;
  /** No reply yet first, then the newest visit. */
  reviews: OwnerReview[];
};

/** Five reasons (14.6). A low score is not one. */
export const OWNER_REPORT_REASONS = [
  'Not about a visit to my café',
  'Rude, hateful or threatening',
  'Shares private details',
  'Fake or spam',
  'Something else',
] as const;

export type OwnerReportReason = (typeof OWNER_REPORT_REASONS)[number];

/** A café's reply, up to 300 characters (CLAUDE.md, Reviews). */
export const REPLY_MAX_CHARS = 300;
/** A note for the Commotion team with a report. */
export const OWNER_NOTE_MAX_CHARS = 300;
/** The Commotion team answers a report within 3 days. */
export const REPORT_ANSWER_DAYS = 3;
/** The owner changes the look once every 30 days; the Commotion team at any time (14.8). */
export const LOOK_EVERY_DAYS = 30;

/** Icon and colour (14.8, 14.9). */
export type LookView = {
  cafe: MapCafe;
  look: CafeLook;
  /** When the owner may change it again (ISO); null when they may now. */
  nextChangeAt: string | null;
};

/** The phones that are this café's counter now, the newest first. */
export type CounterPhones = {
  cafeName: string;
  phones: { id: string; since: string; lastUsedAt: string | null }[];
  /**
   * Whether the owner who is reading has a PIN of their own here, which turns a counter phone off on
   * the phone itself. Null while the server has not said: nothing is claimed then.
   */
  myPinIsSet: boolean | null;
};
/** What the owner types on the counter phone, and until when: "K7P4-8QMX", 10 minutes. */
export type CounterCode = { code: string; expiresAt: string };

export type OwnerSource = {
  /** The cafés the signed-in person owns; null when signed out. */
  cafes(): Promise<OwnedCafe[] | null>;
  manage(cafeId: string): Promise<ManageCafe | null>;
  reviews(cafeId: string, filter: OwnerReviewFilter): Promise<OwnerReviews | null>;
  review(reviewId: string): Promise<(OwnerReview & { cafeId: string; cafeName: string }) | null>;
  /** Writes the café's reply, or edits it. The customer gets a push. */
  reply(reviewId: string, text: string): Promise<OwnerResult>;
  deleteReply(reviewId: string): Promise<OwnerResult>;
  /** Reports a review to the Commotion team. It stays up while they check. */
  report(reviewId: string, reason: OwnerReportReason, note: string): Promise<OwnerResult>;
  look(cafeId: string): Promise<LookView | null>;
  /** Saves a new look: it shows everywhere, the map included. */
  saveLook(cafeId: string, look: CafeLook): Promise<OwnerResult<{ nextChangeAt: string }>>;
  /**
   * What the café gives people who come to an event (14.3), saved once it is accepted: a change
   * of café makes it this café's event only then. `wholeRun` covers every event of a repeating one.
   */
  setEventPerk(eventId: string, perk: EventPerk, wholeRun: boolean): Promise<OwnerResult>;
  /** The cafés they own with the ones that are not open yet, which `cafes` leaves out. */
  counterCafes(): Promise<OwnedCafe[] | null>;
  /** Null for anyone but the café's owner. A café that is not open yet counts too. */
  counter(cafeId: string): Promise<CounterPhones | null>;
  /** A new code for setting up a counter phone. It replaces the café's last one. */
  makeCounterCode(cafeId: string): Promise<OwnerResult<CounterCode>>;
  /** That phone stops being the counter, and finds out when it is used next. */
  turnOffCounter(phoneId: string): Promise<OwnerResult>;
};

const no = async () => null;
const refused = async () => ({ ok: false as const, reason: 'no_data' });

/** Knows nothing: what a production build reads until the server source exists. */
export const emptyOwner: OwnerSource = {
  cafes: no,
  manage: no,
  reviews: no,
  review: no,
  reply: refused,
  deleteReply: refused,
  report: refused,
  look: no,
  saveLook: refused,
  setEventPerk: refused,
  counterCafes: no,
  counter: no,
  makeCounterCode: refused,
  turnOffCounter: refused,
};
