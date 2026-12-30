// What the Communities tab says of an event (12.1, 12.15, 12.22, 12.23). Where only the day is known, for
// somebody not verified or in a saved copy, it is never "tonight": the word would say something about the time.
import type { CommunityRow, EventCard, ManagedNeed } from '../../data';
import { clock, daysBetween, shortDay } from '../../lib/dates';
import { lahore } from '../../lib/lahore';
import { needsYou, timeRange, weekStatus } from './format';

/** From this hour an event of today is tonight's. */
const TONIGHT = 17;

type Day = Pick<EventCard, 'startsAt' | 'dayOnly'>;

const capital = (text: string) => `${text[0]!.toUpperCase()}${text.slice(1)}`;

/** "tonight", "today", "tomorrow", "Sat 31 Oct". */
function dayWord({ startsAt, dayOnly }: Day, now: Date): string {
  const start = new Date(startsAt);
  const days = daysBetween(now, start);
  if (days === 0) return !dayOnly && lahore(start).hour >= TONIGHT ? 'tonight' : 'today';
  return days === 1 ? 'tomorrow' : shortDay(start);
}

/** "tonight, 9 pm", "Sat 31 Oct, 6 am", or the day alone. */
const dayAndTime = (event: Day, now: Date) =>
  [dayWord(event, now), event.dayOnly ? null : clock(new Date(event.startsAt))]
    .filter(Boolean)
    .join(', ');

/** Until it is over. Where only the day is known, that is the end of the day. */
export const stillOn = ({ endsAt }: Pick<EventCard, 'endsAt'>, now: Date): boolean =>
  Date.parse(endsAt) > now.getTime();

/** Over the title of the event on top: "Tonight at Juniper", "Today in Gulberg III". */
export const topWhen = (event: EventCard, now: Date): string =>
  `${capital(dayWord(event, now))} ${event.dayOnly ? 'in' : 'at'} ${event.cafe.shortName}`;

/** Under it, in parts: the community, the hours, and how many go or how the person stands with it. */
export function topParts(event: EventCard): { parts: string[]; waits: string | null } {
  const { community, title, dayOnly, audience, going, capacity } = event;
  // A title that would say where it is has the community's name in its place (../../data/copies.ts).
  const by = title === community.name ? null : community.name;
  if (dayOnly) return { parts: by ? [by] : [], waits: null };
  const { text, caution } = weekStatus(event);
  return {
    parts: [
      by,
      timeRange(new Date(event.startsAt), new Date(event.endsAt)),
      audience === 'women' ? 'women only' : null,
      caution || going === null ? null : `${going} of ${capacity} going`,
    ].filter((part) => part !== null),
    waits: caution ? text : null,
  };
}

/** "Sat 31 Oct, 6 am · Oakline"; "Sat 31 Oct · Gulberg III" where no more may be known. */
export const rowWhen = (event: EventCard, now: Date): string =>
  [
    capital(dayAndTime(event, now)),
    event.cafe.shortName,
    event.audience === 'women' ? 'women only' : null,
  ]
    .filter(Boolean)
    .join(' · ');

/** "Next: tonight, 9 pm", or that there is none. */
export const nextWords = (next: CommunityRow['next'], now: Date, none = 'No event planned yet') =>
  next ? `Next: ${dayAndTime(next, now)}` : none;

/** The one thing a Managed by you row says (12.15): who waits, a café that has not answered, the next event. */
export function managedWords(
  need: ManagedNeed | undefined,
  next: CommunityRow['next'],
  now: Date,
): { text: string; waits: boolean } {
  const waits = needsYou(need);
  if (need?.kind === 'people') {
    const who = need.count === 1 ? '1 person' : `${need.count} people`;
    return { text: `${who} waiting for your answer`, waits };
  }
  if (need) return { text: `${need.cafe} has not answered yet`, waits };
  return { text: nextWords(next, now, 'No event planned'), waits };
}
