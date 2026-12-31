// The counter part: staff, the counter phone and shifts (pages 15 to 17).
import type { CounterConfig } from '../../../lib/counter';

/** A staff member as the server holds them: cafe_staff, staff_pins and staff_pin_failures. */
export type SimStaff = {
  /** Four invented digits; null until the Commotion team sets one. */
  pin: string | null;
  removedAt: string | null;
  /** Wrong PINs in a row since the last right one, or the last block. */
  failures: number;
  lockedUntil: string | null;
};

/** A phone registered as a café's counter, as public.counter_devices. */
export type SimCounterDevice = {
  id: string;
  secret: string;
  cafeId: string;
  /** The owner who set it up; null when the preview page did. */
  createdBy: string | null;
  createdAt: string;
  revokedAt: string | null;
};

/** An open shift, as private.staff_shifts. One that has ended is dropped: its token opens nothing. */
export type SimShift = {
  token: string;
  counterDeviceId: string;
  cafeId: string;
  staffId: string;
  startedAt: string;
  expiresAt: string;
};

/** A code that sets a counter phone up, as private.counter_codes: one a café. */
export type SimCounterCode = {
  cafeId: string;
  /** 8 letters and digits, with no dash. */
  code: string;
  createdBy: string;
  expiresAt: string;
  /** Wrong tries that began like it did. */
  tries: number;
};

/** The 4 digits a phone shows for a reward, as private.reward_digits. */
export type SimRewardDigits = {
  brandId: string;
  digits: string;
  rewardId: string;
  deviceId: string;
  expiresAt: string;
};

/** The counter phone (D44): the server's side of it, and what the phone itself keeps. */
export type CounterPart = {
  /** By staff id. */
  staff: Record<string, SimStaff>;
  devices: SimCounterDevice[];
  shifts: SimShift[];
  /** The counter phone's own set-up, which it keeps until it is told it is no longer the counter. */
  phone: CounterConfig | null;
  /** Codes that owners have made. Absent until the first. */
  codes?: SimCounterCode[];
  /** Digits of rewards, and wrong ones typed at a counter phone. Absent until the first. */
  digits?: SimRewardDigits[];
  digitTries?: { counterDeviceId: string; at: string }[];
};
