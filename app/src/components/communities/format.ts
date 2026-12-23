// How the community screens write events (CLAUDE.md "Formats"), and how an event page's state
// becomes the shared event button (board 3.7, 12.7).
import { failedText } from '../../lib/connection';
import type { EventCard, EventPage, ManagedNeed } from '../../data';
import { clock, dayMonth, daysBetween, longDay } from '../../lib/dates';
import type { EventButtonState as ButtonLook } from '../ui/EventButton';

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "9 to 11 pm", or "11 am to 1 pm" across noon. */
export function timeRange(start: Date, end: Date): string {
  const from = clock(start);
  const to = clock(end);
  const sameHalf = from.slice(-2) === to.slice(-2);
  return `${sameHalf ? from.slice(0, -3) : from} to ${to}`;
}

/** "Tonight 9 pm", "Tomorrow 7 pm", "Tue 7 pm" this week, "Sat 31 Oct" later. */
export function shortWhen(start: Date, now: Date): string {
  const days = daysBetween(now, start);
  if (days === 0) return `${start.getHours() >= 17 ? 'Tonight' : 'Today'} ${clock(start)}`;
  if (days === 1) return `Tomorrow ${clock(start)}`;
  if (days > 1 && days < 7) return `${SHORT_DAYS[start.getDay()]} ${clock(start)}`;
  return `${SHORT_DAYS[start.getDay()]} ${dayMonth(start)}`;
}

/** "Next: tonight, 9 pm", "Next: Sat 31 Oct" (12.1). */
export function nextLine(start: Date, now: Date): string {
  const days = daysBetween(now, start);
  if (days === 0) return `Next: ${start.getHours() >= 17 ? 'tonight' : 'today'}, ${clock(start)}`;
  if (days === 1) return `Next: tomorrow, ${clock(start)}`;
  return `Next: ${SHORT_DAYS[start.getDay()]} ${dayMonth(start)}`;
}

/** Whether someone waits in a community you organise: the line is then in the caution colour. */
export const needsYou = (need: ManagedNeed | undefined): boolean => need !== undefined;

/** The one thing a Managed by you row says (12.15): who waits, then the next event. */
export function managedLine(
  need: ManagedNeed | undefined,
  next: Pick<EventCard, 'startsAt'> | null,
  now: Date,
): string {
  if (need?.kind === 'people') {
    return `${need.count} ${need.count === 1 ? 'person' : 'people'} waiting for your answer`;
  }
  if (need) return `${need.cafe} has not answered yet`;
  if (!next) return 'No event planned';
  const start = new Date(next.startsAt);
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

/** "Thu 29 Oct · 9 to 11 pm" on cards; "Thursday 29 Oct · 9 to 11 pm" on the event page. */
export function whenLine(event: Pick<EventCard, 'startsAt' | 'endsAt'>, long = false): string {
  const start = new Date(event.startsAt);
  const day = long ? longDay(start) : `${SHORT_DAYS[start.getDay()]} ${dayMonth(start)}`;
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
    case 'going':
      if (event.going === null) return { text: null, caution: false };
      return { text: `${event.going} of ${event.capacity}`, caution: false };
    default:
      return { text: event.going === null ? null : `${event.going} going`, caution: false };
  }
}

/**
 * "14 of 20 going · open to all", and the other lines of 12.6, 12.7, 12.12 and 12.13. Null when it is
 * over and nobody counted who came. Without `whole` there is no walking in, and without `waitlist`
 * a full event is only full.
 */
export function placesLine(page: EventPage, whole = true, waitlist = whole): string | null {
  if (page.phase === 'over' && page.attended === null) return null;
  if (page.phase === 'over')
    return `${page.attended} ${page.attended === 1 ? 'person' : 'people'} came`;
  if (page.phase === 'now' && !whole) return `${page.going} going`;
  if (page.phase === 'now') {
    return `${page.going} going · ${page.placesLeft > 0 ? 'walk-ins welcome' : 'full'}`;
  }
  const who =
    page.audience === 'women'
      ? 'women-only, approval needed'
      : page.audience === 'adults'
        ? '18+, approval needed'
        : page.placesLeft > 0
          ? 'open to all'
          : waitlist
            ? 'waitlist open'
            : 'full';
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
      return 'This event is not on Commotion.';
    case 'declined':
      return 'The organisers could not give you a place.';
    case 'signed_out':
      return 'You are signed out. Sign in and try again.';
    default:
      return failedText('Could not save. Check your connection and try again.');
  }
}

/**
 * The shared button's look for an event page, or null when the page draws its own line. Without
 * `waitlist` a full event is only full, and without `whole` one that is on has no Check in.
 */
export function buttonLook(page: EventPage, whole = true, waitlist = whole): ButtonLook | null {
  if (!whole && page.phase === 'cancelled' && !page.cancelled) return { kind: 'cancelled' };
  if (page.cancelled || page.phase === 'cancelled') {
    return {
      kind: 'cancelled',
      by: page.cancelled?.by ?? 'The organisers',
      date: dayMonth(new Date(page.cancelled?.at ?? page.startsAt)),
    };
  }
  if (page.phase === 'over') {
    return {
      kind: 'over',
      attended: page.myAttendance !== null,
      xp: page.myAttendance?.xp,
    };
  }
  if (page.phase === 'now') {
    if (page.checkedIn || !whole) return null;
    if (page.mine.status === 'going') return { kind: 'now', until: clock(new Date(page.endsAt)) };
    return null;
  }
  const b = page.button;
  if (!b) return null;
  switch (b.kind) {
    case 'going':
      return { kind: 'open' };
    case 'youAreGoing':
      return { kind: 'going' };
    case 'joinWaitlist':
      return { kind: 'full', capacity: page.capacity, waitlist };
    case 'onWaitlist':
      return { kind: 'waitlisted', position: b.position };
    case 'request':
      return {
        kind: 'approval',
        note: `This event is ${page.audience === 'adults' ? '18+' : 'women-only'}, so the organisers approve each request before you are added.`,
      };
    case 'requestSent':
      return { kind: 'requested', organisers: orList(page.organisers) };
    case 'cancelled':
      return { kind: 'cancelled', by: 'The organisers', date: dayMonth(new Date(page.startsAt)) };
  }
}
