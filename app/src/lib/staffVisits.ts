// The counter's loyalty calls (M3 functions, see supabase/README.md "Counter functions"): scan a
// pass, record a visit, undo one. Every server status comes back as a typed result; anything
// that is not one is an 'error' with the counter's error kind (CF003 is 'shiftEnded').
import { counterErrorKind, type CounterErrorKind } from './counter';
import type { TypedSupabaseClient } from './supabase';

export type CardState = {
  brandName: string;
  slots: number;
  punches: number;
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

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value : null);
const whole = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;

const OTHER: CallError = { status: 'error', kind: 'other' };
const NETWORK: CallError = { status: 'error', kind: 'network' };

function cardState(value: unknown): CardState | null {
  if (!isObject(value)) return null;
  const brandName = text(value.brand_name);
  const slots = whole(value.slots);
  const punches = whole(value.punches);
  return brandName !== null && slots && punches !== null ? { brandName, slots, punches } : null;
}

function customerName(value: unknown): string {
  return (isObject(value) && text(value.display_name)) || 'Caffe member';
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

export function parseRecord(data: unknown): RecordResult {
  if (!isObject(data)) return OTHER;
  const problem = passProblem(data);
  if (problem) return problem;
  if (data.status === 'staff_here') return { status: 'staff_here' };
  if (data.status === 'too_many_drinks') {
    const maxDrinks = whole(data.max_drinks);
    return maxDrinks ? { status: 'too_many_drinks', maxDrinks } : OTHER;
  }
  const card = cardState(data.card);
  const visitId = text(data.visit_id);
  const punchesAdded = whole(data.punches_added);
  const xpAdded = whole(data.xp_added);
  if (data.status !== 'recorded' || !card || !visitId || !punchesAdded || xpAdded === null) {
    return OTHER;
  }
  return {
    status: 'recorded',
    repeat: data.repeat === true,
    visitId,
    customerName: customerName(data.customer),
    punchesAdded,
    rewardsCreated: Array.isArray(data.rewards_created) ? data.rewards_created.length : 0,
    card,
    xpAdded,
  };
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
  client: TypedSupabaseClient,
  shiftToken: string,
  payload: string,
): Promise<ScanResult> {
  return call(
    () => client.rpc('staff_scan', { p_shift_token: shiftToken, p_payload: payload }),
    parseScan,
  );
}

/** Records one visit. The same code a second time returns the first result (`repeat`). */
export function recordVisit(
  client: TypedSupabaseClient,
  shiftToken: string,
  payload: string,
  drinks: number,
): Promise<RecordResult> {
  return call(
    () =>
      client.rpc('staff_record_visit', {
        p_shift_token: shiftToken,
        p_payload: payload,
        p_drinks: drinks,
      }),
    parseRecord,
  );
}

export function undoVisit(
  client: TypedSupabaseClient,
  shiftToken: string,
  visitId: string,
): Promise<UndoResult> {
  return call(
    () => client.rpc('staff_undo_visit', { p_shift_token: shiftToken, p_visit_id: visitId }),
    parseUndo,
  );
}
