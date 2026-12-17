import { PAINTS } from '../theme';
import { BUILDINGS, type CafeLook } from './cafeIcon';
import type { CounterSource } from './counterSource';
import type { Database } from './database.types';
import { getSecureItem, removeSecureItem, setSecureItem } from './secureStorage';

// The café's shared counter phone (D44). An owner sets it up once, while signed in; the server
// returns a counter secret, kept here in the OS keystore, and the owner signs out. From then on
// the phone has no user session: the counter functions take the secret, a staff PIN unlocks a
// shift, and the shift token (kept in memory only) goes with every staff action in M3 and M4.
// Every call goes to a source (lib/counterSource): the server, or the simulated world.

const COUNTER_KEY = 'caffe.counter';

export type CounterConfig = {
  deviceId: string;
  secret: string;
  cafeId: string;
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
  idle: 'Locked after 10 minutes without use.',
  wrongPin: (attemptsLeft: number) =>
    `Wrong PIN. ${attemptsLeft} ${attemptsLeft === 1 ? 'try' : 'tries'} left before a 5-minute lock.`,
  locked: (until: number, now: number) => {
    const minutes = Math.max(1, Math.ceil((until - now) / 60_000));
    return `Too many wrong PINs. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;
  },
};

// Stored set-up --------------------------------------------------------------------

export async function getCounterConfig(): Promise<CounterConfig | null> {
  const raw = await getSecureItem(COUNTER_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CounterConfig>;
    return parsed.deviceId && parsed.secret && parsed.cafeId && parsed.cafeName
      ? {
          deviceId: parsed.deviceId,
          secret: parsed.secret,
          cafeId: parsed.cafeId,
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

// Signed in: owners -------------------------------------------------------------------

export type OwnedCafe = { cafeId: string; cafeName: string };

/** Registers this phone as the café's counter and keeps its secret. Owners only. */
export async function registerCounter(
  source: CounterSource,
  cafe: OwnedCafe,
): Promise<CounterConfig> {
  const { data, error } = await source.rpc('register_counter_device', { p_cafe_id: cafe.cafeId });
  if (error) throw error;
  const row = data?.[0];
  if (!row) throw new Error('register_counter_device returned nothing');
  const config: CounterConfig = {
    deviceId: row.counter_device_id,
    secret: row.counter_secret,
    cafeId: cafe.cafeId,
    cafeName: cafe.cafeName,
  };
  await source.saveSetUp(config);
  return config;
}

/** Turns this counter phone off on the server. An owner of its café must be signed in. */
export async function revokeCounter(
  source: CounterSource,
  deviceId: string,
): Promise<{ ok: true } | { ok: false; kind: CounterErrorKind }> {
  try {
    const { error } = await source.rpc('revoke_counter_device', {
      p_counter_device_id: deviceId,
    });
    // Already gone on the server (P0002) is as good as turned off.
    if (error && error.code !== 'P0002') return { ok: false, kind: counterErrorKind(error) };
    return { ok: true };
  } catch {
    return { ok: false, kind: 'network' };
  }
}

/** True when the signed-in user is a current owner of the café. */
export async function isOwnerOf(source: CounterSource, cafeId: string): Promise<boolean> {
  const { data, error } = await source.rpc('is_owner_at', { p_cafe_id: cafeId });
  if (error) throw error;
  return data === true;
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

/** The café's building and paint as the server sends them, or null when it sends none. */
export function parseCafeLook(json: unknown): CafeLook | null {
  if (!json || typeof json !== 'object') return null;
  const { building, paint } = json as { building?: unknown; paint?: unknown };
  return (BUILDINGS as readonly unknown[]).includes(building) &&
    (PAINTS as readonly unknown[]).includes(paint)
    ? { building: building as CafeLook['building'], paint: paint as CafeLook['paint'] }
    : null;
}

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

export type UnlockResult =
  | { status: 'ok'; shift: Shift }
  | { status: 'wrongPin'; attemptsLeft: number }
  | { status: 'locked'; lockedUntil: string }
  | { status: 'noPin' }
  | { status: 'error'; kind: CounterErrorKind };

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
    switch (row?.status) {
      case 'ok':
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
      case 'wrong_pin':
        return { status: 'wrongPin', attemptsLeft: row.attempts_left ?? 0 };
      case 'locked':
        return { status: 'locked', lockedUntil: row.locked_until ?? new Date().toISOString() };
      case 'no_pin':
        return { status: 'noPin' };
      default:
        return { status: 'error', kind: 'other' };
    }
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
