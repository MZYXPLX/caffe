// The last answer to a few reads, kept on the phone so the app opens without internet (18.4): Home,
// the wallet, the map, communities and the leaderboard. One copy of each, in the phone's keystore
// like the session, with whose it is and when it was read. Signing out removes them.
import { clearChatFiles } from './chatFiles';
import { getSecureItem, removeSecureItem, setSecureItem } from './secureStorage';

const NAMES = [
  'home',
  'wallet',
  'explore',
  'communities',
  'people',
  'challenges',
  'board',
  'review',
  // What was typed on 12.17 and not sent yet.
  'communityDraft',
  // The chat messages that were not sent yet, with the chat's photos beside them (chatFiles.ts).
  'chatWaiting',
] as const;
export type SavedName = (typeof NAMES)[number];

/** What changes with a scan is kept at once; the rest, some of it large, at most once a minute. */
const AT_ONCE: readonly string[] = ['home', 'wallet', 'review', 'communityDraft', 'chatWaiting'];
const EVERY_MS = 60_000;

const keyOf = (name: string) => `caffe.saved.${name}`;
const last = new Map<string, { json: string; at: number }>();
let writing: Promise<void> = Promise.resolve();

export function writeSaved(name: string, who: string, data: unknown): Promise<void> {
  const at = Date.now();
  const before = last.get(name);
  const json = JSON.stringify([who, data]);
  const recent = before !== undefined && at - before.at < EVERY_MS;
  if (recent && (before.json === json || !AT_ONCE.includes(name))) return writing;
  last.set(name, { json, at });
  writing = writing
    .then(() => setSecureItem(keyOf(name), JSON.stringify({ who, at, data })))
    .catch(() => {
      last.delete(name);
    });
  return writing;
}

/** The copy kept for this person, or null. */
export async function readSaved<T>(
  name: string,
  who: string,
): Promise<{ data: T; at: number } | null> {
  try {
    const kept = JSON.parse((await getSecureItem(keyOf(name))) ?? 'null') as {
      who: string;
      at: number;
      data: T;
    } | null;
    return kept?.who === who ? { data: kept.data, at: kept.at } : null;
  } catch {
    return null;
  }
}

/** One copy, once there is nothing left in it. */
export function removeSaved(name: SavedName): Promise<void> {
  last.delete(name);
  writing = writing.then(() => removeSecureItem(keyOf(name))).catch(() => {});
  return writing;
}

export function clearSaved(): Promise<void> {
  last.clear();
  clearChatFiles();
  writing = writing.then(async () => {
    for (const name of NAMES) await removeSecureItem(keyOf(name)).catch(() => {});
  });
  return writing;
}

/** Tests only. */
export function forgetSavedForTests(): void {
  last.clear();
  writing = Promise.resolve();
}
