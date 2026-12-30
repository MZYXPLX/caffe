// What the organiser's screens say about an event (13.5 to 13.18), and what a refusal from the
// data layer means in words.
import { failedText } from '../../lib/connection';
import { WORDS_REFUSED } from '../../lib/pageRefusal';
import type { OrganiserEvent } from '../../data';
import { clock, daysBetween, shortDay as dayOf } from '../../lib/dates';
import { lahore } from '../../lib/lahore';
import { timeRange } from '../communities/format';

/** A community's mark (13.2). */
export const MARK_MIN_PX = 512;
export const MARK_HELP =
  'Square, at least 512 px, plain background. Until then people see your initials.';
export const MARK_TOO_SMALL =
  'This picture is too small for a mark. Pick one of at least 512 by 512 px.';

/** "Sat 14 Nov". */
export const shortDay = (at: string | number) => dayOf(new Date(at));

/** "Tonight 9 to 11 pm", "Tomorrow 7 to 9 pm", "Sat 14 Nov, 5 to 7 pm". */
export function whenText(event: { startsAt: string; endsAt: string }, now: number): string {
  const start = new Date(event.startsAt);
  const range = timeRange(start, new Date(event.endsAt));
  const days = daysBetween(new Date(now), start);
  if (days === 0) return `${lahore(start).hour >= 17 ? 'Tonight' : 'Today'} ${range}`;
  if (days === 1) return `Tomorrow ${range}`;
  return `${shortDay(event.startsAt)}, ${range}`;
}

/** The café's name, or "the café" for an organiser who is not verified: `cafe` is only an area then. */
export const hostName = (event: Pick<OrganiserEvent, 'cafe' | 'verification'>): string =>
  event.verification ? 'the café' : event.cafe.name;

/** "Sat 31 Oct, 9 pm": until when the café can answer. */
export const untilText = (answerBy: string): string =>
  `${shortDay(answerBy)}, ${clock(new Date(answerBy))}`;

/** Its state at this moment: a request nobody answered in time has lapsed, also while the host looks at it. */
export const stateAt = (
  event: Pick<OrganiserEvent, 'state' | 'answerBy'>,
  now: number,
): OrganiserEvent['state'] =>
  event.state === 'requested' && event.answerBy !== null && Date.parse(event.answerBy) <= now
    ? 'lapsed'
    : event.state;

export type Tone = 'text' | 'caution' | 'danger' | 'textMuted';

/** The first line under an event in Your events (13.6): when, and the café. */
export const eventMeta = (event: OrganiserEvent, now: number): string =>
  `${whenText(event, now)} · ${event.cafe.name}`;

type Times = { startsAt: string; endsAt: string };
const sameTime = (a: Times, b: Times) =>
  Date.parse(a.startsAt) === Date.parse(b.startsAt) &&
  Date.parse(a.endsAt) === Date.parse(b.endsAt);

export type EventStatus = {
  text: string;
  tone: Tone;
  /** Who waits for the host: said in amber after it. */
  people?: string;
  /** A new time or café the café has not answered. */
  change?: string;
};

/**
 * Where it stands (13.6): amber waits on the café, red is a no. "Posted" is live without anybody having
 * been asked, "Accepted" is the café's yes.
 */
export function eventStatus(event: OrganiserEvent, now: number): EventStatus {
  const cafe = hostName(event);
  switch (stateAt(event, now)) {
    case 'requested':
      return {
        text: `Waiting for ${cafe}${event.answerBy ? `, until ${untilText(event.answerBy)}` : ''}`,
        tone: 'caution',
      };
    case 'declined':
      return { text: `Declined by ${cafe}`, tone: 'danger' };
    case 'lapsed':
      return { text: `No answer from ${cafe}`, tone: 'danger' };
    case 'cancelled':
      return { text: 'Cancelled', tone: 'textMuted' };
    case 'done':
      return {
        text: event.attended > 0 ? `Over · ${event.attended} came` : 'Over',
        tone: 'textMuted',
      };
    case 'confirmed': {
      const said = event.asked ? 'Accepted' : 'Posted';
      const { change, pending } = event;
      const to = change && (event.verification ? cafe : change.cafe.name);
      return {
        text: pending > 0 ? said : `${said} · ${event.going} of ${event.capacity} going`,
        tone: 'text',
        people:
          pending > 0
            ? `${pending === 1 ? '1 person wants' : `${pending} people want`} to join`
            : undefined,
        change: change
          ? `${sameTime(event, change) ? 'New café' : 'New time'}: waiting for ${to}, until ${untilText(change.answerBy)}`
          : undefined,
      };
    }
  }
}

/** What a refusal from the data layer means, in the screen's words. */
export function refusalText(reason: string, ctx: { cafe?: string; going?: number } = {}): string {
  switch (reason) {
    case 'cafe_closed':
      return `${ctx.cafe ?? 'The café'} is closed then. Pick a time inside its hours.`;
    case 'in_the_past':
      return 'That time has passed. Pick a later one.';
    case 'ends_before_start':
      return 'The end is before the start. Pick a later end.';
    case 'not_partner':
    case 'no_cafe':
      return 'That café cannot be picked any more. Pick another one.';
    case 'capacity':
      return 'Places are 4 to 60.';
    case 'below_going':
      return `Never fewer than the ${ctx.going ?? 0} people already going.`;
    case 'locked':
      return 'Time and café are locked in the last 3 hours. You can still cancel.';
    case 'not_open':
      return 'This event can no longer be changed.';
    case 'no_title':
      return 'Give the event a title.';
    case 'title':
      return 'A title is up to 60 characters.';
    case 'description':
      return 'A description is up to 400 characters.';
    case 'note':
      return 'A note is up to 300 characters.';
    case 'words':
      return WORDS_REFUSED;
    case 'about':
      return 'About is up to 400 characters.';
    case 'kind':
      return 'Say what you are in two or three words.';
    case 'photos':
      return 'Up to 6 photos.';
    case 'changed':
      return 'Another organiser changed the pictures while you were here. Close this page and open it again.';
    case 'removed':
    case 'picture':
      return 'One of these pictures is no longer there. Close this page and open it again.';
    case 'small':
    case 'square':
      return MARK_TOO_SMALL;
    case 'too_big':
    case 'not_a_picture':
      return 'This picture could not be used. Pick another one.';
    case 'day':
      return 'That is enough new pictures for today. You can go on tomorrow.';
    case 'whatsapp':
      return 'This is not a WhatsApp group link. It starts with https://chat.whatsapp.com/';
    case 'verify':
      return 'Verify it is you first.';
    case 'one_a_day':
      return 'One announcement a day. You can post again tomorrow.';
    case 'length':
      return 'Write up to 300 characters.';
    case 'full':
      return 'The event is full. Put them on the waitlist instead.';
    case 'started':
      return 'The event has started. Requests are closed.';
    case 'no_request':
      return 'Someone already answered this request.';
    case 'paused':
      return 'You cannot take payments right now, so nobody can get a place. Write to us.';
    case 'not_found':
    case 'event':
      return 'This event is not there any more.';
    case 'signed_out':
      return 'Sign in again to do this.';
    case 'not_organiser':
      return 'Only the organisers can do this.';
    default:
      return failedText('That did not work. Check your connection and try again.');
  }
}
