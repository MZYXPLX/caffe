// Paid events (D127, docs/contracts/paid-events.md). Commotion never holds, moves or promises money:
// every state here is what the person or the organisers said, and no screen may say more than that.
import type { ReadyPhoto } from './people';

export const REFUND_RULES = ['none', 'until_48h', 'until_24h', 'until_start'] as const;
export type RefundRule = (typeof REFUND_RULES)[number];

export const PAY_METHODS = ['jazzcash', 'easypaisa', 'bank'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];

/** What the server allows an organiser to set (`set_event_price`). */
export const PRICE_MIN = 100;
export const PRICE_MAX = 25_000;
export const REFUND_TEXT_MAX = 200;
export const ACCOUNT_NAME_MAX = 60;
export const BANK_MAX = 40;
export const NOTE_OF_ANSWER_MAX = 200;
export const PAYMENT_REPORT_MAX = 300;

/** What a new place at an event costs, for a verified person. */
export type EventPrice = {
  rs: number;
  refundRule: RefundRule;
  /** The organisers' own words, or ''. */
  refundText: string;
  /** False: the event takes no new paid places right now. */
  taking: boolean;
};

export type PaymentState =
  /** The place is held. Nothing was sent yet. */
  | 'holding'
  /** The picture is with the organisers. */
  | 'sent'
  /** They said "Not received" once: one more picture may be sent. */
  | 'again'
  | 'received'
  | 'not_received'
  /** Time ran out before a picture. */
  | 'lapsed'
  /** Given back or lost before a picture. */
  | 'released';
export type PaymentPlace = 'held' | 'going' | 'gone';

/** Until when a place is held. */
export type HoldTime = {
  /** On the server's clock, to say in words. */
  until: string | null;
  /** The same moment on this phone's clock, in milliseconds, to count down to. */
  deadline: number | null;
};

/** The person's newest payment at an event, as the event itself has it. */
export type EventPayment = HoldTime & {
  id: string;
  state: PaymentState;
  place: PaymentPlace;
  rs: number;
};

/** Where to pay. Only on the pay screen of a person taking a place, and never kept on the phone. */
export type PayDetails = { method: PayMethod; bank: string | null; name: string; number: string };

export const NOT_RECEIVED_REASONS = [
  'nothing_arrived',
  'wrong_amount',
  'cannot_read',
  'other_account',
  'other',
] as const;
export type NotReceivedReason = (typeof NOT_RECEIVED_REASONS)[number];

/** What the organisers said to one picture. */
export type PaymentAnswer = {
  received: boolean;
  reason: NotReceivedReason | null;
  note: string;
  /** Who answered. Only the organisers read it. */
  by?: string;
  at: string;
};

export type Refund = {
  state: 'owed' | 'not_owed' | 'marked' | 'confirmed' | 'reported';
  why: 'rule' | 'event_cancelled' | 'event_changed' | 'no_place' | null;
  markedAt: string | null;
};

/** Why a place is gone. */
export type PaymentEnd =
  | 'cancelled'
  | 'event_cancelled'
  | 'removed'
  | 'not_received'
  | 'lapsed'
  /** Scanned in without a picture: they pay at the event. */
  | 'walked_in'
  | 'free';

/** A picture that was sent. `uri` is null where it cannot be shown here. */
export type ProofPicture = { uri: string | null };

/** The pay screen: the person's own payment at one event. */
export type MyPayment = EventPayment & {
  eventId: string;
  refundRule: RefundRule;
  refundText: string;
  details: PayDetails | null;
  taking: boolean;
  /** The time or the café changed since the place was held: cancelling gives a refund. */
  changed: boolean;
  proof: ProofPicture | null;
  proofAt: string | null;
  answers: PaymentAnswer[];
  ended: PaymentEnd | null;
  refund: Refund | null;
  /** `startsAt` is null where the person may not see the event any more; `day` stays. */
  event: { title: string; startsAt: string | null; endsAt: string | null; day: string | null };
};

export type HoldKind = 'tap' | 'walk_in' | 'early' | 'waitlist';

/** One line of the organisers' list. */
export type HostPayment = HoldTime & {
  id: string;
  /**
   * Null once the person deleted their account; the name alone can be missing too. `id` null: the host and
   * they blocked each other, either way, and the name is "Guest with a ticket", as at the door.
   */
  person: { id: string | null; name: string | null; picture: string | null } | null;
  state: PaymentState;
  place: PaymentPlace;
  rs: number;
  hold: HoldKind;
  proof: ProofPicture | null;
  proofAt: string | null;
  /** The picture before it, after a first "Not received". */
  oldProof: ProofPicture | null;
  answers: PaymentAnswer[];
  ended: PaymentEnd | null;
  refund: Refund | null;
  refundRule: RefundRule;
  changed: boolean;
  checkedIn: boolean;
};

/** What a new place gets now, with where people pay. */
export type PriceTerms = {
  rs: number;
  refundRule: RefundRule;
  refundText: string;
  details: PayDetails;
};

export type EventPayments = {
  event: { id: string; title: string; startsAt: string; status: string };
  /** Null for a free event, and for somebody who left the community. */
  terms: (PriceTerms & { setBy: string; setAt: string; taking: boolean }) | null;
  counts: { holding: number; waiting: number; received: number; refundsOwed: number };
  payments: HostPayment[];
  /** Scanned in at the door without a picture: they pay the organisers there. */
  walkIns: { name: string | null; at: string; checkedIn: boolean }[];
};

/** What waits at one event of an organiser: for a line in Your events. */
export type PaymentsWaiting = {
  eventId: string;
  communityId: string;
  waiting: number;
  refundsOwed: number;
};

export type PaymentProblem =
  'paid_not_received' | 'no_refund' | 'wrong_details' | 'false_proof' | 'other';

export type PaymentResult<T = object> = ({ ok: true } & T) | { ok: false; reason: string };

/** Payments at events. Nothing here has a copy on the phone: every read asks. */
export type PaymentsSource = {
  /** The simulated world lets a drawn picture stand in for a screenshot. */
  invented: boolean;
  /**
   * The person's payment at an event, with where to pay; null when they have none. The server writes
   * down each time the details are read, so ask only for the pay screen.
   */
  mine(eventId: string): Promise<MyPayment | null>;
  /** `picture.bytes` is the JPEG. Refusals: no_hold, too_big, not_a_picture. */
  sendProof(eventId: string, picture: ReadyPhoto): Promise<PaymentResult>;
  confirmRefund(paymentId: string): Promise<PaymentResult>;
  report(paymentId: string, problem: PaymentProblem, note: string): Promise<PaymentResult>;

  // Organisers
  /** Whether the team lets this person put a price on events. */
  mayCharge(): Promise<boolean>;
  setPrice(
    eventId: string,
    terms: PriceTerms,
    wholeRun: boolean,
  ): Promise<PaymentResult<{ held: number }>>;
  clearPrice(eventId: string, wholeRun: boolean): Promise<PaymentResult>;
  list(eventId: string): Promise<EventPayments | null>;
  waiting(): Promise<PaymentsWaiting[] | null>;
  answer(
    paymentId: string,
    answer: { received: true } | { received: false; reason: NotReceivedReason; note: string },
  ): Promise<PaymentResult>;
  markRefunded(paymentId: string): Promise<PaymentResult>;
};

const refused = async () => ({ ok: false as const, reason: 'no_data' });

export const emptyPayments: PaymentsSource = {
  invented: false,
  mine: async () => null,
  sendProof: refused,
  confirmRefund: refused,
  report: refused,
  mayCharge: async () => false,
  setPrice: refused,
  clearPrice: refused,
  list: async () => null,
  waiting: async () => null,
  answer: refused,
  markRefunded: refused,
};
