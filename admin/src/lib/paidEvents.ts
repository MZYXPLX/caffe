// Paid events as team_paid_organisers, team_paid_stops and team_payment return them
// (docs/contracts/paid-events.md). Commotion never holds money: every line says what one side said.

import { formatDateTime } from './format';

export type PaidOrganiser = {
  person_id: string;
  name: string;
  communities: string[];
  allowed: boolean;
  /** Null when nobody ever decided. */
  since: string | null;
  by: string | null;
  note: string | null;
  answered: number;
  not_received: number;
};

export type StopAnswer = {
  payment_id: string;
  event: string;
  community: string;
  by_id: string | null;
  by: string | null;
  reason: string | null;
  note: string;
  at: string;
  host_not_received: number;
  host_answered: number;
};

export type PaidStop = { person_id: string; name: string; since: string; answers: StopAnswer[] };

export type Refund = { state: string; why: string | null; marked_at: string | null };

export type PaymentAnswer = {
  received: boolean;
  reason: string | null;
  note: string;
  by: string | null;
  at: string;
};

export type TeamPayment = {
  payment: {
    id: string;
    person: { id: string; name: string; stopped: boolean } | null;
    state: string;
    place: string;
    ended: string | null;
    rs: number;
    refund_rule: string;
    refund_text: string;
    held_at: string;
    proof: string | null;
    old_proof: string | null;
    proof_at: string | null;
    answers: PaymentAnswer[];
    refund: Refund | null;
    checked_in: boolean;
  };
  event: { id: string; title: string; community: string; starts_at: string; status: string };
  terms: {
    method: string;
    bank: string | null;
    name: string | null;
    number: string | null;
    set_by: string;
    set_at: string;
  };
  changes: number;
  details_read: { times: number; last: string | null };
  reports: {
    id: string;
    status: string;
    note: string;
    problem: string;
    from: string;
    at: string;
  }[];
  history: {
    id: string;
    name: string | null;
    rs: number;
    state: string;
    place: string;
    ended: string | null;
    refund: string | null;
    held_at: string;
  }[];
};

const REASONS: Record<string, string> = {
  nothing_arrived: 'Nothing arrived',
  wrong_amount: 'The amount is not right',
  cannot_read: 'The picture cannot be read',
  other_account: 'It went to another account',
  other: 'Another reason',
};

const STATES: Record<string, string> = {
  holding: 'Has a place held, no picture yet',
  sent: 'Sent a picture, the host has not answered',
  again: 'The host said not received, one more picture can be sent',
  received: 'The host says it arrived',
  not_received: 'The host says it did not arrive',
  lapsed: 'The time to pay ran out',
  released: 'Gave the place back before paying',
};

const REFUNDS: Record<string, string> = {
  owed: 'The host owes a refund',
  not_owed: 'No refund under the rule they accepted',
  marked: 'The host says it was refunded',
  confirmed: 'The person says the refund arrived',
  reported: 'The person says the refund did not arrive',
};

const ENDINGS: Record<string, string> = {
  cancelled: 'The person cancelled',
  event_cancelled: 'The event was cancelled',
  removed: 'The person may not come any more',
  not_received: 'The place went back',
  lapsed: 'The place went back',
  walked_in: 'They walked in and paid there',
};

const RULES: Record<string, string> = {
  none: 'No refund if they cancel',
  until_48h: 'Full refund up to 48 hours before the start',
  until_24h: 'Full refund up to 24 hours before the start',
  until_start: 'Full refund before the start',
};

const PROBLEMS: Record<string, string> = {
  paid_not_received: 'They paid, and the host says it did not arrive',
  no_refund: 'The refund did not come',
  wrong_details: 'The payment details are wrong',
  false_proof: 'The picture is not a real payment',
  other: 'Something else',
};

const METHODS: Record<string, string> = {
  jazzcash: 'JazzCash',
  easypaisa: 'Easypaisa',
  bank: 'Bank',
};

const word = (list: Record<string, string>, key: string) => list[key] ?? key;

export const stateLabel = (state: string) => word(STATES, state);
export const refundLabel = (state: string) => word(REFUNDS, state);
export const endedLabel = (ended: string) => word(ENDINGS, ended);
export const ruleLabel = (rule: string) => word(RULES, rule);
export const problemLabel = (problem: string) => word(PROBLEMS, problem);

/** Rs 1,500 */
export const rupees = (rs: number) => `Rs ${rs.toLocaleString('en-GB')}`;

/** Bank, Example Bank */
export const methodLabel = ({ method, bank }: { method: string; bank: string | null }) =>
  bank ? `${word(METHODS, method)}, ${bank}` : word(METHODS, method);

/** "Nothing arrived. Looked twice" */
export function answerLabel(answer: {
  received?: boolean;
  reason: string | null;
  note: string;
}): string {
  if (answer.received) return 'Received';
  const reason = answer.reason ? word(REASONS, answer.reason) : 'Not received';
  return answer.note ? `${reason}. ${answer.note}` : reason;
}

/** "3 of 20 answers were not received" */
export function shareLabel(notReceived: number, answered: number): string {
  if (answered === 0) return 'No answers yet';
  return `${notReceived} of ${answered} ${answered === 1 ? 'answer was' : 'answers were'} not received`;
}

/** Who decided last, and when. */
export function decidedLabel(row: Pick<PaidOrganiser, 'since' | 'by' | 'allowed'>): string {
  if (!row.since) return 'Never allowed';
  return `${row.allowed ? 'Allowed' : 'Stopped'} ${formatDateTime(row.since)} by ${row.by ?? 'a former team member'}`;
}

/** How long a link to a proof works. */
export const PROOF_LINK_SECONDS = 600;

export const ALLOW_CONFIRM =
  'Let this person set prices? People will send money straight to the account they give. Commotion never holds it.';
export const DISALLOW_CONFIRM =
  'Stop this person from taking payments? Their paid events take no new places until another allowed organiser sets the details. Who paid stays on their list.';
export const LIFT_CONFIRM = 'Let this person take places at paid events again?';
