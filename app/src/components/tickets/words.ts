// What a ticket says beside its code (11.1, 11.2), and why there is none.
import type { EventCard, EventPage, LockedEvent, TicketRefusal } from '../../data';
import { clock, dayMonth, daysBetween, shortDay } from '../../lib/dates';
import { lahore } from '../../lib/lahore';
import { wholeParts } from '../../lib/wholeParts';
import { calledOffBy, timeRange } from '../communities/format';

type When = Pick<EventCard, 'startsAt' | 'endsAt'>;

/** "Tonight, 9 to 11 pm", "Tomorrow, 7 to 9 pm", "Sat 31 Oct, 6 to 8 am". */
export function ticketDay(event: When, now: Date): string {
  const start = new Date(event.startsAt);
  const days = daysBetween(now, start);
  const day =
    // After midnight it is still the evening it began on.
    days <= 0
      ? lahore(start).hour >= 17
        ? 'Tonight'
        : 'Today'
      : days === 1
        ? 'Tomorrow'
        : shortDay(start);
  return `${day}, ${timeRange(start, new Date(event.endsAt))}`;
}

/** "Tonight, 9 to 11 pm, at Juniper". */
export const ticketWhen = (event: When & Pick<EventCard, 'cafe'>, now: Date): string =>
  `${ticketDay(event, now)}, at ${event.cafe.shortName}`;

/** "October read, open discussion, until 11 pm". */
export const untilLine = (event: When & Pick<EventCard, 'title'>): string =>
  `${event.title}, until ${clock(new Date(event.endsAt))}`;

/** "1 minute 42 seconds": the time left, as it is read out. */
export function spokenTime(seconds: number): string {
  const left = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(left / 60);
  const rest = left % 60;
  const part = (n: number, word: string) => (n > 0 ? `${n} ${word}${n === 1 ? '' : 's'}` : null);
  return [part(minutes, 'minute'), part(rest, 'second')].filter(Boolean).join(' ') || '0 seconds';
}

/** Why there is no ticket to show, and where its one button leads. */
export type NoTicket = {
  title: string;
  note?: string;
  button: { label: string; to: 'event' | 'payment' | 'manage' };
};

const SEE_EVENT = { label: 'See the event', to: 'event' } as const;

/**
 * Where the person stands, for somebody without a ticket. The event's page knows best; what the server
 * refused with (`why`) counts where that page has not caught up yet.
 */
export function noTicket(page: EventPage | LockedEvent, why: TicketRefusal): NoTicket {
  const said = saysNoTicket(page, why);
  // "1 hour" and "31 Dec" stay on one line.
  return { ...said, note: said.note && wholeParts(said.note, 0) };
}

function saysNoTicket(page: EventPage | LockedEvent, why: TicketRefusal): NoTicket {
  if (page.locked) {
    return {
      title: "You can't open a ticket yet",
      note: 'Verify it is you first. The event page has the way to do it.',
      button: SEE_EVENT,
    };
  }
  if (page.cancelled || page.phase === 'cancelled' || why === 'cancelled') {
    const by = page.cancelled;
    return {
      title: 'This event is cancelled',
      note: `${by ? `${calledOffBy(by.by)} cancelled it on ${dayMonth(new Date(by.at))}. ` : ''}You don't have to do anything.`,
      button: SEE_EVENT,
    };
  }
  if (page.phase === 'over' || why === 'over') {
    return {
      title: 'This event is over',
      note: page.wasThere ? 'You were there.' : undefined,
      button: SEE_EVENT,
    };
  }
  if (page.organiser) {
    return {
      title: 'You host this event',
      note: "Hosts don't need a ticket.",
      button: { label: 'Manage this event', to: 'manage' },
    };
  }
  switch (page.button?.kind) {
    case 'pay':
      return {
        title: 'Your place is held',
        note: 'Your ticket opens once you have paid and the host has confirmed it.',
        button: { label: 'Pay for your place', to: 'payment' },
      };
    case 'paymentSent':
      return {
        title: "Your payment isn't confirmed yet",
        note: 'Your ticket opens once the host has confirmed it, or 1 hour before the start.',
        button: { label: 'See your payment', to: 'payment' },
      };
    case 'onWaitlist':
      return {
        title: "You're on the waitlist",
        note: 'Your ticket opens as soon as you have a place.',
        button: SEE_EVENT,
      };
    case 'requestSent':
      return {
        title: 'The organisers have not answered yet',
        note: 'Your ticket opens as soon as you have a place.',
        button: SEE_EVENT,
      };
    default:
      return { title: 'You have no place at this event', button: SEE_EVENT };
  }
}
