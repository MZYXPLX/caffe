// Sign-in, simulated (D63). The Google and Apple buttons sign in one invented account each, with no
// sheet and nothing real behind them. With phone codes on (lib/phoneCodes), any +92 number works
// too: a code goes out as a simulated WhatsApp message, and the waits and refusals follow the
// server's (supabase/config.toml: one code a minute per number, codes good for 10 minutes). Signing
// in registers a phone with its check-in secret, as register_device does; signing out revokes it, as
// revoke_device does. Pure, like the loyalty rules.
import type { SignInMethod } from '../../../lib/signInMethods';
import type { Provider } from '../../../lib/signInProblem';
import { base32Encode } from '../../../lib/totp';
import type { AuthPart, SimAccount, SimDevice } from '../types';

/** One code a minute per number (auth.sms.max_frequency). */
export const RESEND_MS = 60_000;
/** A code works for 10 minutes. */
export const CODE_LIFE_MS = 10 * 60_000;
/** Wrong codes before the number must ask for a new one. */
export const MAX_TRIES = 5;

const iso = (ms: number) => new Date(ms).toISOString();

/** Random bits, enough for invented phones and codes. Never a real secret. */
function randomBytes(count: number): Uint8Array {
  return Uint8Array.from({ length: count }, () => Math.floor(Math.random() * 256));
}

export const newSecret = () => base32Encode(randomBytes(20));

/** 64 hexadecimal characters, as the server's counter secrets and shift tokens are. */
export const newToken = () =>
  [...randomBytes(32)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** A version 4 UUID, as a device id must be for the pass. */
export function newUuid(): string {
  const b = randomBytes(16);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const newCode = () => String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');

export type SendResult = { ok: true; code: string } | { ok: false; waitSeconds: number };

/** A new code for a number, unless one went less than a minute ago. */
export function sendCode(
  auth: AuthPart,
  phone: string,
  now: number,
  code = newCode(),
): { auth: AuthPart; result: SendResult } {
  const last = auth.codes.find((c) => c.phone === phone);
  if (last && now - last.sentAt < RESEND_MS) {
    const waitSeconds = Math.max(1, Math.ceil((RESEND_MS - (now - last.sentAt)) / 1000));
    return { auth, result: { ok: false, waitSeconds } };
  }
  const codes = [
    ...auth.codes.filter((c) => c.phone !== phone),
    { phone, code, sentAt: now, tries: 0 },
  ];
  return { auth: { ...auth, codes }, result: { ok: true, code } };
}

/** When the last code to a number went, while it is too soon to ask for another. */
export function codeSentAt(auth: AuthPart, phone: string, now: number): number | null {
  const last = auth.codes.find((c) => c.phone === phone);
  return last && now - last.sentAt < RESEND_MS ? last.sentAt : null;
}

export type VerifyResult =
  { ok: true; userId: string; created: boolean } | { ok: false; reason: 'wrong' | 'tooMany' };

/** A new phone for an account, with its own check-in secret. */
export function registerDevice(
  auth: AuthPart,
  userId: string,
  now: number,
  device: Pick<SimDevice, 'id' | 'secret'> = { id: newUuid(), secret: newSecret() },
): { auth: AuthPart; device: SimDevice } {
  const made: SimDevice = { ...device, userId, createdAt: iso(now), revokedAt: null };
  return { auth: { ...auth, devices: [...auth.devices, made] }, device: made };
}

/** A new account: for a number, with no name yet, or from a sign-in. */
export function createAccount(
  auth: AuthPart,
  phone: string | null,
  now: number,
  from: Partial<Pick<SimAccount, 'name' | 'signIns'>> = {},
): { auth: AuthPart; account: SimAccount } {
  const seq = auth.seq + 1;
  const account: SimAccount = {
    id: `u${seq}`,
    phone,
    name: null,
    ...from,
    area: 'Gulberg III',
    showName: false,
    hiddenFromBoards: false,
    createdAt: iso(now),
  };
  return { auth: { ...auth, seq, accounts: [...auth.accounts, account] }, account };
}

/**
 * The Google and the Apple account on the simulated phone. Google gives a name; Apple gives none
 * here, so the name question (6.10) is seen too.
 */
const ON_THIS_PHONE: Record<Provider, { email: string; name: string | null }> = {
  google: { email: 'mina.farooqi@example.com', name: 'Mina Farooqi' },
  apple: { email: 'example@privaterelay.appleid.com', name: null },
};

/** How an account signs in. The invented people have a Google account each. */
export const signInsOf = (account: SimAccount): SignInMethod[] =>
  account.signIns ?? [
    {
      provider: 'google',
      email: `${(account.name ?? 'someone').toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`,
      addedAt: account.createdAt,
    },
  ];

const ownerOf = (auth: AuthPart, provider: Provider): SimAccount | undefined =>
  auth.accounts.find((a) =>
    signInsOf(a).some((m) => m.provider === provider && m.email === ON_THIS_PHONE[provider].email),
  );

const onThisPhone = (provider: Provider, now: number): SignInMethod => ({
  provider,
  email: ON_THIS_PHONE[provider].email,
  addedAt: iso(now),
});

/** Continue with Google or Apple: the account it belongs to, or a new one. Signs no phone in. */
export function accountFor(
  auth: AuthPart,
  provider: Provider,
  now: number,
): { auth: AuthPart; account: SimAccount; created: boolean } {
  const known = ownerOf(auth, provider);
  if (known) return { auth, account: known, created: false };
  const { name } = ON_THIS_PHONE[provider];
  const made = createAccount(auth, null, now, { name, signIns: [onThisPhone(provider, now)] });
  return { ...made, created: true };
}

/** Add another sign-in; null when it has an account of its own. */
export function addSignIn(
  auth: AuthPart,
  userId: string,
  provider: Provider,
  now: number,
): AuthPart | null {
  if (ownerOf(auth, provider)) return null;
  return {
    ...auth,
    accounts: auth.accounts.map((a) =>
      a.id === userId ? { ...a, signIns: [...signInsOf(a), onThisPhone(provider, now)] } : a,
    ),
  };
}

/** Checks a code and uses it up: a new number becomes a new account. Signs no phone in. */
export function verifyCode(
  auth: AuthPart,
  phone: string,
  code: string,
  now: number,
): { auth: AuthPart; result: VerifyResult } {
  const sent = auth.codes.find((c) => c.phone === phone);
  if (!sent || now - sent.sentAt > CODE_LIFE_MS) {
    return { auth, result: { ok: false, reason: 'wrong' } };
  }
  if (sent.tries >= MAX_TRIES) return { auth, result: { ok: false, reason: 'tooMany' } };
  if (sent.code !== code) {
    const codes = auth.codes.map((c) => (c === sent ? { ...c, tries: c.tries + 1 } : c));
    return { auth: { ...auth, codes }, result: { ok: false, reason: 'wrong' } };
  }
  let next: AuthPart = { ...auth, codes: auth.codes.filter((c) => c !== sent) };
  let account = next.accounts.find((a) => a.phone === phone);
  const created = !account;
  if (!account) ({ auth: next, account } = createAccount(next, phone, now));
  return { auth: next, result: { ok: true, userId: account.id, created } };
}

/**
 * Puts an account on the customer's phone: its live phone if it has one (Play as), or a new one.
 */
export function signInAs(auth: AuthPart, userId: string, now: number): AuthPart {
  const live = auth.devices.find((d) => d.userId === userId && d.revokedAt === null);
  if (live) return { ...auth, session: { userId, deviceId: live.id } };
  const { auth: next, device } = registerDevice(auth, userId, now);
  return { ...next, session: { userId, deviceId: device.id } };
}

/** Revokes a phone, as revoke_device does: its pass stops working. */
export function revokeDevice(auth: AuthPart, deviceId: string, now: number): AuthPart {
  return {
    ...auth,
    devices: auth.devices.map((d) =>
      d.id === deviceId && d.revokedAt === null ? { ...d, revokedAt: iso(now) } : d,
    ),
  };
}

/** Signs out of the customer's phone and revokes it. */
export function signOut(auth: AuthPart, now: number): AuthPart {
  return auth.session ? { ...revokeDevice(auth, auth.session.deviceId, now), session: null } : auth;
}
