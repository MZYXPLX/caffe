// What a code in front of a camera is, told on the phone from its form alone, so that a code goes only to who
// it is for: a punch card's code never goes to the door of an event, and a ticket never to the counter.
import { TICKET_PREFIX } from '../data/types/door';

/** The code of a punch card, as the counter reads it: `caffe1:<device>:<six digits>`. */
const PUNCH_CARD = /^caffe1:/i;
/** Longer than any ticket, or with a space in it: something else that happens to begin the same. */
const TICKET = /^\S{1,100}$/;

export type CodeForm = 'ticket' | 'punchCard' | 'other';

export function codeForm(payload: string): CodeForm {
  if (PUNCH_CARD.test(payload)) return 'punchCard';
  return payload.startsWith(TICKET_PREFIX) && TICKET.test(payload) ? 'ticket' : 'other';
}

/** A code that was out of sight this long counts as shown again. */
export const OUT_OF_SIGHT_MS = 2000;

/**
 * For a camera that stays on: it reads the same code many times a second. Answers true for a code the first
 * time, and false for as long as the same one stays in front of it.
 */
export function onceInFront(): (payload: string, now?: number) => boolean {
  let last: { payload: string; seen: number } | null = null;
  return (payload, now = performance.now()) => {
    const again = last?.payload === payload && now - last.seen < OUT_OF_SIGHT_MS;
    last = { payload, seen: now };
    return !again;
  };
}
