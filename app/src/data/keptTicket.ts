// The last ticket to each event, kept on the phone (11.1): without internet it shows as saved. It is gone
// when the person signs out (lib/savedReads), when the place is, once they are in and once the event is
// over. It says nothing of what they paid.
import { readSaved, removeSaved, savedRound, writeSaved } from '../lib/savedReads';
import type { Ticket } from './types/door';

type Ready = Extract<Ticket, { state: 'ready' }>;
type Kept = Record<string, Ready>;

/** So many events at most: the ones that are over first, then the last to start. */
const MOST = 5;

const all = async (who: string): Promise<Kept> =>
  (await readSaved<Kept>('tickets', who).catch(() => null))?.data ?? {};

/** One change after the other: two at once would each write over what the other kept. */
let turn: Promise<unknown> = Promise.resolve();
function change(who: string, how: (kept: Kept) => Kept | null): Promise<void> {
  const round = savedRound();
  const done = turn.then(async () => {
    const next = how(await all(who));
    // Signed out meanwhile: nothing of theirs is written any more.
    if (!next || round !== savedRound()) return;
    await (Object.keys(next).length ? writeSaved('tickets', who, next) : removeSaved('tickets'));
  });
  turn = done.catch(() => {});
  return done;
}

export const keepTicket = (who: string, ticket: Ready, now: number): Promise<void> =>
  change(who, (kept) => {
    const event = { ...ticket.event, price: null, payment: null };
    const others = Object.values(kept)
      .filter((t) => t.event.id !== event.id && Date.parse(t.event.endsAt) > now)
      .sort((a, b) => Date.parse(a.event.startsAt) - Date.parse(b.event.startsAt))
      .slice(0, MOST - 1);
    return Object.fromEntries([{ ...ticket, event }, ...others].map((t) => [t.event.id, t]));
  });

export const forgetTicket = (who: string, eventId: string): Promise<void> =>
  change(who, (kept) => {
    if (!(eventId in kept)) return null;
    const { [eventId]: _, ...rest } = kept;
    return rest;
  });

/** The ticket kept for this person, as saved; null for none, and for an event that is over. */
export async function keptTicket(who: string, eventId: string, now: number): Promise<Ready | null> {
  const kept = (await all(who))[eventId];
  if (!kept) return null;
  if (Date.parse(kept.event.endsAt) > now) return { ...kept, saved: true };
  void forgetTicket(who, eventId).catch(() => {});
  return null;
}
