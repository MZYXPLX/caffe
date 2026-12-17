// What the counter says when it scans someone while an event is on at the café (17.2 to 17.4):
// who is in, whether this scan checks them in, and what the order adds. The data decides the kind
// (listed, walk-in, full, approval only, already in); this only words it.
import type { EventPerk, EventRequest, EventScanView } from '../data/types';
import { eventHours, timeOfDay } from './map/cafes';
import { punchCount, shortName, xpPreview } from './staffCopy';
import type { CardState } from './staffVisits';

export type { EventRequest, EventScanView };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Margin Notes is on now" and "9 of 14 going checked in · 2 walk-ins". */
export function eventHeader(event: EventScanView): { title: string; line: string } {
  return {
    title: `${event.community.name} is on now`,
    line: `${event.checkedIn} of ${event.going} going checked in · ${plural(event.walkIns, 'walk-in', 'walk-ins')}`,
  };
}

/** Under the customer's name: where they stand with the event, then their card. */
export function eventCustomerLine(event: EventScanView, card: CardState): string {
  const cardPart = `${card.brandName} card ${card.punches} of ${card.slots}`;
  switch (event.kind) {
    case 'listed':
      return `Going · ${cardPart}`;
    case 'walkIn':
      return `Walk-in · ${plural(event.placesLeft, 'place', 'places')} left`;
    case 'already':
      return `Checked in · ${cardPart}`;
    default:
      return `Not on the list · ${cardPart}`;
  }
}

/** Why this scan is a normal visit, in place of a check-in. Null when it checks them in. */
export function eventNote(event: EventScanView): { lead: string; rest: string } | null {
  switch (event.kind) {
    case 'full':
      return { lead: 'Event is full.', rest: 'Add their drinks as a normal visit.' };
    case 'approvalOnly':
      return {
        lead: 'This event needs approval.',
        rest: 'Walk-ins are not checked in. Add their drinks as a normal visit.',
      };
    case 'already':
      return {
        lead: 'Already checked in.',
        rest: 'These drinks are a normal visit, with no second check-in.',
      };
    default:
      return null;
  }
}

/** Punches the order adds: twice the drinks with a double punch, at a check-in only. */
export const eventPunches = (event: EventScanView, drinks: number): number =>
  event.checksIn && event.perk === 'double_punch' ? drinks * 2 : drinks;

const NO_EVENT_XP: Record<NonNullable<EventScanView['noXp']>, string> = {
  organiser: 'no event XP for an organiser',
  staff: 'no event XP for staff here',
  daily_limit: '2 events a day count for XP',
};

export type EventSummary = { lead: string; punches: string; xp: string };

/** What the main button will do, in three lines (17.2): check-in, punches, XP. */
export function eventSummary(
  event: EventScanView,
  customerName: string,
  drinks: number,
  xpDrinksLeft: number,
  firstVisit: boolean,
): EventSummary {
  const who = shortName(customerName);
  const punches = eventPunches(event, drinks);
  const drinkXp = xpPreview(drinks, xpDrinksLeft, firstVisit).total;
  const xp = drinkXp + (event.checksIn ? event.xp : 0);
  const why = event.checksIn && event.noXp ? ` · ${NO_EVENT_XP[event.noXp]}` : '';
  return {
    lead: event.checksIn
      ? `Checks ${who} in to ${event.community.name}.`
      : `A normal visit. ${who[0]!.toUpperCase()}${who.slice(1)} is not checked in to the event.`,
    punches:
      punches === 0
        ? 'No punches'
        : `${punchCount(punches)}${punches > drinks ? ' (double punch)' : ''}`,
    xp: xp > 0 ? `+${xp} XP${why}` : `No XP${why}`,
  };
}

/** The main button: "Check in, add 2 punches", or "Add 1 punch" for a normal visit. */
export function eventAddLabel(event: EventScanView, drinks: number): string {
  return event.checksIn
    ? `Check in, add ${punchCount(eventPunches(event, drinks))}`
    : `Add ${punchCount(drinks)}`;
}

/** Said on the scanner after a check-in without a drink (17.2). */
export function checkedInNotice(customerName: string, communityName: string): string {
  const who = shortName(customerName);
  return `${who[0]!.toUpperCase()}${who.slice(1)} is checked in to ${communityName}.`;
}

// ---------------------------------------------------------------------------------------------
// An event request on the counter phone (17.1), the same as the owner's own (14.3).

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const minutesOf = (date: Date) => date.getHours() * 60 + date.getMinutes();
const dayOf = (date: Date) =>
  `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;

/** "Thu 29 Oct · 9 to 11 pm". */
export function requestWhen(startsAt: string, endsAt: string): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  return `${dayOf(start)} · ${eventHours({ starts: minutesOf(start), ends: minutesOf(end) })}`;
}

/** "Answer by Sat 24 Oct, 6 pm, or the request lapses." */
export function answerByLine(answerBy: string): string {
  const by = new Date(answerBy);
  return `Answer by ${dayOf(by)}, ${timeOfDay(minutesOf(by))}, or the request lapses.`;
}

const AUDIENCE: Record<EventRequest['audience'], string> = {
  open: 'open to all',
  women: 'women only, by approval',
  adults: '18 and over, by approval',
};

/** "Up to 20 people · open to all". */
export const requestSizeLine = ({ capacity, audience }: EventRequest) =>
  `Up to ${capacity} people · ${AUDIENCE[audience]}`;

/** "Book circle · 11 past events at partner cafés". */
export function requestCommunityLine({ community }: EventRequest): string {
  const past = community.pastEvents;
  return `${community.kind} · ${past === 0 ? 'no past events yet' : `${plural(past, 'past event', 'past events')} at partner cafés`}`;
}

/** Under the perk choice: what it does for those who come. */
export const perkHelp = (perk: EventPerk, brandName: string) =>
  perk === 'double_punch'
    ? `Each drink ordered at the event adds 2 punches to the ${brandName} card.`
    : 'Drinks at the event add punches as usual.';

/** Already answered, on the owner's own phone or here: who and when. */
export function answeredLine(answered: { by: string; at: string; accepted: boolean }): string {
  const at = new Date(answered.at);
  return `${answered.by} ${answered.accepted ? 'accepted' : 'declined'} this on ${dayOf(at)}, ${timeOfDay(minutesOf(at))}.`;
}

/** Reasons to decline, for the organiser (14.3 asks for one). */
export const DECLINE_REASONS = [
  'We are fully booked then',
  'We are closed then',
  'The space does not suit this event',
] as const;

/** Said on the scanner once the request is answered. */
export const answeredNotice = (accepted: boolean, communityName: string) =>
  accepted
    ? `Event accepted. ${communityName} has been told.`
    : `Event declined. ${communityName} has been told.`;
