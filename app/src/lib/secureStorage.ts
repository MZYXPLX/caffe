import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Session and device secret storage. On phones everything goes to the OS keystore through
// expo-secure-store, never AsyncStorage. Some iOS releases refuse keystore values above about
// 2 KB and a Supabase session can be larger, so values are split into chunks.
//
// Web has no keystore. The web build is only a dev and staging preview (gallery, screenshots),
// so it keeps values in localStorage and never registers a device.

const CHUNK_SIZE = 1800;

/** Keys may hold only letters, digits, '.', '-' and '_'. */
function safeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

const countKey = (key: string) => `${safeKey(key)}.n`;
const chunkKey = (key: string, i: number) => `${safeKey(key)}.${i}`;

function webStore(): Storage | null {
  return typeof localStorage === 'undefined' ? null : localStorage;
}

export async function getSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') return webStore()?.getItem(safeKey(key)) ?? null;
  const count = Number(await SecureStore.getItemAsync(countKey(key)));
  if (!Number.isInteger(count) || count < 1) return null;
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const part = await SecureStore.getItemAsync(chunkKey(key, i));
    if (part === null) return null;
    parts.push(part);
  }
  return parts.join('');
}

export async function removeSecureItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    webStore()?.removeItem(safeKey(key));
    return;
  }
  const count = Number(await SecureStore.getItemAsync(countKey(key)));
  await SecureStore.deleteItemAsync(countKey(key));
  if (Number.isInteger(count)) {
    for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(chunkKey(key, i));
  }
}

export async function setSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    webStore()?.setItem(safeKey(key), value);
    return;
  }
  await removeSecureItem(key);
  const count = Math.max(1, Math.ceil(value.length / CHUNK_SIZE));
  for (let i = 0; i < count; i++) {
    await SecureStore.setItemAsync(
      chunkKey(key, i),
      value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
    );
  }
  // Written last, so a half-written value reads as missing rather than cut short.
  await SecureStore.setItemAsync(countKey(key), String(count));
}

/** The storage shape supabase-js expects for its session. */
export const secureSessionStorage = {
  getItem: getSecureItem,
  setItem: setSecureItem,
  removeItem: removeSecureItem,
};
