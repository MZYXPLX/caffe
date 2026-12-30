// What pages, check-ins and hangouts all ask about a hangout: which there are, how each stands, and
// whether two people are in one together, which opens a page set to "Only people in your hangouts"
// (contract, "Who may open whose page"). On its own, so that each of them can ask it.
import { DAY_MS, HOUR_MS } from '../time';
import type { SimHangout, SimRegular, World } from '../types';
import type { HangoutStatus } from '../../types/hangouts';
import { isVerified, verificationOf } from './verification';

/** One that is on now lasts this long, and the check-in with it. */
export const NOW_MS = 2 * HOUR_MS;

/** When its chat closes, and a planned one is over. */
export const endOf = (h: SimHangout) => Date.parse(h.startsAt) + DAY_MS;

export function statusOf(h: SimHangout, now: number): HangoutStatus {
  if (h.cancelledAt) return 'cancelled';
  if (now < Date.parse(h.startsAt)) return 'coming';
  return now < (h.now ? Date.parse(h.now.until) : endOf(h)) ? 'on' : 'over';
}
/** Still to come, or on now at a café: people can ask, and are answered. */
export const isOpen = (h: SimHangout, now: number): boolean =>
  statusOf(h, now) === (h.now ? 'on' : 'coming');
export const isOnNow = (h: SimHangout, now: number): boolean => h.now !== null && isOpen(h, now);

/** The invented one that began `turn` times two hours after the first. */
function turnOf({ id, cafeId, from, ...rest }: SimRegular, turn: number): SimHangout {
  const start = from + turn * NOW_MS;
  const iso = (ms: number) => new Date(ms).toISOString();
  return {
    ...rest,
    id: `${id}.${turn}`,
    startsAt: iso(start),
    now: { checkInId: '', until: iso(start + NOW_MS) },
    place: { kind: 'cafe', cafeId },
    chatId: `chat-${id}.${turn}`,
    cancelledAt: null,
    waiting: [],
    declined: [],
  };
}

export function hangoutById(world: World, id: string): SimHangout | undefined {
  const { hangouts, regulars } = world.hangouts;
  const kept = hangouts.find((h) => h.id === id);
  if (kept) return kept;
  const [, name, turn] = /^(.+)\.(\d+)$/.exec(id) ?? [];
  const regular = regulars.find((r) => r.id === name);
  return regular && turnOf(regular, Number(turn));
}

/** The id an invented one has at this moment. */
export const nowId = (world: World, name: string, now: number): string => {
  const from = world.hangouts.regulars.find((r) => r.id === name)?.from ?? 0;
  return `${name}.${Math.floor((now - from) / NOW_MS)}`;
};

/** Every hangout there is, with the invented ones that are on. */
export function allHangouts(world: World, now: number): SimHangout[] {
  const { hangouts, regulars } = world.hangouts;
  const known = new Set(hangouts.map((h) => h.id));
  const others = regulars.flatMap((r) => {
    const id = nowId(world, r.id, now);
    return known.has(id) ? [] : (hangoutById(world, id) ?? []);
  });
  return [...hangouts, ...others];
}

/** Their own that is on now: one at a time. */
export const ownNowOf = (world: World, id: string, now: number): SimHangout | undefined =>
  allHangouts(world, now).find((h) => h.by === id && isOnNow(h, now));

export const isWoman = (world: World, id: string): boolean =>
  isVerified(world.verification, id) && verificationOf(world.verification, id).saysWoman === true;

/** Both are in it until 24 hours after the start, or one asked the other and waits. */
export const together = (world: World, a: string, b: string, now: number): boolean =>
  world.hangouts.hangouts.some((h) => {
    if (h.cancelledAt || now >= endOf(h)) return false;
    const isIn = (id: string) => h.by === id || h.guests.includes(id);
    const asked = (one: string, other: string) => h.by === one && h.waiting.includes(other);
    return (isIn(a) && isIn(b)) || (isOpen(h, now) && (asked(a, b) || asked(b, a)));
  });
