import { Platform } from 'react-native';

import { clearSaved } from './savedReads';
import { getSecureItem, removeSecureItem, setSecureItem } from './secureStorage';
import type { DevicePlatform, TypedSupabaseClient } from './supabase';

// This phone's row in public.devices and its check-in secret. The secret comes back from the
// server once, at registration, and lives only in the OS keystore from then on.

const DEVICE_KEY = 'caffe.device';
const SECRET_KEY = 'caffe.device.secret';

export type StoredDevice = { id: string; userId: string };

export function devicePlatform(): DevicePlatform | null {
  return Platform.OS === 'android' || Platform.OS === 'ios' ? Platform.OS : null;
}

export async function getStoredDevice(): Promise<StoredDevice | null> {
  const raw = await getSecureItem(DEVICE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredDevice>;
    return parsed.id && parsed.userId ? { id: parsed.id, userId: parsed.userId } : null;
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
}

/**
 * Registers this phone for the signed-in user unless it already is. Web previews and other
 * platforms are skipped. Returns the device id, or null when nothing was registered.
 */
export async function ensureDeviceRegistered(
  client: TypedSupabaseClient,
  userId: string,
): Promise<string | null> {
  const platform = devicePlatform();
  if (!platform) return null;

  const stored = await getStoredDevice();
  if (stored?.userId === userId && (await getDeviceSecret())) return stored.id;

  const { data, error } = await client.rpc('register_device', { p_platform: platform });
  if (error) throw error;
  const row = data?.[0];
  if (!row) throw new Error('register_device returned nothing');

  // Secret first: a device id without its secret is retried next time, never the reverse.
  await setSecureItem(SECRET_KEY, row.totp_secret);
  await setSecureItem(DEVICE_KEY, JSON.stringify({ id: row.device_id, userId }));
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
