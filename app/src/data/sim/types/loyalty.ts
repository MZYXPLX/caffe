// The loyalty part: visits, cards, rewards, the XP ledger, flags and invites (pages 9 and 10).
import type { Json, JsonObject } from './world';

export type VisitMethod = 'pass' | 'phone' | 'card';

/** What happened to a printed one-time card, by its code. One nobody touched has no entry. */
export type PrintedCardLog = {
  drinks?: number;
  /** The barista who switched it on last. */
  staffId?: string;
  switchedOnAt?: string;
  /** The end of its one day, fixed the first time it is switched on. */
  worksUntil?: string;
  off?: boolean;
  withdrawn?: boolean;
  usedAt?: string;
  userId?: string;
  visitId?: string;
  /** The punches on that person's card right after, for the same answer again. */
  punchesAfter?: number;
};

export type SimVisit = {
  id: string;
  userId: string;
  cafeId: string;
  brandId: string;
  /** The staff member who recorded it; null for invented visits before the world began. */
  staffId: string | null;
  drinks: number;
  method: VisitMethod;
  deviceId: string | null;
  codeWindow: number | null;
  at: string;
  undoneAt: string | null;
  undoneStaffId: string | null;
  /** Punches left on the card by this visit: its drinks less the full cards it turned into rewards. */
  punchesNet: number;
  rewardIds: string[];
};

export type SimCard = { userId: string; brandId: string; punches: number; joinedAt: string };

export type SimReward = {
  id: string;
  userId: string;
  brandId: string;
  /** The café whose visit filled the card (D48). */
  cafeId: string;
  visitId: string;
  /** The brand's reward text when the card filled. */
  item: string;
  earnedAt: string;
  expiresAt: string;
  redeemedAt: string | null;
  redeemedCafeId: string | null;
  redeemedStaffId: string | null;
  voidedAt: string | null;
};

export type XpSource = 'visit' | 'first_visit' | 'undo' | 'seed' | 'event' | 'challenge';

/** One row of the append-only XP ledger. */
export type XpRow = {
  id: string;
  userId: string;
  /** "Lahore:2026-12": one season per city per calendar month. */
  season: string;
  delta: number;
  source: XpSource;
  cafeId: string | null;
  visitId: string | null;
  at: string;
  /** For an undo row: the row it reverses. */
  reverses: string | null;
  /** For a challenge row: the challenge it pays, once a season. */
  challenge?: string;
};

export type SimFlag = {
  id: string;
  kind: 'large_order';
  cafeId: string;
  userId: string;
  staffId: string | null;
  visitId: string;
  drinks: number;
  at: string;
};

export type CardInvite = {
  id: string;
  phone: string;
  brandId: string;
  /** The Lahore day it was sent, 2026-12-15: one invite per number, brand and day. */
  day: string;
  visitId: string;
  status: 'sending' | 'sent' | 'failed';
  channel: string | null;
};

/**
 * A visit before the world began that counts toward this season's challenges (page 11). Its
 * punches and XP are already in the cards and the seed row, so it is not a visit of its own.
 */
export type SeasonVisit = { userId: string; cafeId: string; at: string };

/** Season XP of the invented people on the leaderboard: [id, xp, reached at (ms)]. */
export type FieldEntry = [string, number, number];

/** Punches of an order given to a friend (docs/contracts/friends.md). */
export type SimShare = {
  id: string;
  /** One for each time the payer confirmed: the same one shares once. */
  requestId: string;
  visitId: string;
  brandId: string;
  cafeId: string;
  from: string;
  to: string;
  punches: number;
  at: string;
  /** How many came back when a barista undid the order; null while it stands. */
  takenBack: number | null;
};

export type LoyaltyPart = {
  visits: SimVisit[];
  cards: SimCard[];
  rewards: SimReward[];
  xp: XpRow[];
  flags: SimFlag[];
  /** The first result of each recent visit, so a repeat scan returns it (private.visit_results). */
  results: Record<string, Json>;
  /** Adds by phone, per café and request id, so a retry returns the first result. */
  addRequests: { cafeId: string; requestId: string; visitId: string; result: JsonObject }[];
  invites: CardInvite[];
  /** In the order they were made. Left out: none yet. */
  shares?: SimShare[];
  /** Everyone else on this season's board. */
  field: { season: string; entries: FieldEntry[] };
  /** Visits before the world began that count toward challenges (N8). */
  seasonVisits?: SeasonVisit[];
  /** The challenges running, by id (launch day); absent for every one. */
  challenges?: string[];
  /** Printed one-time cards that were switched on, used or withdrawn, by code. */
  printed?: Record<string, PrintedCardLog>;
  /** Refused tries of a printed card in the last hour. */
  cardTries?: { userId: string; at: number }[];
  seq: number;
};
