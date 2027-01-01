// An event request on the counter phone (17.1), the same as the owner's own (14.3).
import type { EventPerk, EventRequest } from '../data/types';
import { shortDay } from './dates';
import { lahore } from './lahore';
import { eventHours, timeOfDay } from './map/cafes';

export type { EventRequest };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const minutesOf = (date: Date) => lahore(date).hour * 60 + lahore(date).minute;

/** "Thu 29 Oct · 9 to 11 pm". */
export function requestWhen(startsAt: string, endsAt: string): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  return `${shortDay(start)} · ${eventHours({ starts: minutesOf(start), ends: minutesOf(end) })}`;
}

/** "Answer by Sat 24 Oct, 6 pm, or the request lapses." */
export function answerByLine(answerBy: string): string {
  const by = new Date(answerBy);
  return `Answer by ${shortDay(by)}, ${timeOfDay(minutesOf(by))}, or the request lapses.`;
}

const AUDIENCE: Record<EventRequest['audience'], string> = {
  open: 'open to all',
  women: 'women only',
};

/** "Up to 20 people · open to all". */
export const requestSizeLine = ({ capacity, audience, approval }: EventRequest) =>
  `Up to ${capacity} people · ${AUDIENCE[audience]}${approval ? ', by approval' : ''}`;

/** "Book circle · 11 past events". */
export function requestCommunityLine({ community }: EventRequest): string {
  const past = community.pastEvents;
  return `${community.kind} · ${past === 0 ? 'no past events yet' : plural(past, 'past event', 'past events')}`;
}

/** Under the perk choice: what it does for those who come. The first 3 of each guest, and no more. */
export const perkHelp = (perk: EventPerk) =>
  perk === 'double_punch'
    ? "Each guest's first 3 drinks at the event get 2 punches."
    : 'Drinks at the event add punches as usual.';

/** Already answered, on the owner's own phone or here: who and when. */
export function answeredLine(answered: { by: string; at: string; accepted: boolean }): string {
  const at = new Date(answered.at);
  return `${answered.by} ${answered.accepted ? 'accepted' : 'declined'} this on ${shortDay(at)}, ${timeOfDay(minutesOf(at))}.`;
}

/** Reasons to decline, for the organiser (14.3 asks for one). */
export const DECLINE_REASONS = [
  'We are fully booked then',
  'We are closed then',
  'The space does not suit this event',
] as const;

/** Said on the scanner once the request is answered. */
export const answeredNotice = (accepted: boolean, communityName: string, pushes = true) =>
  !pushes
    ? `Event ${accepted ? 'accepted' : 'declined'}.`
    : accepted
      ? `Event accepted. ${communityName} has been told.`
      : `Event declined. ${communityName} has been told.`;
