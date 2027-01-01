import { parseCafeLook, type CafeLook } from './cafeIcon';
import type { CounterSource } from './counterSource';
import type { Database } from './database.types';
import { getSecureItem, removeSecureItem, setSecureItem } from './secureStorage';
import { dateNow } from './serverClock';

// The café's shared counter phone (D44). An owner makes a short code on their own phone, in Manage
// café, and types it here; the server returns a counter secret, kept in the OS keystore. Nobody
// signs in on the phone: the counter functions take the secret, a staff PIN unlocks a shift, and
// the shift token (kept in memory only) goes with every staff action.
// Every call goes to a source (lib/counterSource): the server, or the simulated world.

const COUNTER_KEY = 'caffe.counter';

export type CounterConfig = {
  deviceId: string;
  secret: string;
  /** Only a phone set up by an older version, and the simulated world, know it. */
  cafeId?: string;
  cafeName: string;
  /** The name the café's card goes by, "Grove", once the name list has said it. */
  cafeShortName?: string;
};

export type StaffRole = Database['public']['Enums']['staff_role'];

export type CounterStaffMember = { id: string; displayName: string; role: StaffRole };

/**
 * Why a counter call failed, decided by SQLSTATE (supabase/migrations/*_counter_phone.sql).
 *   notCounter   the phone is no longer a counter: unknown secret or revoked device (CF001)
 *   notStaff     that person is not on the café's current staff (CF002)
 *   shiftEnded   the shift token is no longer valid (CF003)
 *   network      no answer from the server
 *   other        anything else
 */
export type CounterErrorKind = 'notCounter' | 'notStaff' | 'shiftEnded' | 'network' | 'other';

type ErrorLike = { code?: string | null } | null | undefined;

export function counterErrorKind(error: ErrorLike): CounterErrorKind {
  switch (error?.code) {
    case 'CF001':
      return 'notCounter';
    case 'CF002':
      return 'notStaff';
    case 'CF003':
      return 'shiftEnded';
    case undefined:
    case null:
    case '':
      // supabase-js reports a failed fetch with an empty code.
      return 'network';
    default:
      return 'other';
  }
}

/** Wrong PINs block that person for this long (D47). */
const PIN_BLOCK_MS = 5 * 60_000;
/** How long a block shows when the phone's clock says it is over already. */
const SKEWED_BLOCK_MS = 10_000;

/**
 * When a block ends, on the counter's own clock. The server's time may not be the phone's: a block
 * is never shown as longer than it can be, and never as nothing at all.
 */
export function blockEnds(lockedUntil: string, now: number): number {
  const until = Date.parse(lockedUntil);
  return until > now ? Math.min(until, now + PIN_BLOCK_MS) : now + SKEWED_BLOCK_MS;
}

/** What the counter screens say when something goes wrong. */
export const counterCopy = {
  network: 'Could not reach Commotion. Check the connection and try again.',
  other: 'Something went wrong. Try again.',
  noPin: 'No PIN is set for you yet. Ask the Commotion team to set one.',
  notStaff: 'That name is no longer on the staff list.',
  shiftEnded: 'Shift ended.',
  shiftEndedFirst:
    'The shift ended first, so that did not go through. Tap your name, then try again.',
  shiftEndedUnsure:
    'The shift ended. Tap your name, then scan the code again: their card shows if the last try went through.',
  idle: 'Locked after 10 minutes without use.',
  wrongPin: (attemptsLeft: number) =>
    `Wrong PIN. ${attemptsLeft} ${attemptsLeft === 1 ? 'try' : 'tries'} left before a 5-minute lock.`,
  locked: (until: number, now: number) => {
    const minutes = Math.max(1, Math.ceil((until - now) / 60_000));
    return `Too many wrong PINs. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;
  },
};

/** What the PIN pad says in place of the above when the PIN is to turn counter mode off (15.2). */
export const turnOffCopy = {
  ownersOnly:
    'Only an owner\u2019s PIN turns counter mode off. A barista\u2019s PIN does not work here.',
  otherWay: 'An owner can also turn it off on their own phone, in Manage café.',
  wrongPin: (attemptsLeft: number) =>
    `${counterCopy.wrongPin(attemptsLeft)} Only an owner\u2019s PIN works here.`,
  noPin: (name: string) =>
    `No PIN is set for ${name} yet. Turn counter mode off on an owner\u2019s own phone, in Manage café, or ask the Commotion team.`,
  noOwner: (cafeName: string) =>
    `${cafeName} has no owner on its staff list. Ask the Commotion team to turn counter mode off.`,
  notOwner: 'That person is no longer an owner. Only an owner can turn counter mode off.',
  network:
    'Could not reach Commotion, so this phone is still the counter. Check the connection and try again.',
  other: 'Something went wrong, so this phone is still the counter. Try again.',
};

// Stored set-up --------------------------------------------------------------------

export async function getCounterConfig(): Promise<CounterConfig | null> {
  const raw = await getSecureItem(COUNTER_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CounterConfig>;
    return parsed.deviceId && parsed.secret && parsed.cafeName
      ? {
          deviceId: parsed.deviceId,
          secret: parsed.secret,
          ...(parsed.cafeId ? { cafeId: parsed.cafeId } : {}),
          cafeName: parsed.cafeName,
          ...(typeof parsed.cafeShortName === 'string' && parsed.cafeShortName
            ? { cafeShortName: parsed.cafeShortName }
            : {}),
        }
      : null;
  } catch {
    return null;
  }
}

export function saveCounterConfig(config: CounterConfig): Promise<void> {
  return setSecureItem(COUNTER_KEY, JSON.stringify(config));
}

export function clearCounterConfig(): Promise<void> {
  return removeSecureItem(COUNTER_KEY);
}

// Setting it up ------------------------------------------------------------------------

/** The code's 8 letters and digits, as typed: spaces, dashes and small letters do not matter. */
export const COUNTER_CODE_LENGTH = 8;

/** Why a code did not set the phone up, as `use_counter_code` says, or the call itself. */
export type SetUpProblem = 'wrong' | 'tooMany' | 'expired' | 'network' | 'other';

export const setUpProblemText: Record<SetUpProblem, string> = {
  wrong: 'That code is not right. Check it on the owner\u2019s phone and try again.',
  tooMany:
    'Too many wrong tries. That code no longer works. Make a new one on the owner\u2019s phone.',
  expired: 'That code has run out. Make a new one on the owner\u2019s phone.',
  network: counterCopy.network,
  other: counterCopy.other,
};

type CodeJson = {
  status?: string;
  counter_device_id?: string;
  counter_secret?: string;
  cafe_name?: string;
};

/** Makes this phone the counter of the café the code is for, and keeps its secret. */
export async function setUpCounter(
  source: CounterSource,
  code: string,
): Promise<{ ok: true; config: CounterConfig } | { ok: false; problem: SetUpProblem }> {
  try {
    const { data, error } = await source.rpc('use_counter_code', { p_code: code });
    if (error) return { ok: false, problem: error.code ? 'other' : 'network' };
    const json = (data ?? {}) as CodeJson;
    const problems: Record<string, SetUpProblem> = {
      wrong_code: 'wrong',
      too_many_tries: 'tooMany',
      expired: 'expired',
    };
    if (json.status !== 'ok' || !json.counter_device_id || !json.counter_secret) {
      return { ok: false, problem: problems[json.status ?? ''] ?? 'other' };
    }
    const config: CounterConfig = {
      deviceId: json.counter_device_id,
      secret: json.counter_secret,
      cafeName: json.cafe_name ?? 'the café',
    };
    await source.saveSetUp(config);
    return { ok: true, config };
  } catch {
    return { ok: false, problem: 'network' };
  }
}

// The counter phone: no user session ----------------------------------------------------

export type CounterStaffResult =
  | {
      ok: true;
      cafeName: string;
      /** The name its card goes by, "Grove", or null when the server sends none. */
      shortName: string | null;
      look: CafeLook | null;
      staff: CounterStaffMember[];
    }
  | { ok: false; kind: CounterErrorKind };

type StaffJson = {
  cafe_name?: unknown;
  cafe_short_name?: unknown;
  cafe_look?: unknown;
  staff?: unknown;
};

/** The name list: the café's name and its current staff, owners first (canvas 19a), then by name. */
export async function fetchCounterStaff(
  source: CounterSource,
  secret: string,
): Promise<CounterStaffResult> {
  try {
    const { data, error } = await source.rpc('counter_staff', { p_counter_secret: secret });
    if (error) return { ok: false, kind: counterErrorKind(error) };
    const json = (data ?? {}) as StaffJson;
    const staff = (Array.isArray(json.staff) ? json.staff : []).flatMap(
      (entry: { id?: unknown; display_name?: unknown; role?: unknown }): CounterStaffMember[] =>
        typeof entry.id === 'string' &&
        typeof entry.display_name === 'string' &&
        (entry.role === 'owner' || entry.role === 'barista')
          ? [{ id: entry.id, displayName: entry.display_name, role: entry.role }]
          : [],
    );
    return {
      ok: true,
      cafeName: typeof json.cafe_name === 'string' ? json.cafe_name : '',
      shortName:
        typeof json.cafe_short_name === 'string' && json.cafe_short_name
          ? json.cafe_short_name
          : null,
      look: parseCafeLook(json.cafe_look),
      // The server sends them by name; the sort keeps that order within each role.
      staff: staff.sort((a, b) => Number(b.role === 'owner') - Number(a.role === 'owner')),
    };
  } catch {
    return { ok: false, kind: 'network' };
  }
}

export type Shift = {
  token: string;
  expiresAt: string;
  staffId: string;
  displayName: string;
  /** An owner on shift also answers event requests here (17.1). The server checks it again. */
  role?: StaffRole;
};

/** A PIN that was not taken, whatever it was for. The server counts wrong ones together. */
export type PinProblem =
  | { status: 'wrongPin'; attemptsLeft: number }
  | { status: 'locked'; lockedUntil: string }
  | { status: 'noPin' }
  | { status: 'error'; kind: CounterErrorKind };

export type UnlockResult = { status: 'ok'; shift: Shift } | PinProblem;

type PinRow =
  { status?: string; attempts_left?: number | null; locked_until?: string | null } | undefined;

function pinProblem(row: PinRow): PinProblem {
  switch (row?.status) {
    case 'wrong_pin':
      return { status: 'wrongPin', attemptsLeft: row.attempts_left ?? 0 };
    case 'locked':
      return { status: 'locked', lockedUntil: row.locked_until ?? dateNow().toISOString() };
    case 'no_pin':
      return { status: 'noPin' };
    default:
      return { status: 'error', kind: 'other' };
  }
}

/** Checks a staff member's PIN on the server and, when it is right, opens their shift. */
export async function unlockCounter(
  source: CounterSource,
  secret: string,
  member: CounterStaffMember,
  pin: string,
): Promise<UnlockResult> {
  try {
    const { data, error } = await source.rpc('counter_unlock', {
      p_counter_secret: secret,
      p_staff_id: member.id,
      p_pin: pin,
    });
    if (error) return { status: 'error', kind: counterErrorKind(error) };
    const row = data?.[0];
    if (row?.status !== 'ok') return pinProblem(row);
    return row.shift_token && row.expires_at
      ? {
          status: 'ok',
          shift: {
            token: row.shift_token,
            expiresAt: row.expires_at,
            staffId: member.id,
            displayName: member.displayName,
            role: member.role,
          },
        }
      : { status: 'error', kind: 'other' };
  } catch {
    return { status: 'error', kind: 'network' };
  }
}

/** Ends a shift on the server. Best effort: the phone locks either way. */
export async function lockCounter(source: CounterSource, token: string): Promise<void> {
  try {
    await source.rpc('counter_lock', { p_shift_token: token });
  } catch {
    // The token expires by itself within 12 hours.
  }
}

/** notOwner: a barista, or somebody who was an owner until just now. Their PIN is never tried. */
export type TurnOffResult = { status: 'ok' } | { status: 'notOwner' } | PinProblem;

/**
 * Turns counter mode off with an owner's PIN, on the counter phone itself (15.2). Once it answers
 * ok the server knows this phone no longer. The phone keeps its set-up until then: the caller
 * clears it, and only on ok.
 */
export async function turnOffCounter(
  source: CounterSource,
  secret: string,
  staffId: string,
  pin: string,
): Promise<TurnOffResult> {
  try {
    const { data, error } = await source.rpc('counter_turn_off', {
      p_counter_secret: secret,
      p_staff_id: staffId,
      p_pin: pin,
    });
    if (error) return { status: 'error', kind: counterErrorKind(error) };
    const row = data?.[0];
    if (row?.status === 'ok') return { status: 'ok' };
    return row?.status === 'not_owner' ? { status: 'notOwner' } : pinProblem(row);
  } catch {
    return { status: 'error', kind: 'network' };
  }
}
