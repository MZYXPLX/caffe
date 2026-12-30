// How the community screens write events (CLAUDE.md "Formats"), and how an event page's state
// becomes the shared event button (board 3.7, 12.7).
import { failedText } from '../../lib/connection';
import type { EventCard, EventPage, ManagedNeed } from '../../data';
import { clock, dayMonth, daysBetween, longDay } from '../../lib/dates';
import { ENOUGH_FOR_TODAY } from '../../lib/dayLimit';
import { EVENT_TICKETS } from '../../lib/eventTickets';
import { LEADERBOARD_SHOWN } from '../../lib/firstVersion';
import { rupees } from '../../lib/rupees';
import type { EventButtonState } from '../ui/EventButton';

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "9 to 11 pm", or "11 am to 1 pm" across noon. */
export function timeRange(start: Date, end: Date): string {
  const from = clock(start);
  const to = clock(end);
  const sameHalf = from.slice(-2) === to.slice(-2);
  return `${sameHalf ? from.slice(0, -3) : from} to ${to}`;
}

type HasDay = Pick<EventCard, 'startsAt' | 'dayOnly'>;

/** "today", "tomorrow", "Sat 31 Oct": the day of an event whose time is not known here. */
function dayText(start: Date, now: Date): string {
  const days = daysBetween(now, start);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `${SHORT_DAYS[start.getDay()]} ${dayMonth(start)}`;
}
const capital = (text: string) => `${text[0]!.toUpperCase()}${text.slice(1)}`;

/** "Tonight 9 pm", "Tomorrow 7 pm", "Tue 7 pm" this week, "Sat 31 Oct" later. */
export function shortWhen(start: Date, now: Date, dayOnly = false): string {
  if (dayOnly) return capital(dayText(start, now));
  const days = daysBetween(now, start);
  if (days === 0) return `${start.getHours() >= 17 ? 'Tonight' : 'Today'} ${clock(start)}`;
  if (days === 1) return `Tomorrow ${clock(start)}`;
  if (days > 1 && days < 7) return `${SHORT_DAYS[start.getDay()]} ${clock(start)}`;
  return `${SHORT_DAYS[start.getDay()]} ${dayMonth(start)}`;
}

/** "Next: tonight, 9 pm", "Next: Sat 31 Oct" (12.1). */
export function nextLine(start: Date, now: Date, dayOnly = false): string {
  if (dayOnly) return `Next: ${dayText(start, now)}`;
  const days = daysBetween(now, start);
  if (days === 0) return `Next: ${start.getHours() >= 17 ? 'tonight' : 'today'}, ${clock(start)}`;
  if (days === 1) return `Next: tomorrow, ${clock(start)}`;
  return `Next: ${SHORT_DAYS[start.getDay()]} ${dayMonth(start)}`;
}

/** Whether someone waits in a community you organise: the line is then in the caution colour. */
export const needsYou = (need: ManagedNeed | undefined): boolean => need !== undefined;

/** The one thing a Managed by you row says (12.15): who waits, then the next event. */
export function managedLine(need: ManagedNeed | undefined, next: HasDay | null, now: Date): string {
  if (need?.kind === 'people') {
    return `${need.count} ${need.count === 1 ? 'person' : 'people'} waiting for your answer`;
  }
  if (need) return `${need.cafe} has not answered yet`;
  if (!next) return 'No event planned';
  const start = new Date(next.startsAt);
  if (next.dayOnly) return `Next event: ${dayText(start, now)}`;
  const days = daysBetween(now, start);
  const day =
    days === 0
      ? start.getHours() >= 17
        ? 'tonight'
        : 'today'
      : days === 1
        ? 'tomorrow'
        : `${SHORT_DAYS[start.getDay()]} ${dayMonth(start)}`;
  return `Next event: ${day}, ${clock(start)}`;
}

/**
 * "Thu 29 Oct · 9 to 11 pm" on cards; "Thursday 29 Oct · 9 to 11 pm" on the event page. Only the day
 * where the time is not known.
 */
export function whenLine(event: HasDay & Pick<EventCard, 'endsAt'>, long = false): string {
  const start = new Date(event.startsAt);
  const day = long ? longDay(start) : `${SHORT_DAYS[start.getDay()]} ${dayMonth(start)}`;
  if (event.dayOnly) return day;
  return `${day} · ${timeRange(start, new Date(event.endsAt))}`;
}

/**
 * What the "This week" row says on its right (12.1), and in which colour. Null: how many go, which a
 * kept copy cannot say (data/copies.ts).
 */
export function weekStatus(event: EventCard): { text: string | null; caution: boolean } {
  switch (event.mine.status) {
    case 'waitlist':
      return { text: 'Waitlist', caution: true };
    case 'pending':
      return { text: 'Requested', caution: true };
    case 'held':
      return { text: 'Place held', caution: true };
    case 'going':
      if (event.verification) return { text: 'Going', caution: false };
      if (event.going === null) return { text: null, caution: false };
      return { text: `${event.going} of ${event.capacity}`, caution: false };
    default:
      if (event.verification) return { text: 'Verify to see where', caution: false };
      return { text: event.going === null ? null : `${event.going} going`, caution: false };
  }
}

/**
 * "14 of 20 going · open to all", and the other lines of 12.6, 12.7, 12.12 and 12.13. Null when it is
 * over and nobody was counted: the server says 0 of an event where nobody at the door did. Without
 * `waitlist` a full event is only full.
 */
export function placesLine(page: EventPage, waitlist = true): string | null {
  if (page.phase === 'over' && !page.attended) return null;
  if (page.phase === 'over')
    return `${page.attended} ${page.attended === 1 ? 'person' : 'people'} came`;
  const women = page.audience === 'women' ? 'women only' : null;
  if (page.phase === 'now') {
    const room = page.placesLeft === 0 ? 'full' : page.walkInOpen ? 'walk-ins welcome' : null;
    return [`${page.going} going`, women, room].filter(Boolean).join(' · ');
  }
  const approval = page.approval ? 'approval needed' : null;
  const who =
    page.placesLeft === 0 && !approval
      ? [women, waitlist ? 'waitlist open' : 'full'].filter(Boolean).join(', ')
      : [women, approval].filter(Boolean).join(', ') || 'open to all';
  return `${page.going} of ${page.capacity} going · ${who}`;
}

/** "Zara or Omar"; "Zara, Omar or Sana". */
export function orList(names: string[]): string {
  if (names.length <= 1) return names[0] ?? 'The organisers';
  return `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`;
}

/** What a refused Going, Cancel, Join or Leave says, by the server's reason. */
export function refusedText(reason: string): string {
  switch (reason) {
    case 'full':
      return 'This event is full.';
    case 'started':
      return 'This event has started.';
    case 'not_open':
      return 'This event is not open any more.';
    case 'not_found':
      return "This event isn't available to you.";
    case 'declined':
      return 'The organisers could not give you a place.';
    case 'no_walk_ins':
      return 'This event takes no walk-ins.';
    case 'not_on':
      return 'You can walk in from 30 minutes before the start until the end.';
    case 'verify':
      return 'Verify it is you first.';
    case 'too_many_held':
      return 'You have three places to pay for. Pay for one or give it back first.';
    case 'hold_limit':
      return 'You took a place here three times without paying. You cannot take another one.';
    case 'stopped':
      return 'You cannot take places at paid events right now. Write to us.';
    case 'paused':
      return 'The organisers cannot take payments right now. Try again later.';
    case 'host':
      return 'You organise this event, so you take no place at it.';
    case 'organiser':
      return 'You organise it, so you cannot leave it here.';
    case 'not_in':
      return 'You are not in this community any more.';
    case 'day':
      return ENOUGH_FOR_TODAY;
    case 'signed_out':
      return 'You are signed out. Sign in and try again.';
    default:
      return failedText('Could not save. Check your connection and try again.');
  }
}

/**
 * Where the person stands with the event (12.7), or null where there is nothing to say: for its hosts
 * before it, who take no place, and for somebody who sees it and may not come. Without `waitlist` a full
 * event is only full.
 */
export function standsAt(page: EventPage, waitlist = true): EventButtonState | null {
  const { button, mine, community } = page;
  if (page.cancelled) {
    return {
      kind: 'cancelled',
      by: page.cancelled.by,
      date: dayMonth(new Date(page.cancelled.at)),
    };
  }
  // Who called it off and when is not known.
  if (page.phase === 'cancelled') return { kind: 'cancelled' };
  if (page.phase === 'over') {
    return {
      kind: 'over',
      community: community.name,
      next: page.next !== null,
      // Kept for the day XP shows again (D146).
      xp: LEADERBOARD_SHOWN ? page.myAttendance?.xp : undefined,
      there: !EVENT_TICKETS
        ? undefined
        : page.myAttendance
          ? 'yes'
          : page.missed
            ? 'missed'
            : undefined,
    };
  }
  const until = clock(new Date(page.endsAt));
  const on = page.phase === 'now';
  if (page.organiser) return on ? { kind: 'on', until } : null;
  const price = page.price ? rupees(page.price.rs) : undefined;
  // Nobody can pay now, so nobody can take a place: the price above says so (D127).
  const paused = page.price?.taking === false;
  switch (button?.kind) {
    case 'walkIn':
      return paused
        ? { kind: 'on', until }
        : { kind: 'walkIn', placesLeft: button.placesLeft, until, price };
    case 'walkedIn':
      return { kind: 'here', until, give: true };
    case 'pay':
      return { kind: 'pay', deadline: button.deadline };
    case 'paymentSent':
      return { kind: 'paymentSent' };
    case 'going':
      return paused ? null : { kind: 'open', price };
    case 'youAreGoing':
      return on ? { kind: 'here', until, give: true } : { kind: 'going' };
    case 'joinWaitlist':
      return { kind: 'full', capacity: page.capacity, waitlist };
    case 'onWaitlist':
      return { kind: 'waitlisted', position: button.position };
    case 'request':
      return mine.status === 'declined' ? { kind: 'declined' } : { kind: 'approval' };
    case 'requestSent':
      return { kind: 'requested' };
    case 'cancelled':
      return { kind: 'cancelled' };
    default:
      if (!on) return null;
      if (page.checkedIn || mine.status === 'going') return { kind: 'here', until };
      return {
        kind: 'on',
        until,
        why:
          page.placesLeft === 0
            ? 'Every place is taken.'
            : page.walkIns
              ? 'You cannot walk in to this event.'
              : 'This event takes no walk-ins.',
      };
  }
}
