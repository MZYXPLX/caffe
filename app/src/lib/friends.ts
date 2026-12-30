// Friends and shared punches: what a scanned text is, the words of a share, and the way a card's
// history reads with them (D128).
import type {
  CardVisit,
  PunchShare,
  ShareAfter,
  ShareMade,
  ShareOptions,
  ShareOrder,
  ShareRefusal,
  ShareWish,
} from '../data';
import { clock, dayMonth, daysBetween } from './dates';
import { rewardName } from './wallet';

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

/** "today, 5:14 pm", "tomorrow, 5:14 pm", "yesterday, 5:14 pm" or "24 Dec, 5:14 pm" (10.8). */
export function dayAndTime(at: string, now: Date): string {
  const when = new Date(at);
  const near = ['yesterday', 'today', 'tomorrow'][daysBetween(now, when) + 1];
  return `${near ?? dayMonth(when)}, ${clock(when)}`;
}

/** What an order has to give, and until when, each on its line (10.8). */
export function orderLines(order: ShareOrder, now: Date): string {
  const them = order.canShare === 1 ? 'it' : 'them';
  return `${punchesText(order.canShare)} from ${dayAndTime(order.at, now)}.\nShare ${them} until ${dayAndTime(order.until, now)}.`;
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

/** The payer's card while nobody is chosen, from what giving one punch would leave of it. */
export function cardNow(after: readonly ShareAfter[]): ShareAfter['card'] | null {
  const one = after[0];
  if (!one) return null;
  // Where the first punch already opens a full card, the running one is at 0.
  return { slots: one.card.slots, punches: one.loses.length > 0 ? 0 : one.card.punches + 1 };
}

/** "Your free drink at Grove Coffee goes away.", in the café's words where they start with how many. */
export function goesAwayText(loses: ShareAfter['loses'], cafe: string): string {
  const names = loses.map((one) => rewardName(one.rewardText.replace(/^an? /i, '1 ')));
  const [name = 'reward'] = names;
  if (loses.length === 1) return `Your ${name} at ${cafe} goes away.`;
  const same = !/\d| of /.test(name) && names.every((other) => other === name);
  return `Your ${loses.length} ${same ? name : 'reward'}s at ${cafe} go away.`;
}

/** The one button of 10.8 and 10.9. It never leaves out that a reward goes. */
export function shareLabel(chosen: number, loses: number, canShare: number): string {
  if (chosen === 0) return canShare === 1 ? 'Share 1 punch' : 'Share punches';
  const share = `Share ${punchesText(chosen)}`;
  if (loses === 0) return share;
  return `${share} and lose ${loses === 1 ? 'the reward' : `${loses} rewards`}`;
}

/** So many names still make a headline. */
const NAMES_IN_TITLE = 3;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Who got what, and where (10.10). Somebody who left or was blocked in that second is "a friend". */
export function sharedWords(
  shares: readonly ShareMade[],
  cafe: string,
): { title: string; where: string; told: string } {
  const names = shares.map((share) => share.person?.name ?? 'a friend');
  const first = shares[0]?.punches ?? 0;
  if (shares.length === 1) {
    const who = shares[0]!.person?.name ?? 'Your friend';
    return {
      title: `${who} has your ${first === 1 ? 'punch' : punchesText(first)}`,
      where: `${punchesText(first)} at ${cafe}`,
      told: `${who} gets a notification.`,
    };
  }
  const named = shares.length <= NAMES_IN_TITLE;
  const same = named && shares.every((share) => share.punches === first);
  const each = namesText(shares.map((share, i) => `${share.punches} for ${names[i]}`));
  return {
    title: `${named ? capital(namesText(names)) : `${shares.length} friends`} have your punches`,
    where: `${same ? `${punchesText(first)} each` : each} at ${cafe}`,
    told: 'They get a notification.',
  };
}

/** Why an order cannot be shared (any more). `late`: its 24 hours are over. */
export function closedWords(
  order: Pick<ShareOptions, 'shared' | 'shares'>,
  late: boolean,
  refused?: ShareRefusal,
): { title: string; line: string } {
  if (order.shared > 0 || order.shares.length > 0) {
    const got = order.shares.map(
      (share) => `${share.person?.name ?? 'a friend'} got ${punchesText(share.punches)}`,
    );
    const who = got.length > 0 ? `${capital(namesText(got))}. ` : '';
    return { title: 'You shared this order', line: `${who}Each order can be shared once.` };
  }
  if (refused === 'undone') {
    return {
      title: 'The barista undid this order',
      line: 'Its punches are gone, so there is nothing to share.',
    };
  }
  if (late) {
    return {
      title: 'It is too late to share this order',
      line: 'You can share the punches of an order for 24 hours.',
    };
  }
  return {
    title: 'This order cannot be shared',
    line: 'The barista undid it, or its punches are in a reward you used.',
  };
}

const NOT_NOW = 'Somebody you chose cannot get these punches now. Choose again.';
const REFUSED: Record<ShareRefusal, string> = {
  not_found: 'This order is not yours to share.',
  undone: 'The barista undid this order, so there is nothing to share.',
  changed: 'Your card changed just now. See how it is after, then share again.',
  too_late: 'The 24 hours to share these punches are over.',
  already_shared: 'You already shared this order. Each order can be shared once.',
  not_enough: 'Fewer punches are left to share than you chose. Choose again.',
  // One answer for a friend who left, a block and somebody who works there: it never says which.
  not_friends: NOT_NOW,
  cannot_receive: NOT_NOW,
  signed_out: 'You are signed out. Sign in, then share again.',
  refused: 'Could not share. Choose again.',
};
export const refusedText = (reason: ShareRefusal): string => REFUSED[reason];
/** No answer came: it may have been shared, and trying again does not share it twice. */
export const SHARE_NOT_KNOWN =
  'We could not tell if this was shared. Try again: it is never shared twice.';
export const SHARE_OFFLINE = 'No internet. You can share when you are back online.';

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
