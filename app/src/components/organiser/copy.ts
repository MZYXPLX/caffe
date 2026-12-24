// What the organiser's screens say about an event (13.5 to 13.12), and what a refusal from the
// data layer means in words.
import { failedText } from '../../lib/connection';
import { WORDS_REFUSED } from '../../lib/pageRefusal';
import type { OrganiserEvent } from '../../data';
import { dayMonth, daysBetween } from '../../lib/dates';
import { timeRange } from '../communities/format';
import { ENOUGH_FOR_TODAY } from '../../lib/dayLimit';

/** A community's mark (13.2). */
export const MARK_MIN_PX = 512;
export const MARK_HELP =
  'Square, at least 512 px, plain background. Until then people see your initials.';
export const MARK_TOO_SMALL =
  'This picture is too small for a mark. Pick one of at least 512 by 512 px.';

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Sat 14 Nov". */
export const shortDay = (at: string | number) => {
  const d = new Date(at);
  return `${SHORT_DAYS[d.getDay()]} ${dayMonth(d)}`;
};

/** "Tonight 9 to 11 pm", "Tomorrow 7 to 9 pm", "Sat 14 Nov, 5 to 7 pm". */
export function whenText(event: { startsAt: string; endsAt: string }, now: number): string {
  const start = new Date(event.startsAt);
  const range = timeRange(start, new Date(event.endsAt));
  const days = daysBetween(new Date(now), start);
  if (days === 0) return `${start.getHours() >= 17 ? 'Tonight' : 'Today'} ${range}`;
  if (days === 1) return `Tomorrow ${range}`;
  return `${shortDay(event.startsAt)}, ${range}`;
}

/** The café's name, or "the café" for an organiser who is not verified: `cafe` is only an area then. */
export const hostName = (event: Pick<OrganiserEvent, 'cafe' | 'verification'>): string =>
  event.verification ? 'the café' : event.cafe.name;

export type Tone = 'text' | 'caution' | 'danger' | 'textMuted';

/** The first line under an event in Your events (13.6): its day, and the café. */
export function eventMeta(event: OrganiserEvent, now: number): string {
  const closed = ['declined', 'lapsed', 'cancelled'].includes(event.state);
  const when = closed ? shortDay(event.startsAt) : whenText(event, now);
  return `${when} · ${event.cafe.name}`;
}

/** Its state (13.6): amber is waiting on the café, red is declined. */
export function eventStatus(event: OrganiserEvent): { text: string; tone: Tone } {
  const cafe = hostName(event);
  switch (event.state) {
    case 'requested':
      return { text: `Waiting for ${cafe}, until ${shortDay(event.answerBy)}`, tone: 'caution' };
    case 'declined':
      return {
        text: `Declined by ${cafe}${event.declineReason ? `. ${event.declineReason}` : ''}`,
        tone: 'danger',
      };
    case 'lapsed':
      return { text: `No answer from ${cafe}`, tone: 'danger' };
    case 'cancelled':
      return { text: 'Cancelled', tone: 'textMuted' };
    case 'done':
      return { text: `Done · ${event.attended} came`, tone: 'textMuted' };
    case 'confirmed':
      if (event.change) {
        return {
          text: `New time waiting for ${event.verification ? cafe : event.change.cafe.name}`,
          tone: 'caution',
        };
      }
      if (event.pending > 0) {
        const people = event.pending === 1 ? '1 person wants' : `${event.pending} people want`;
        return { text: `Accepted · ${people} to join`, tone: 'text' };
      }
      return { text: `Accepted · ${event.going} of ${event.capacity} going`, tone: 'text' };
  }
}

/** The short state on Your requests (13.5). */
export function requestChip(event: OrganiserEvent): { text: string; tone: Tone } {
  switch (event.state) {
    case 'requested':
      return { text: `Waiting for ${hostName(event)}`, tone: 'caution' };
    case 'declined':
      return { text: 'Declined', tone: 'danger' };
    case 'lapsed':
      return { text: 'No answer', tone: 'danger' };
    case 'cancelled':
      return { text: 'Cancelled', tone: 'textMuted' };
    default:
      return { text: 'Accepted', tone: 'text' };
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
      return 'Events are at partner cafés only.';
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
    case 'signed_out':
      return 'Sign in again to do this.';
    case 'not_organiser':
      return 'Only the organisers can do this.';
    case 'day':
      return ENOUGH_FOR_TODAY;
    default:
      return failedText('That did not work. Check your connection and try again.');
  }
}
