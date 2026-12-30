// Friends and shared punches: what a scanned text is, the words of a share, and the way a card's
// history reads with them (D128).
import type { CardVisit, PunchShare, ShareOrder, ShareRefusal, ShareWish } from '../data';
import { clock, dayMonth, daysBetween } from './dates';

export const FRIENDS_PATH = '/friends';
export const MY_FRIEND_CODE_PATH = '/friends/code';
export const SCAN_FRIEND_PATH = '/friends/scan';
export const sharePath = (visitId: string) => `/share-punches/${encodeURIComponent(visitId)}`;

/** The longest a code works. The link does not say how long this one still does. */
export const FRIEND_CODE_MS = 5 * 60_000;

export type ScannedText =
  | { kind: 'friend'; code: string }
  /** The code for the barista, shown by mistake. */
  | { kind: 'check_in' }
  | { kind: 'other' };

const FRIEND_CODE = /^(?:https:\/\/(?:www\.)?thecommotion\.app\/f\/)?([0-9a-f]{32})\/?$/i;

/**
 * What a scanned text is. Only a friend code goes to the server: a menu or a check-in code read by
 * mistake must not count as a wrong try.
 */
export function readFriendText(text: string): ScannedText {
  const code = FRIEND_CODE.exec(text.trim())?.[1];
  if (code) return { kind: 'friend', code: code.toLowerCase() };
  return /^caffe\d+:/i.test(text.trim()) ? { kind: 'check_in' } : { kind: 'other' };
}

export const punchesText = (n: number) => `${n} ${n === 1 ? 'punch' : 'punches'}`;
const drinksText = (n: number) => `${n} ${n === 1 ? 'drink' : 'drinks'}`;

/** "5:14 pm", "5:14 pm tomorrow", "5:14 pm yesterday" or "5:14 pm on 24 Dec". */
export function momentText(at: string, now: Date): string {
  const when = new Date(at);
  const days = daysBetween(now, when);
  if (days === 0) return clock(when);
  if (days === 1) return `${clock(when)} tomorrow`;
  if (days === -1) return `${clock(when)} yesterday`;
  return `${clock(when)} on ${dayMonth(when)}`;
}

/** "4 drinks at 5:14 pm". */
export const orderText = (order: ShareOrder, now: Date) =>
  `${drinksText(order.drinks)} at ${momentText(order.at, now)}`;

/** Whether an order can be shared at this moment: the phone may show it for a while. */
export const canShareNow = (order: ShareOrder, now: Date) =>
  order.canShare > 0 && Date.parse(order.until) > now.getTime();

/** The friends who are at a café come first; everybody keeps their order otherwise (7.42). */
export function outFirst<T extends { id: string }>(
  friends: readonly T[],
  out: Readonly<Record<string, unknown>>,
): T[] {
  return [...friends.filter((f) => out[f.id]), ...friends.filter((f) => !out[f.id])];
}

/** "Hira", "Hira and Omar", "Hira, Omar and Maham". */
export function namesText(names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * The punches picked for each friend, as the order allows them now: only for friends who can still
 * get them, and no more than are left.
 */
export function wishesOf(
  picked: Readonly<Record<string, number>>,
  options: { canShare: number; friends: readonly { id: string; canReceive: boolean }[] },
): ShareWish[] {
  let left = options.canShare;
  return options.friends.flatMap(({ id, canReceive }) => {
    const punches = canReceive ? Math.min(picked[id] ?? 0, left) : 0;
    left -= punches;
    return punches > 0 ? [{ personId: id, punches }] : [];
  });
}

const REFUSED: Record<ShareRefusal, string> = {
  not_found: 'This order is not yours to share.',
  undone: 'The barista undid this order, so there is nothing to share.',
  changed: 'Your card changed just now. See what sharing does to it, then share again.',
  too_late: 'The 24 hours to share these punches are over.',
  already_shared: 'You already shared this order. Each order can be shared once.',
  not_enough: 'Fewer punches are left to share than you chose. Choose again.',
  not_friends: 'Somebody here is not your friend any more. Choose again.',
  cannot_receive: 'Somebody here cannot get punches from this café. Choose again.',
  signed_out: 'You are signed out. Sign in, then share again.',
  refused: 'Could not share. Choose again.',
};
export const refusedText = (reason: ShareRefusal): string => REFUSED[reason];

/** A new id for each time the person confirms. Not a secret: it only tells a repeat from a new share. */
export const newRequestId = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const n = Math.floor(Math.random() * 16);
    return (c === 'x' ? n : (n & 3) | 8).toString(16);
  });

export type HistoryEntry =
  | { kind: 'visit'; at: string; visit: CardVisit }
  | { kind: 'share'; at: string; share: PunchShare };

/** A card's visits and the punches shared from it and to it, the newest first. */
export function historyWith(
  visits: readonly CardVisit[],
  shares: readonly PunchShare[],
): HistoryEntry[] {
  return [
    ...shares.map((share) => ({ kind: 'share' as const, at: share.at, share })),
    ...visits.map((visit) => ({ kind: 'visit' as const, at: visit.at, visit })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** One share in a card's history: "2 punches from Hira", or "Shared 2 punches with Hira". */
export function shareWords(share: PunchShare): {
  title: string;
  count: string;
  /** Said under it when the order was undone. */
  undone: string | null;
  /** All of them came back, so the line no longer counts. */
  struck: boolean;
} {
  const who = share.person?.name ?? 'a friend';
  const given = share.way === 'given';
  const some = share.takenBack > 0 && share.takenBack < share.punches;
  return {
    title: given
      ? `Shared ${punchesText(share.punches)} with ${who}`
      : `${punchesText(share.punches)} from ${who}`,
    count: given ? `−${share.punches}` : `+${share.punches}`,
    undone:
      share.takenBack === 0
        ? null
        : some
          ? `${share.takenBack} taken back, the order was undone`
          : 'Taken back, the order was undone',
    struck: share.takenBack >= share.punches,
  };
}
