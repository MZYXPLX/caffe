// The auth part: accounts, devices and sign-in codes (page 6).
import type { SignInMethod } from '../../../lib/signInMethods';

export type SimAccount = {
  id: string;
  /** E.164, +923001234567. Null for an account made with Google or Apple. */
  phone: string | null;
  /** How they sign in; the invented people, who have none written down, use Google. */
  signIns?: SignInMethod[];
  name: string | null;
  /** The neighbourhood Home names. */
  area: string;
  showName: boolean;
  hiddenFromBoards: boolean;
  createdAt: string;
};

/** A phone signed in to an account, with its check-in secret (base32), as public.devices. */
export type SimDevice = {
  id: string;
  userId: string;
  secret: string;
  createdAt: string;
  revokedAt: string | null;
};

/** A sign-in code sent to a number. */
export type SentCode = { phone: string; code: string; sentAt: number; tries: number };

export type AuthPart = {
  accounts: SimAccount[];
  devices: SimDevice[];
  /** Who is signed in on the customer's phone: the person the screens read. */
  session: { userId: string; deviceId: string } | null;
  codes: SentCode[];
  seq: number;
};
