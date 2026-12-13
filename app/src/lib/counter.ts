import { getSecureItem, removeSecureItem, setSecureItem } from './secureStorage';
import type { Database } from './database.types';
import type { TypedSupabaseClient } from './supabase';

// The café's shared counter phone (D44). An owner sets it up once, while signed in; the server
// returns a counter secret, kept here in the OS keystore, and the owner signs out. From then on
// the phone has no user session: the counter functions take the secret, a staff PIN unlocks a
// shift, and the shift token (kept in memory only) goes with every staff action in M3 and M4.

const COUNTER_KEY = 'caffe.counter';

export type CounterConfig = {
  deviceId: string;
  secret: string;
  cafeId: string;
  cafeName: string;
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

/** What the counter screens say when something goes wrong. */
export const counterCopy = {
  network: 'Could not reach Caffe. Check the connection and try again.',
  other: 'Something went wrong. Try again.',
  noPin: 'No PIN is set for you yet. Ask the Caffe team to set one.',
  notStaff: 'That name is no longer on the staff list.',
  shiftEnded: 'Shift ended.',
  idle: 'Locked after 10 minutes without use.',
  wrongPin: (attemptsLeft: number) =>
    `Wrong PIN. ${attemptsLeft} ${attemptsLeft === 1 ? 'try' : 'tries'} left before a 5-minute lock.`,
  locked: (lockedUntil: string, now = Date.now()) => {
    const minutes = Math.max(1, Math.ceil((Date.parse(lockedUntil) - now) / 60_000));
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

/** The cafés where the signed-in user is a current owner. */
export async function fetchOwnedCafes(
  client: TypedSupabaseClient,
  userId: string,
): Promise<OwnedCafe[]> {
  const { data, error } = await client
    .from('cafe_staff')
    .select('cafe_id, cafes(name)')
    .eq('user_id', userId)
    .eq('role', 'owner')
    .is('removed_at', null);
  if (error) throw error;
  return (data ?? [])
    .map((row) => ({ cafeId: row.cafe_id, cafeName: row.cafes?.name ?? '' }))
    .filter((cafe) => cafe.cafeName !== '')
    .sort((a, b) => a.cafeName.localeCompare(b.cafeName));
}

/** Registers this phone as the café's counter and keeps its secret. Owners only. */
export async function registerCounter(
  client: TypedSupabaseClient,
  cafe: OwnedCafe,
): Promise<CounterConfig> {
  const { data, error } = await client.rpc('register_counter_device', { p_cafe_id: cafe.cafeId });
  if (error) throw error;
  const row = data?.[0];
  if (!row) throw new Error('register_counter_device returned nothing');
  const config: CounterConfig = {
    deviceId: row.counter_device_id,
    secret: row.counter_secret,
    cafeId: cafe.cafeId,
    cafeName: cafe.cafeName,
  };
  await saveCounterConfig(config);
  return config;
}

/** Turns this counter phone off on the server. An owner of its café must be signed in. */
export async function revokeCounter(
  client: TypedSupabaseClient,
  deviceId: string,
): Promise<{ ok: true } | { ok: false; kind: CounterErrorKind }> {
  try {
    const { error } = await client.rpc('revoke_counter_device', {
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
export async function isOwnerOf(client: TypedSupabaseClient, cafeId: string): Promise<boolean> {
  const { data, error } = await client.rpc('is_owner_at', { p_cafe_id: cafeId });
  if (error) throw error;
  return data === true;
}

// The counter phone: no user session ----------------------------------------------------

export type CounterStaffResult =
  | { ok: true; cafeName: string; staff: CounterStaffMember[] }
  | { ok: false; kind: CounterErrorKind };

type StaffJson = { cafe_name?: unknown; staff?: unknown };

/** The name list: the café's name and its current staff. */
export async function fetchCounterStaff(
  client: TypedSupabaseClient,
  secret: string,
): Promise<CounterStaffResult> {
  try {
    const { data, error } = await client.rpc('counter_staff', { p_counter_secret: secret });
    if (error) return { ok: false, kind: counterErrorKind(error) };
    const json = (data ?? {}) as StaffJson;
    const staff = Array.isArray(json.staff) ? json.staff : [];
    return {
      ok: true,
      cafeName: typeof json.cafe_name === 'string' ? json.cafe_name : '',
      staff: staff.flatMap((entry: { id?: unknown; display_name?: unknown; role?: unknown }) =>
        typeof entry.id === 'string' &&
        typeof entry.display_name === 'string' &&
        (entry.role === 'owner' || entry.role === 'barista')
          ? [{ id: entry.id, displayName: entry.display_name, role: entry.role }]
          : [],
      ),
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
};

export type UnlockResult =
  | { status: 'ok'; shift: Shift }
  | { status: 'wrongPin'; attemptsLeft: number }
  | { status: 'locked'; lockedUntil: string }
  | { status: 'noPin' }
  | { status: 'error'; kind: CounterErrorKind };

/** Checks a staff member's PIN on the server and, when it is right, opens their shift. */
export async function unlockCounter(
  client: TypedSupabaseClient,
  secret: string,
  member: CounterStaffMember,
  pin: string,
): Promise<UnlockResult> {
  try {
    const { data, error } = await client.rpc('counter_unlock', {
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
export async function lockCounter(client: TypedSupabaseClient, token: string): Promise<void> {
  try {
    await client.rpc('counter_lock', { p_shift_token: token });
  } catch {
    // The token expires by itself within 12 hours.
  }
}
