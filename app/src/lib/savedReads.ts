// The last answer to a few reads, kept on the phone so a screen opens with something on it, also
// without internet (18.4): Home, the wallet, the map, communities, the leaderboard, the person's own
// page, the punches they shared and their tickets. One copy of each, in the phone's keystore like the
// session, with whose it is and when it was read. Signing out removes them. What of a copy may show is in data/copies.ts.
//
// The keystore is slow (a value goes in as pieces of 1800 letters, one call each), so the newest of
// each is in memory too, and the large ones are written at most once a minute.
import { clearChatFiles } from './chatFiles';
import { clearPictures } from './pictures';
import { getSecureItem, removeSecureItem, setSecureItem } from './secureStorage';
import { timeNow } from './serverClock';

const NAMES = [
  'home',
  'wallet',
  'explore',
  'communities',
  'people',
  'challenges',
  'mostVisited',
  'ownPage',
  'myPage',
  'punchShares',
  'cardAsks',
  'review',
  // What was typed on 12.17 and not sent yet.
  'communityDraft',
  // The chat messages that were not sent yet, with the chat's photos beside them (chatFiles.ts).
  'chatWaiting',
  // The last ticket to each event the person goes to (data/keptTicket.ts).
  'tickets',
] as const;
export type SavedName = (typeof NAMES)[number];
/** Kept by an earlier version of the app, and still on a phone that was updated: signing out takes it too. */
const BEFORE = ['board'];

/** What changes with a scan is kept at once; the rest, some of it large, at most once a minute. */
const AT_ONCE: readonly string[] = [
  'home',
  'wallet',
  'punchShares',
  'cardAsks',
  'review',
  'communityDraft',
  'chatWaiting',
  'tickets',
];
const EVERY_MS = 60_000;
/** About 33 pieces. Anything longer stays in memory: the keystore is not made for it. */
export const LONGEST = 60_000;
/** Pages kept by id (`cafe:<id>`), this launch only. */
const MOST_PAGES = 20;

type Copy = { who: string; at: number; data: unknown };

const keyOf = (name: string) => `caffe.saved.${name}`;
const memory = new Map<string, Copy>();
const last = new Map<string, { json: string; at: number }>();
let writing: Promise<void> = Promise.resolve();
/** Goes up with each sign-out: what was asked for before it is not kept after it. */
let round = 0;
export const savedRound = (): number => round;

export function writeSaved(name: string, who: string, data: unknown): Promise<void> {
  const at = timeNow();
  memory.delete(name);
  memory.set(name, { who, at, data });
  if (name.includes(':')) {
    const pages = [...memory.keys()].filter((key) => key.includes(':'));
    if (pages.length > MOST_PAGES) memory.delete(pages[0]!);
    return Promise.resolve();
  }
  const before = last.get(name);
  const json = JSON.stringify([who, data]);
  const recent = before !== undefined && Math.abs(at - before.at) < EVERY_MS;
  if (recent && (before.json === json || !AT_ONCE.includes(name))) return writing;
  last.set(name, { json, at });
  const text = JSON.stringify({ who, at, data });
  writing = writing
    .then(() =>
      text.length > LONGEST ? removeSecureItem(keyOf(name)) : setSecureItem(keyOf(name), text),
    )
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
  const mine = (copy: Copy | null | undefined) =>
    copy?.who === who ? { data: copy.data as T, at: copy.at } : null;
  if (memory.has(name) || name.includes(':')) return mine(memory.get(name));
  const asked = round;
  try {
    const kept = JSON.parse((await getSecureItem(keyOf(name))) ?? 'null') as Copy | null;
    // Signed out while the keystore was read.
    if (asked !== round) return null;
    if (kept && !memory.has(name)) memory.set(name, kept);
    return mine(memory.get(name));
  } catch {
    return null;
  }
}

/** One copy, once there is nothing left in it. */
export function removeSaved(name: SavedName): Promise<void> {
  memory.delete(name);
  last.delete(name);
  writing = writing.then(() => removeSecureItem(keyOf(name))).catch(() => {});
  return writing;
}

export function clearSaved(): Promise<void> {
  round += 1;
  memory.clear();
  last.clear();
  clearChatFiles();
  clearPictures();
  writing = writing.then(async () => {
    for (const name of [...NAMES, ...BEFORE]) await removeSecureItem(keyOf(name)).catch(() => {});
  });
  return writing;
}

/** Tests only. */
export function forgetSavedForTests(): void {
  memory.clear();
  last.clear();
  writing = Promise.resolve();
}
