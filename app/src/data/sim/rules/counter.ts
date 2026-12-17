// The counter phone's server, simulated (D44, D47): registering and revoking a café's counter, the
// name list, PINs and shifts, as supabase/migrations/20261213140000_counter_phone.sql has them.
// Each answers in the function's own shape or throws its error code, so the counter's screens read
// the world and the test server alike. Pure, like the loyalty rules.
import { CITY_CAFES, STAFF, type StaffMember } from '../../invented';
import { HOUR_MS, MINUTE_MS } from '../time';
import type { CounterPart, JsonObject, SimCounterDevice, SimShift } from '../types';
import { newToken, newUuid } from './auth';

/** Wrong PINs in a row before that person is blocked, and for how long (D47). */
export const MAX_PIN_FAILURES = 5;
export const PIN_BLOCK_MS = 5 * MINUTE_MS;
/** A shift ends by itself after this long (D47). */
export const SHIFT_MS = 12 * HOUR_MS;

/** CF001 not a counter, CF002 not on the staff, CF003 shift ended, 42501 not allowed, P0002 none. */
export class CounterError extends Error {
  constructor(
    readonly code: 'CF001' | 'CF002' | 'CF003' | '42501' | 'P0002',
    message: string,
  ) {
    super(message);
  }
}

const iso = (ms: number) => new Date(ms).toISOString();

/** The café's current staff, in no order. */
const staffAt = (counter: CounterPart, cafeId: string): StaffMember[] =>
  STAFF.filter((s) => s.cafeId === cafeId && counter.staff[s.id]?.removedAt === null);

/** The counter part as the world starts: everyone with their PIN, and no counter phone yet. */
export function startCounter(now: number): CounterPart {
  return {
    staff: Object.fromEntries(
      STAFF.map((s) => [
        s.id,
        { pin: s.pin, removedAt: s.left ? iso(now) : null, failures: 0, lockedUntil: null },
      ]),
    ),
    devices: [],
    shifts: [],
    phone: null,
    session: null,
  };
}

/** public.is_owner_at. */
export const isOwnerAt = (counter: CounterPart, userId: string | null, cafeId: string): boolean =>
  userId !== null &&
  staffAt(counter, cafeId).some((s) => s.role === 'owner' && s.userId === userId);

/** The cafés where a person is a current owner (the app's own query on cafe_staff). */
export const cafesOwnedBy = (counter: CounterPart, userId: string) =>
  CITY_CAFES.filter((cafe) => isOwnerAt(counter, userId, cafe.id)).map((cafe) => ({
    cafeId: cafe.id,
    cafeName: cafe.name,
  }));

/** A new counter phone for a café, with nobody asked: the preview page's, or an owner's below. */
export function addCounterDevice(
  counter: CounterPart,
  cafeId: string,
  createdBy: string | null,
  now: number,
): { counter: CounterPart; device: SimCounterDevice } {
  const device: SimCounterDevice = {
    id: newUuid(),
    secret: newToken(),
    cafeId,
    createdBy,
    createdAt: iso(now),
    revokedAt: null,
  };
  return { counter: { ...counter, devices: [...counter.devices, device] }, device };
}

/** register_counter_device: a current owner of the café only. */
export function registerCounterDevice(
  counter: CounterPart,
  userId: string | null,
  cafeId: string,
  now: number,
) {
  if (!isOwnerAt(counter, userId, cafeId)) {
    throw new CounterError('42501', 'only an owner of this café can set up its counter phone');
  }
  return addCounterDevice(counter, cafeId, userId, now);
}

/** revoke_counter_device: an owner of its café, or the Commotion team. Ends its shift too. */
export function revokeCounterDevice(
  counter: CounterPart,
  by: { userId: string | null } | 'caffe',
  deviceId: string,
  now: number,
): CounterPart {
  const device = counter.devices.find((d) => d.id === deviceId);
  if (!device) throw new CounterError('P0002', 'no such counter phone');
  if (by !== 'caffe' && !isOwnerAt(counter, by.userId, device.cafeId)) {
    throw new CounterError(
      '42501',
      'only an owner or the Commotion team can turn off a counter phone',
    );
  }
  return {
    ...counter,
    devices: counter.devices.map((d) =>
      d === device ? { ...d, revokedAt: d.revokedAt ?? iso(now) } : d,
    ),
    shifts: counter.shifts.filter((s) => s.counterDeviceId !== deviceId),
  };
}

/** private.counter_device_for. */
function deviceFor(counter: CounterPart, secret: string): SimCounterDevice {
  const device = counter.devices.find((d) => d.secret === secret && d.revokedAt === null);
  if (!device) throw new CounterError('CF001', 'this phone is not set up as a counter');
  return device;
}

/** counter_staff: the name list, by name. */
export function counterStaff(counter: CounterPart, secret: string): JsonObject {
  const { cafeId } = deviceFor(counter, secret);
  const cafe = CITY_CAFES.find((c) => c.id === cafeId);
  return {
    cafe_name: cafe?.name ?? null,
    // The name its card goes by on the counter: "Grove card 4 of 6" (16.3).
    cafe_short_name: cafe?.shortName ?? null,
    // The café's building and paint, for its icon beside "Tap your name" (15.6).
    cafe_look: cafe?.look ? { building: cafe.look.building, paint: cafe.look.paint } : null,
    staff: staffAt(counter, cafeId)
      .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()))
      .map((s) => ({ id: s.id, display_name: s.name, role: s.role })),
  };
}

/** One row of counter_unlock. */
export type UnlockRow = {
  status: 'ok' | 'wrong_pin' | 'locked' | 'no_pin';
  shift_token: string | null;
  expires_at: string | null;
  locked_until: string | null;
  attempts_left: number | null;
};

const row = (status: UnlockRow['status'], rest: Partial<UnlockRow> = {}): UnlockRow => ({
  status,
  shift_token: null,
  expires_at: null,
  locked_until: null,
  attempts_left: null,
  ...rest,
});

/**
 * counter_unlock. A block is the person's own, and is looked at before anything else. The right
 * PIN clears the count and opens a shift, which ends whichever was open on that phone.
 */
export function counterUnlock(
  counter: CounterPart,
  secret: string,
  staffId: string,
  pin: string,
  now: number,
): { counter: CounterPart; row: UnlockRow } {
  const device = deviceFor(counter, secret);
  const member = counter.staff[staffId];
  if (!member || !staffAt(counter, device.cafeId).some((s) => s.id === staffId)) {
    throw new CounterError('CF002', "not on this café's staff");
  }
  const withMember = (change: Partial<typeof member>): CounterPart => ({
    ...counter,
    staff: { ...counter.staff, [staffId]: { ...member, ...change } },
  });

  if (member.lockedUntil !== null && Date.parse(member.lockedUntil) > now) {
    return { counter, row: row('locked', { locked_until: member.lockedUntil, attempts_left: 0 }) };
  }
  if (member.pin === null) return { counter, row: row('no_pin') };

  if (member.pin === pin) {
    const shift: SimShift = {
      token: newToken(),
      counterDeviceId: device.id,
      cafeId: device.cafeId,
      staffId,
      startedAt: iso(now),
      expiresAt: iso(now + SHIFT_MS),
    };
    return {
      counter: {
        ...withMember({ failures: 0, lockedUntil: null }),
        shifts: [...counter.shifts.filter((s) => s.counterDeviceId !== device.id), shift],
      },
      row: row('ok', { shift_token: shift.token, expires_at: shift.expiresAt }),
    };
  }

  const failures = member.failures + 1;
  if (failures >= MAX_PIN_FAILURES) {
    const lockedUntil = iso(now + PIN_BLOCK_MS);
    return {
      counter: withMember({ failures: 0, lockedUntil }),
      row: row('locked', { locked_until: lockedUntil, attempts_left: 0 }),
    };
  }
  return {
    counter: withMember({ failures, lockedUntil: null }),
    row: row('wrong_pin', { attempts_left: MAX_PIN_FAILURES - failures }),
  };
}

/** private.live_shift: not ended, inside its 12 hours, on a live counter, by current staff. */
export function liveShift(counter: CounterPart, token: string, now: number): SimShift {
  const shift = counter.shifts.find((s) => s.token === token);
  const device = counter.devices.find((d) => d.id === shift?.counterDeviceId);
  if (
    !shift ||
    Date.parse(shift.expiresAt) <= now ||
    !device ||
    device.revokedAt !== null ||
    counter.staff[shift.staffId]?.removedAt !== null
  ) {
    throw new CounterError('CF003', 'this shift has ended; unlock the counter again');
  }
  return shift;
}

/** counter_lock: ends a shift. False when there was none to end. */
export function counterLock(
  counter: CounterPart,
  token: string,
): { counter: CounterPart; ended: boolean } {
  const shifts = counter.shifts.filter((s) => s.token !== token);
  return shifts.length === counter.shifts.length
    ? { counter, ended: false }
    : { counter: { ...counter, shifts }, ended: true };
}
