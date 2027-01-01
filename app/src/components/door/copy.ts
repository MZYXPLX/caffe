// What the host's scanner and list say (11.3 to 11.8, 13.7, 13.18).
import type { Door, DoorCount, OrganiserEvent, ScanAnswer } from '../../data';
import { DOOR_BEFORE_MS } from '../../data/types/door';
import { clock, daysBetween, shortDay } from '../../lib/dates';

/** Marks by hand can be set and taken back this long after the end. */
export const MARKS_FOR_MS = 24 * 3_600_000;

type Times = Pick<OrganiserEvent, 'startsAt' | 'endsAt'>;
export const doorTimes = (event: Times) => ({
  opens: Date.parse(event.startsAt) - DOOR_BEFORE_MS,
  ends: Date.parse(event.endsAt),
  marksUntil: Date.parse(event.endsAt) + MARKS_FOR_MS,
});

/** "11 pm" on the day itself, "tomorrow, 11 pm", "Thu 17 Dec, 1 am". */
export function untilWhen(at: string | number, now: number): string {
  const until = new Date(at);
  const days = daysBetween(new Date(now), until);
  if (days <= 0) return clock(until);
  return `${days === 1 ? 'tomorrow' : shortDay(until)}, ${clock(until)}`;
}

export const hereText = ({ here, guests }: DoorCount) => `${here} of ${guests} here`;
export const cameText = ({ here, guests }: DoorCount) => `${here} of ${guests} came`;

/** "Scanning opens at 8:30 pm", with the day where it is not today. */
export function opensText(at: number, now: number): string {
  const opens = new Date(at);
  const days = daysBetween(new Date(now), opens);
  const day = days <= 0 ? '' : days === 1 ? 'tomorrow ' : `on ${shortDay(opens)} `;
  return `Scanning opens ${day}at ${clock(opens)}`;
}

export const NOTHING_CHECKED = "Tickets can't be checked right now.";
export const BY_HAND_LATER = 'You can mark people by hand later.';
export const PAYMENT_OPEN = 'Payment not confirmed';
/** Somebody the host and they do not see each other: nothing more is said. */
export const GUEST = 'Guest with a ticket';
export const CANCELLED = 'This event was cancelled';
export const OVER = 'This event is over';

type InWords = { title: string; line?: string };

/** The words of an answer, the first ones large. Null for what is not said on the card. */
export function answerWords(answer: ScanAnswer, opensAt: number): InWords | null {
  switch (answer.kind) {
    case 'in':
      return { title: `${answer.guest?.name ?? GUEST} is in` };
    case 'used':
      return { title: `Already used\n${clock(new Date(answer.at))}` };
    case 'otherEvent':
      return { title: 'This ticket is for another event' };
    case 'gaveUp':
      return { title: 'This guest gave up their place' };
    case 'outOfDate':
      return { title: 'This code is out of date.', line: 'Ask them to open the ticket again.' };
    case 'punchCard':
      return { title: "That's their punch card.", line: 'Ask for the event ticket.' };
    case 'closed':
      return answer.why === 'notYet' ? { title: opensText(opensAt, opensAt) } : null;
    case 'offline':
      return null;
  }
}

export const NO_CONNECTION_SPOKEN = `No connection. ${NOTHING_CHECKED} ${BY_HAND_LATER}`;

/** An answer read out loud: with how many are here after a good one. */
export function spokenAnswer(answer: ScanAnswer, opensAt: number): string {
  if (answer.kind === 'offline') return NO_CONNECTION_SPOKEN;
  const words = answerWords(answer, opensAt);
  if (!words) return '';
  const parts = [words.title.replace('\n', ', '), words.line];
  if (answer.kind === 'in') parts.push(answer.payment ? PAYMENT_OPEN : '', hereText(answer));
  return parts
    .filter(Boolean)
    .map((part) => part!.replace(/\.$/, ''))
    .join('. ');
}

/** The line under a name in the list: "Scanned at 8:34 pm". */
export function guestLine({ how, at }: Pick<Door['people'][number], 'how' | 'at'>): string {
  if (how === 'hand') return 'Marked by hand';
  if (how === 'scan') return at ? `Scanned at ${clock(new Date(at))}` : 'Scanned';
  return 'Not scanned';
}
