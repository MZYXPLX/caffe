// Whether two people are in a hangout together, which opens a page set to "Only people in your
// hangouts" (contract, "Who may open whose page"). On its own, so that pages and hangouts can both
// ask it.
import { DAY_MS } from '../time';
import type { SimHangout, World } from '../types';

export const endOf = (h: SimHangout) => Date.parse(h.startsAt) + DAY_MS;

/** Both are in it until 24 hours after the start, or one asked the other and waits. */
export const together = (world: World, a: string, b: string, now: number): boolean =>
  world.hangouts.hangouts.some((h) => {
    if (h.cancelledAt || now >= endOf(h)) return false;
    const isIn = (id: string) => h.by === id || h.guests.includes(id);
    const asked = (one: string, other: string) => h.by === one && h.waiting.includes(other);
    return (isIn(a) && isIn(b)) || (now < Date.parse(h.startsAt) && (asked(a, b) || asked(b, a)));
  });
