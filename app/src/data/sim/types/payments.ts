// Paid events in the simulated world (D127): who may charge, the prices, and every payment with what
// both sides said. No money and no real account is anywhere in it.
import type {
  HoldKind,
  NotReceivedReason,
  PayDetails,
  PaymentEnd,
  PaymentProblem,
  PaymentState,
  Refund,
  RefundRule,
} from '../../types/payments';

export type SimPrice = {
  eventId: string;
  rs: number;
  refundRule: RefundRule;
  refundText: string;
  details: PayDetails;
  setBy: string;
  setAt: string;
};

export type SimPayment = {
  id: string;
  eventId: string;
  /** Null once the account is deleted. */
  userId: string | null;
  state: PaymentState;
  hold: HoldKind;
  heldAt: string;
  until: string | null;
  /** As they were when the place was held. */
  rs: number;
  refundRule: RefundRule;
  refundText: string;
  details: PayDetails;
  changed: boolean;
  /** Names of pictures kept beside the world, for as long as the app runs. */
  proof: string | null;
  proofAt: string | null;
  oldProof: string | null;
  answers: {
    received: boolean;
    reason: NotReceivedReason | null;
    note: string;
    by: string;
    at: string;
  }[];
  ended: PaymentEnd | null;
  endedAt: string | null;
  refund: Refund | null;
};

export type PaymentsPart = {
  /** The organisers the team lets charge. */
  allowed: string[];
  prices: SimPrice[];
  payments: SimPayment[];
  reports: {
    paymentId: string;
    userId: string;
    problem: PaymentProblem;
    note: string;
    at: string;
  }[];
  seq: number;
};
