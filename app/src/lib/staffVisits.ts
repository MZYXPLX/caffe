// The counter's loyalty calls (M3 functions, see supabase/README.md "Counter functions"): scan a
// pass, record a visit, redeem a reward, undo a visit, add a customer by number. Every server
// status comes back as a typed result; anything that is not one is an 'error' with the counter's
// error kind (CF003 is 'shiftEnded'). No answer is not a refusal: the server may have done it, and
// only the same call again can say (`mayHaveHappened`).
import { counterErrorKind, type CounterErrorKind } from './counter';
import type { AddCustomerRequest, CounterSource } from './counterSource';
import type { StaffEvent } from '../data/types/door';
import { initials } from './staffCopy';
import { maskE164 } from './phone';

/** A reward ready to use. */
export type CardReward = {
  id: string;
  /** What it gives, in the café's words: "1 free drink". */
  item: string;
  expiresAt: string;
};

export type CardState = {
  /** The café's short name, as the counter says it: "Grove card 4 of 6". */
  brandName: string;
  slots: number;
  /** What a full card gives, in the café's words: "1 free drink". */
  gives: string | null;
  /** Slots of the card after this one, when the café has changed them since this one was started. */
  newSlots?: number;
  punches: number;
  /** The rewards waiting on the card, the one that expires first at the front. */
  rewards: CardReward[];
};

export type ScanOk = {
  status: 'ok';
  customerName: string;
  card: CardState;
  isStaffHere: boolean;
  alreadyRecorded: boolean;
  maxDrinks: number;
  phoneMasked: string | null;
  memberSince: string | null;
  /** Their newest visit here in the last hour, on the server's clock. Undefined: it did not say. */
  lastVisit?: { at: string; drinks: number } | null;
  /** The rewards they used here in the last hour. Undefined: it did not say. */
  redeemed?: string[];
  /** Their ticket was scanned at an event here with a double punch, and some of it is left (17.2). */
  event?: StaffEvent;
};

export type PassProblem =
  | { status: 'invalid_pass'; reason: 'format' | 'device' | 'code' }
  | { status: 'code_used' }
  | { status: 'undone' };

/** `unread`: the server answered, and this version cannot read what. */
export type CallError = { status: 'error'; kind: CounterErrorKind | 'unread' };

/**
 * True when the server may have done what was asked: no answer came, or none that can be read. An
 * error it did give undid everything.
 */
export const mayHaveHappened = ({ kind }: CallError): boolean =>
  kind === 'network' || kind === 'unread';

export type ScanResult = ScanOk | PassProblem | CallError;

/**
 * What the digits of a reward open: the scan of that phone, with the text its code had (for Redeem and Add) and
 * that reward first on the card.
 */
export type DigitsResult =
  | (ScanOk & { payload: string })
  | PassProblem
  | { status: 'wrong_digits' }
  | { status: 'wait'; seconds: number }
  | CallError;

export type Recorded = {
  status: 'recorded';
  /** True when this code was recorded before: this is that first result, and nothing is new. */
  repeat: boolean;
  visitId: string;
  customerName: string;
  punchesAdded: number;
  rewardsCreated: number;
  /** The double punch at an event: how many of the drinks got 2 punches. `punchesAdded` has them all. */
  event?: { title: string; doubled: number; bonusPunches: number };
  /** Slots of the card the visit began on, when it filled that card and the new one has others. */
  slotsBefore?: number;
  card: CardState;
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

/**
 * Punches of the order its payer had shared (D128): those that came back from friends, and those
 * that stay because a friend's reward with them in it was used.
 */
export type SharedBack = { back: number; kept: number };

export type UndoResult =
  { status: 'undone'; card: CardState; shared?: SharedBack } | { status: UndoRefusal } | CallError;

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
  | { status: 'invalid_phone' | 'staff_here' | 'has_app' | 'day_limit' | 'undone' }
  | { status: 'too_many_drinks'; maxDrinks: number }
  | CallError;

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value : null);
const whole = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;

const UNREAD: CallError = { status: 'error', kind: 'unread' };
const NETWORK: CallError = { status: 'error', kind: 'network' };

/** "1 free drink" from the brand's "6 punches = 1 free drink". */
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
    ? {
        brandName,
        slots,
        gives: rewardItem(text(value.reward_text) ?? '') || null,
        punches,
        rewards: cardRewards(value.rewards),
      }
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

/** `last_visit` and `redeemed_rewards`, where the server says them. */
function lately(data: Json): Pick<ScanOk, 'lastVisit' | 'redeemed'> {
  const { last_visit: visit, redeemed_rewards: used } = data;
  const at = isObject(visit) ? text(visit.at) : null;
  const drinks = isObject(visit) ? whole(visit.drinks) : null;
  return {
    ...(visit === null ? { lastVisit: null } : at && drinks ? { lastVisit: { at, drinks } } : null),
    ...(Array.isArray(used) ? { redeemed: used.flatMap((id) => text(id) ?? []) } : null),
  };
}

/** The event whose double punch counts for this scan; null for a normal one. */
function staffEvent(value: unknown): StaffEvent | null {
  if (!isObject(value)) return null;
  const [id, title, communityName] = [value.id, value.title, value.community_name].map(text);
  const communityId = text(value.community_id);
  const doubledLeft = whole(value.doubled_left);
  return id && title && communityName && doubledLeft
    ? {
        id,
        title,
        ...(communityId ? { communityId } : null),
        communityName,
        initials: initials(communityName),
        doubledLeft,
      }
    : null;
}

function doubledPunches(value: unknown): Recorded['event'] | null {
  if (!isObject(value)) return null;
  const title = text(value.title);
  const doubled = whole(value.doubled);
  return title && doubled
    ? { title, doubled, bonusPunches: whole(value.bonus_punches) ?? doubled }
    : null;
}

export function parseScan(data: unknown): ScanResult {
  if (!isObject(data)) return UNREAD;
  const problem = passProblem(data);
  if (problem) return problem;
  const card = cardState(data.card);
  const maxDrinks = whole(data.max_drinks);
  if (data.status !== 'ok' || !card || !maxDrinks) return UNREAD;
  const newSlots = whole(data.new_card_slots);
  const event = staffEvent(data.event);
  return {
    status: 'ok',
    customerName: customerName(data.customer),
    card: newSlots && newSlots !== card.slots ? { ...card, newSlots } : card,
    isStaffHere: data.is_staff_here === true,
    alreadyRecorded: data.already_recorded === true,
    maxDrinks,
    phoneMasked: text(data.phone_masked),
    memberSince: text(data.member_since),
    ...lately(data),
    ...(event ? { event } : null),
  };
}

export function parseDigits(data: unknown): DigitsResult {
  if (!isObject(data)) return UNREAD;
  if (data.status === 'wrong_digits') return { status: 'wrong_digits' };
  if (data.status === 'wait') return { status: 'wait', seconds: whole(data.try_again_in) ?? 60 };
  const scan = parseScan(data);
  if (scan.status !== 'ok') return scan;
  const payload = text(data.payload);
  const { rewards } = scan.card;
  const opened = rewards.find((reward) => reward.id === data.reward_id);
  if (!payload || !opened) return UNREAD;
  const others = rewards.filter((reward) => reward !== opened);
  return { ...scan, payload, card: { ...scan.card, rewards: [opened, ...others] } };
}

function tooMany(data: Json): { status: 'too_many_drinks'; maxDrinks: number } | CallError {
  const maxDrinks = whole(data.max_drinks);
  return maxDrinks ? { status: 'too_many_drinks', maxDrinks } : UNREAD;
}

/** The visit in an answer to a scan ('recorded') or an add by number ('added'). */
function recordedVisit(data: Json, name: string): Recorded | null {
  const card = cardState(data.card);
  const visitId = text(data.visit_id);
  const punchesAdded = whole(data.punches_added);
  if (!card || !visitId || !punchesAdded) return null;
  const rewards: unknown[] = Array.isArray(data.rewards_created) ? data.rewards_created : [];
  const slotsBefore = isObject(rewards[0]) ? whole(rewards[0].slots) : null;
  const event = doubledPunches(data.event);
  return {
    status: 'recorded',
    repeat: data.repeat === true,
    visitId,
    customerName: name,
    punchesAdded,
    rewardsCreated: rewards.length,
    ...(slotsBefore && slotsBefore !== card.slots ? { slotsBefore } : null),
    ...(event ? { event } : null),
    card,
  };
}

export function parseRecord(data: unknown): RecordResult {
  if (!isObject(data)) return UNREAD;
  const problem = passProblem(data);
  if (problem) return problem;
  if (data.status === 'staff_here') return { status: 'staff_here' };
  if (data.status === 'too_many_drinks') return tooMany(data);
  if (data.status !== 'recorded') return UNREAD;
  return recordedVisit(data, customerName(data.customer)) ?? UNREAD;
}

export function parseRedeem(data: unknown): RedeemResult {
  if (!isObject(data)) return UNREAD;
  const problem = passProblem(data);
  if (problem?.status === 'invalid_pass') return problem;
  switch (data.status) {
    case 'redeemed': {
      const card = cardState(data.card);
      return card ? { status: 'redeemed', card } : UNREAD;
    }
    case 'already_redeemed': {
      const redeemedAt = text(data.redeemed_at);
      return redeemedAt
        ? { status: 'already_redeemed', redeemedAt, cafeName: text(data.cafe_name) }
        : UNREAD;
    }
    case 'expired': {
      const expiresAt = text(data.expires_at);
      return expiresAt ? { status: 'expired', expiresAt } : UNREAD;
    }
    case 'not_found':
    case 'not_this_customer':
    case 'other_brand':
      return { status: data.status };
    default:
      return UNREAD;
  }
}

export function parseAdd(data: unknown): AddResult {
  if (!isObject(data)) return UNREAD;
  switch (data.status) {
    case 'invalid_phone':
    case 'staff_here':
    case 'has_app':
    case 'day_limit':
    case 'undone':
      return { status: data.status };
    case 'too_many_drinks':
      return tooMany(data);
    case 'added': {
      const phone = maskE164((isObject(data.customer) && text(data.customer.phone)) || '');
      const visit = phone ? recordedVisit(data, phone) : null;
      return phone && visit
        ? { status: 'added', visit, phone, inviteSent: data.invite_sent === true }
        : UNREAD;
    }
    default:
      return UNREAD;
  }
}

export function parseUndo(data: unknown): UndoResult {
  if (!isObject(data)) return UNREAD;
  const refusal = UNDO_REFUSALS.find((status) => status === data.status);
  if (refusal) return { status: refusal };
  const card = cardState(data.card);
  if (data.status !== 'undone' || !card) return UNREAD;
  const shared = { back: whole(data.shared_back) ?? 0, kept: whole(data.shared_kept) ?? 0 };
  return { status: 'undone', card, ...(shared.back || shared.kept ? { shared } : null) };
}

type Answer = { data: unknown; error: { code?: string | null } | null };

/** How long the counter waits for an answer. A queue cannot wait for the phone to give up. */
export const ANSWER_MS = 10_000;

/**
 * Then it stops the request: one that is still on its way could land after the barista read that
 * nothing was added, and had added it again. `late` is for a request that cannot be stopped: it is
 * told what the server answered after all.
 */
async function call<T>(
  request: (stop: AbortSignal) => PromiseLike<Answer>,
  parse: (data: unknown) => T,
  late?: (result: T | CallError) => void,
): Promise<T | CallError> {
  const stop = new AbortController();
  const asked = (async (): Promise<T | CallError> => {
    try {
      const { data, error } = await request(stop.signal);
      return error ? { status: 'error', kind: counterErrorKind(error) } : parse(data);
    } catch {
      return NETWORK;
    }
  })();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const waited = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ANSWER_MS);
  });
  const answer = await Promise.race([asked, waited]);
  clearTimeout(timer);
  if (answer) return answer;
  stop.abort();
  if (late) void asked.then(late);
  return NETWORK;
}

/** Reads a scanned pass. Writes nothing. */
export function scanPass(
  source: CounterSource,
  shiftToken: string,
  payload: string,
): Promise<ScanResult> {
  return call(
    (stop) => source.rpc('staff_scan', { p_shift_token: shiftToken, p_payload: payload }, stop),
    parseScan,
  );
}

/** The digits a customer reads out for a reward. Uses nothing up. */
export function scanDigits(
  source: CounterSource,
  shiftToken: string,
  digits: string,
): Promise<DigitsResult> {
  return call(
    (stop) =>
      source.rpc('staff_scan_digits', { p_shift_token: shiftToken, p_digits: digits }, stop),
    parseDigits,
  );
}

/** Records one visit. The same code a second time returns the first result (`repeat`). */
export function recordVisit(
  source: CounterSource,
  shiftToken: string,
  payload: string,
  drinks: number,
): Promise<RecordResult> {
  return call<RecordResult>(
    (stop) =>
      source.rpc(
        'staff_record_visit',
        { p_shift_token: shiftToken, p_payload: payload, p_drinks: drinks },
        stop,
      ),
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
    (stop) =>
      source.rpc(
        'staff_redeem_reward',
        { p_shift_token: shiftToken, p_payload: payload, p_reward_id: rewardId },
        stop,
      ),
    parseRedeem,
  );
}

/** Adds a customer by number. The same request id a second time returns the first result. */
export function addCustomer(
  source: CounterSource,
  request: AddCustomerRequest,
  late?: (result: AddResult) => void,
): Promise<AddResult> {
  return call<AddResult>(() => source.addCustomer(request), parseAdd, late);
}

export function undoVisit(
  source: CounterSource,
  shiftToken: string,
  visitId: string,
): Promise<UndoResult> {
  return call(
    (stop) =>
      source.rpc('staff_undo_visit', { p_shift_token: shiftToken, p_visit_id: visitId }, stop),
    parseUndo,
  );
}
