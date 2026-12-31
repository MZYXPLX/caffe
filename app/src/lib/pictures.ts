// The pictures the app shows from our storage. A link to one is good for a minute or ten, and the next
// link to the same file is another address. So what is kept goes by the file: its bucket and path. A
// replaced picture is a new file, never the same one written over.
//
// - Pictures of people, and payment screenshots: only in memory, so they are gone when the app closes.
// - A community's photos and mark: on the phone as well.
//
// The iPhone keeps a picture under our key. Android's memory goes by the address it was loaded from,
// whatever the key says (GlideUrlWithCustomCacheKey), and by the size it was unpacked at. So a file
// keeps its first address here for as long as that works, and components/ui/Picture.tsx unpacks a file
// at one size.
import { Image } from 'expo-image';
import { Platform } from 'react-native';

const SIGNED = '/storage/v1/object/sign/';
/** Buckets with nothing of one person's in them. */
const ON_PHONE = ['community-pictures'];
/** The iPhone puts no end to it by itself. About sixteen photos as wide as we keep them. */
const IPHONE_MEMORY = 96 * 1024 * 1024;

if (Platform.OS === 'ios') Image.configureCache({ maxMemoryCost: IPHONE_MEMORY });

export type StoredFile = { bucket: string; path: string; key: string };

/** Which file a link leads to, or null for what is no link to our storage. */
export function storedFile(uri: string): StoredFile | null {
  const from = uri.indexOf(SIGNED);
  if (from < 0) return null;
  const key = uri.slice(from + SIGNED.length).split('?')[0]!;
  const slash = key.indexOf('/');
  if (slash < 1) return null;
  return { bucket: key.slice(0, slash), path: decodeURIComponent(key.slice(slash + 1)), key };
}

/**
 * The full one of a small copy (docs/contracts/verification.md, "The small copy"). Answers give the
 * small copy of a profile picture wherever there is one. Null for every other file.
 */
export function fullOf(file: StoredFile | null): StoredFile | null {
  if (file?.bucket !== 'verification-pictures' || !file.path.endsWith('/small')) return null;
  const full = (name: string) => name.replace(/small$/, 'picture');
  return { bucket: file.bucket, path: full(file.path), key: full(file.key) };
}

export const staysOnPhone = (file: StoredFile | null): boolean =>
  file !== null && ON_PHONE.includes(file.bucket);

/** By file: the address it was first asked from, while that works. */
const addresses = new Map<string, string>();

/** The address to show this link's file from: the one memory has it under, if there is one. */
export function addressOf(uri: string): string {
  const file = storedFile(uri);
  if (!file) return uri;
  const first = addresses.get(file.key);
  if (first) return first;
  addresses.set(file.key, uri);
  return uri;
}

/** The address memory has this file under, if it was shown before. */
export const knownAddress = (file: StoredFile): string | null => addresses.get(file.key) ?? null;

/** Nothing came from this address: not in memory any more, and the link has run out. */
export function addressFailed(uri: string): void {
  const file = storedFile(uri);
  if (file && addresses.get(file.key) === uri) addresses.delete(file.key);
}

/** Long enough for the screens that still show one to be gone: closing, they put it back in memory. */
const SCREENS_GONE_MS = 2000;

/** At sign-out, after a block and after hiding somebody: no picture stays in memory. */
export function clearPictures(): void {
  addresses.clear();
  const empty = () => void Image.clearMemoryCache().catch(() => {});
  empty();
  setTimeout(empty, SCREENS_GONE_MS);
}
