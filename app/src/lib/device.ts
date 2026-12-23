import { useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { clearSaved } from './savedReads';
import { getSecureItem, removeSecureItem, setSecureItem } from './secureStorage';
import type { DevicePlatform, TypedSupabaseClient } from './supabase';

// This phone's row in public.devices and its check-in secret. The secret comes back from the
// server once, at registration, and lives only in the OS keystore from then on. An account has one
// phone: registering another stops the codes of the one before.

const DEVICE_KEY = 'caffe.device';
const SECRET_KEY = 'caffe.device.secret';

/** `moved`: the server has said that the account is used on another phone. */
export type StoredDevice = { id: string; userId: string; moved?: true };

export function devicePlatform(): DevicePlatform | null {
  return Platform.OS === 'android' || Platform.OS === 'ios' ? Platform.OS : null;
}

export async function getStoredDevice(): Promise<StoredDevice | null> {
  const raw = await getSecureItem(DEVICE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredDevice>;
    if (!parsed.id || !parsed.userId) return null;
    return { id: parsed.id, userId: parsed.userId, ...(parsed.moved ? { moved: true } : {}) };
  } catch {
    return null;
  }
}

/** The check-in secret (base32). M3 builds the pass from it. */
export function getDeviceSecret(): Promise<string | null> {
  return getSecureItem(SECRET_KEY);
}

/** Forgets this phone's id, secret and what it kept to show offline, without telling the server. */
export async function clearStoredDevice(): Promise<void> {
  await removeSecureItem(SECRET_KEY);
  await removeSecureItem(DEVICE_KEY);
  await clearSaved();
  setMoved(false);
}

// Whether the account has moved to another phone, as this one last found out.
let moved = false;
const movedListeners = new Set<() => void>();
function setMoved(next: boolean): void {
  if (moved === next) return;
  moved = next;
  movedListeners.forEach((listener) => listener());
}
function watchMoved(listener: () => void): () => void {
  movedListeners.add(listener);
  return () => movedListeners.delete(listener);
}

/**
 * True once the account's codes have moved to another phone. A screen that has said so keeps
 * saying it while it is open, also while this phone signs out.
 */
export function useAccountMoved(): boolean {
  const now = useSyncExternalStore(watchMoved, () => moved);
  const [seen, setSeen] = useState(now);
  if (now && !seen) setSeen(true);
  return seen || now;
}

/**
 * Whether another phone has taken over from this one. It never registers this phone again: two
 * phones would take the account from each other. Without an answer, as when offline, it is no:
 * the counter refuses the code of a phone that has been replaced.
 */
export async function accountMoved(
  client: TypedSupabaseClient,
  deviceId: string,
): Promise<boolean> {
  try {
    const { data, error } = await client
      .from('devices')
      .select('revoked_at')
      .eq('id', deviceId)
      .maybeSingle();
    if (!error) {
      const now = Boolean(data?.revoked_at);
      setMoved(now);
      const stored = await getStoredDevice();
      if (stored?.id === deviceId && Boolean(stored.moved) !== now) {
        const { id, userId } = stored;
        await setSecureItem(
          DEVICE_KEY,
          JSON.stringify({ id, userId, ...(now && { moved: true }) }),
        );
      }
    }
  } catch {
    // Offline: as last known.
  }
  return moved;
}

/**
 * The same with no server to ask: what this phone heard last, also before it was closed. One that
 * has not heard yet still shows its code, and the counter refuses it.
 */
export function knownMoved(device: StoredDevice): boolean {
  if (device.moved) setMoved(true);
  return moved;
}

/**
 * Registers this phone for the signed-in user unless it already is. Web previews and other
 * platforms are skipped. Returns the device id, or null when nothing was registered.
 *
 * `signIn` is the call right after signing in. For an owner the server then registers nothing,
 * because the phone may be the café's counter: theirs registers when it first opens a code.
 */
export async function ensureDeviceRegistered(
  client: TypedSupabaseClient,
  userId: string,
  when: 'signIn' | 'code' = 'code',
): Promise<string | null> {
  const platform = devicePlatform();
  if (!platform) return null;

  const stored = await getStoredDevice();
  if (stored?.userId === userId && (await getDeviceSecret())) return stored.id;

  const { data, error } = await client.rpc(
    when === 'signIn' ? 'register_device_on_sign_in' : 'register_device',
    { p_platform: platform },
  );
  if (error) throw error;
  const row = data?.[0];
  if (!row) {
    if (when === 'signIn') return null;
    throw new Error('register_device returned nothing');
  }

  // Secret first: a device id without its secret is retried next time, never the reverse.
  await setSecureItem(SECRET_KEY, row.totp_secret);
  await setSecureItem(DEVICE_KEY, JSON.stringify({ id: row.device_id, userId }));
  setMoved(false);
  return row.device_id;
}

/** Revokes this phone on the server (best effort) and forgets its id and secret. */
export async function revokeThisDevice(client: TypedSupabaseClient): Promise<void> {
  const stored = await getStoredDevice();
  try {
    if (stored) {
      const { error } = await client.rpc('revoke_device', { p_device_id: stored.id });
      if (error) console.warn('revoke_device failed', error.code ?? error.message);
    }
  } finally {
    await clearStoredDevice();
  }
}
