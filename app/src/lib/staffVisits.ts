// The counter's loyalty calls (M3 functions, see supabase/README.md "Counter functions"): scan a
// pass, record a visit, redeem a reward, undo a visit, add a customer by number. Every server
// status comes back as a typed result; anything that is not one is an 'error' with the counter's
// error kind (CF003 is 'shiftEnded').
import { counterErrorKind, type CounterErrorKind } from './counter';
import type { AddCustomerRequest, CounterSource } from './counterSource';
import { maskE164 } from './phone';

/** A reward ready to use. */
export type CardReward = {
  id: string;
  /** What it gives, in the café's words: "1 standard drink". */
  item: string;
  expiresAt: string;
};

export type CardState = {
  /** The café's short name, as the counter says it: "Grove card 4 of 6". */
  brandName: string;
  slots: number;
  punches: number;
  /** The rewards waiting on the card, the one that expires first at the front. */
  rewards: CardReward[];
};

export type ScanOk = {
  status: 'ok';
  customerName: string;
  /** Who it is, to ask what the scan means at an event on now. Null when the server sends none. */
  customerId: string | null;
  card: CardState;
  isStaffHere: boolean;
  alreadyRecorded: boolean;
  maxDrinks: number;
  phoneMasked: string | null;
  memberSince: string | null;
  xpDrinksLeft: number;
  firstVisit: boolean;
};

export type PassProblem =
  | { status: 'invalid_pass'; reason: 'format' | 'device' | 'code' }
  | { status: 'code_used' }
  | { status: 'undone' };

export type CallError = { status: 'error'; kind: CounterErrorKind };

export type ScanResult = ScanOk | PassProblem | CallError;

export type Recorded = {
  status: 'recorded';
  /** True when this code was recorded before: this is that first result, and nothing is new. */
  repeat: boolean;
  visitId: string;
  customerName: string;
  punchesAdded: number;
  rewardsCreated: number;
  card: CardState;
  xpAdded: number;
  /** The event this visit checked them in to, when it did (17.2, 17.3). */
  checkedIn: { eventId: string; walkIn: boolean } | null;
};

export type RecordResult =
  | Recorded
  | PassProblem
  | { status: 'staff_here' }
  | { status: 'too_many_drinks'; maxDrinks: number }
  | CallError;

export const UNDO_REFUSALS = [
  'not_found',
  'other_cafe',
  'already_undone',
  'too_late',
  'not_latest',
  'reward_used',
] as const;

export type UndoRefusal = (typeof UNDO_REFUSALS)[number];

export type UndoResult =
  { status: 'undone'; card: CardState } | { status: UndoRefusal } | CallError;

export type RedeemResult =
  | { status: 'redeemed'; card: CardState }
  | Extract<PassProblem, { status: 'invalid_pass' }>
  | { status: 'already_redeemed'; redeemedAt: string; cafeName: string | null }
  | { status: 'expired'; expiresAt: string }
  | { status: 'not_found' | 'not_this_customer' | 'other_brand' }
  | CallError;

export type Added = {
  status: 'added';
  /** The visit, which can be undone as any other. Its customer is the masked number. */
  visit: Recorded;
  /** The number as the result shows it: "+92 300 ••• 4567". */
  phone: string;
  /** False when no message went: it failed, or this number had today's already. */
  inviteSent: boolean;
};

export type AddResult =
  | Added
  | { status: 'invalid_phone' | 'staff_here' | 'has_app' | 'undone' }
  | { status: 'too_many_drinks'; maxDrinks: number }
  | CallError;

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value : null);
const whole = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;

const OTHER: CallError = { status: 'error', kind: 'other' };
const NETWORK: CallError = { status: 'error', kind: 'network' };

/** "1 standard drink" from the brand's "6 punches = 1 standard drink". */
const rewardItem = (rewardText: string) => rewardText.split('=').pop()!.trim();

function cardRewards(value: unknown): CardReward[] {
  const rewards = (Array.isArray(value) ? value : []).flatMap((reward): CardReward[] => {
    if (!isObject(reward)) return [];
    const id = text(reward.id);
    const expiresAt = text(reward.expires_at);
    return id && expiresAt
      ? [{ id, item: rewardItem(text(reward.reward_text) ?? '') || 'free drink', expiresAt }]
      : [];
  });
  return rewards.sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));
}

function cardState(value: unknown): CardState | null {
  if (!isObject(value)) return null;
  // The short name the café goes by, "Grove", where the server gives one; else its full name.
  const brandName = text(value.short_name) ?? text(value.brand_name);
  const slots = whole(value.slots);
  const punches = whole(value.punches);
  return brandName !== null && slots && punches !== null
    ? { brandName, slots, punches, rewards: cardRewards(value.rewards) }
    : null;
}

function customerName(value: unknown): string {
  return (isObject(value) && text(value.display_name)) || 'Commotion member';
}

/** invalid_pass, code_used and undone, which scan and record share. */
function passProblem(data: Json): PassProblem | null {
  switch (data.status) {
    case 'invalid_pass':
      return data.reason === 'format' || data.reason === 'device' || data.reason === 'code'
        ? { status: 'invalid_pass', reason: data.reason }
        : null;
    case 'code_used':
      return { status: 'code_used' };
    case 'undone':
      return { status: 'undone' };
    default:
      return null;
  }
}

export function parseScan(data: unknown): ScanResult {
  if (!isObject(data)) return OTHER;
  const problem = passProblem(data);
  if (problem) return problem;
  const card = cardState(data.card);
  const maxDrinks = whole(data.max_drinks);
  const xpDrinksLeft = whole(data.xp_drinks_left);
  if (data.status !== 'ok' || !card || !maxDrinks || xpDrinksLeft === null) return OTHER;
  return {
    status: 'ok',
    customerName: customerName(data.customer),
    customerId: isObject(data.customer) ? text(data.customer.id) : null,
    card,
    isStaffHere: data.is_staff_here === true,
    alreadyRecorded: data.already_recorded === true,
    maxDrinks,
    phoneMasked: text(data.phone_masked),
    memberSince: text(data.member_since),
    xpDrinksLeft,
    firstVisit: data.first_visit === true,
  };
}

function tooMany(data: Json): { status: 'too_many_drinks'; maxDrinks: number } | CallError {
  const maxDrinks = whole(data.max_drinks);
  return maxDrinks ? { status: 'too_many_drinks', maxDrinks } : OTHER;
}

/** The visit in an answer to a scan ('recorded') or an add by number ('added'). */
function recordedVisit(data: Json, name: string): Recorded | null {
  const card = cardState(data.card);
  const visitId = text(data.visit_id);
  const punchesAdded = whole(data.punches_added);
  const xpAdded = whole(data.xp_added);
  // No punches only when the visit checked someone in to an event without a drink (17.2).
  const event = isObject(data.event) ? text(data.event.event_id) : null;
  if (!card || !visitId || punchesAdded === null || xpAdded === null) return null;
  if (punchesAdded === 0 && !event) return null;
  return {
    status: 'recorded',
    repeat: data.repeat === true,
    visitId,
    customerName: name,
    punchesAdded,
    rewardsCreated: Array.isArray(data.rewards_created) ? data.rewards_created.length : 0,
    card,
    xpAdded,
    checkedIn:
      event && isObject(data.event)
        ? { eventId: event, walkIn: data.event.walk_in === true }
        : null,
  };
}

export function parseRecord(data: unknown): RecordResult {
  if (!isObject(data)) return OTHER;
  const problem = passProblem(data);
  if (problem) return problem;
  if (data.status === 'staff_here') return { status: 'staff_here' };
  if (data.status === 'too_many_drinks') return tooMany(data);
  if (data.status !== 'recorded') return OTHER;
  return recordedVisit(data, customerName(data.customer)) ?? OTHER;
}

export function parseRedeem(data: unknown): RedeemResult {
  if (!isObject(data)) return OTHER;
  const problem = passProblem(data);
  if (problem?.status === 'invalid_pass') return problem;
  switch (data.status) {
    case 'redeemed': {
      const card = cardState(data.card);
      return card ? { status: 'redeemed', card } : OTHER;
    }
    case 'already_redeemed': {
      const redeemedAt = text(data.redeemed_at);
      return redeemedAt
        ? { status: 'already_redeemed', redeemedAt, cafeName: text(data.cafe_name) }
        : OTHER;
    }
    case 'expired': {
      const expiresAt = text(data.expires_at);
      return expiresAt ? { status: 'expired', expiresAt } : OTHER;
    }
    case 'not_found':
    case 'not_this_customer':
    case 'other_brand':
      return { status: data.status };
    default:
      return OTHER;
  }
}

export function parseAdd(data: unknown): AddResult {
  if (!isObject(data)) return OTHER;
  switch (data.status) {
    case 'invalid_phone':
    case 'staff_here':
    case 'has_app':
    case 'undone':
      return { status: data.status };
    case 'too_many_drinks':
      return tooMany(data);
    case 'added': {
      const phone = maskE164((isObject(data.customer) && text(data.customer.phone)) || '');
      const visit = phone ? recordedVisit(data, phone) : null;
      return phone && visit
        ? { status: 'added', visit, phone, inviteSent: data.invite_sent === true }
        : OTHER;
    }
    default:
      return OTHER;
  }
}

export function parseUndo(data: unknown): UndoResult {
  if (!isObject(data)) return OTHER;
  const refusal = UNDO_REFUSALS.find((status) => status === data.status);
  if (refusal) return { status: refusal };
  const card = cardState(data.card);
  return data.status === 'undone' && card ? { status: 'undone', card } : OTHER;
}

type Answer = { data: unknown; error: { code?: string | null } | null };

async function call<T>(
  request: () => PromiseLike<Answer>,
  parse: (data: unknown) => T,
): Promise<T | CallError> {
  try {
    const { data, error } = await request();
    return error ? { status: 'error', kind: counterErrorKind(error) } : parse(data);
  } catch {
    return NETWORK;
  }
}

/** Reads a scanned pass. Writes nothing. */
export function scanPass(
  source: CounterSource,
  shiftToken: string,
  payload: string,
): Promise<ScanResult> {
  return call(
    () => source.rpc('staff_scan', { p_shift_token: shiftToken, p_payload: payload }),
    parseScan,
  );
}

/** Records one visit. The same code a second time returns the first result (`repeat`). */
export function recordVisit(
  source: CounterSource,
  shiftToken: string,
  payload: string,
  drinks: number,
): Promise<RecordResult> {
  return call(
    () =>
      source.rpc('staff_record_visit', {
        p_shift_token: shiftToken,
        p_payload: payload,
        p_drinks: drinks,
      }),
    parseRecord,
  );
}

/** Uses a reward. Once only: a second try says when and where it was used. */
export function redeemReward(
  source: CounterSource,
  shiftToken: string,
  payload: string,
  rewardId: string,
): Promise<RedeemResult> {
  return call(
    () =>
      source.rpc('staff_redeem_reward', {
        p_shift_token: shiftToken,
        p_payload: payload,
        p_reward_id: rewardId,
      }),
    parseRedeem,
  );
}

/** Adds a customer by number. The same request id a second time returns the first result. */
export function addCustomer(
  source: CounterSource,
  request: AddCustomerRequest,
): Promise<AddResult> {
  return call(() => source.addCustomer(request), parseAdd);
}

export function undoVisit(
  source: CounterSource,
  shiftToken: string,
  visitId: string,
): Promise<UndoResult> {
  return call(
    () => source.rpc('staff_undo_visit', { p_shift_token: shiftToken, p_visit_id: visitId }),
    parseUndo,
  );
}
