// The words of the line above the map and of the list behind it (5.18 to 5.21, 21.33, 21.34; docs/LAUNCH-FLOWS.md,
// flow 3). Both are given the same `NearLine`, so they say the same number.
import type { NearLine } from '../data/near';
import type { NearEvent, NearHangout, NearHangouts } from '../data/types/hangouts';
import { untilText } from './beingHere';
import { hangoutArea, hangoutWhen, openText } from './hangouts';

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
/** The words stay on one line. */
const together = (words: string) => words.replaceAll(' ', '\u00a0');

export type NearAccess = NearHangouts['access'];
/** Where the person's part of the city is not known, the whole city is meant: it is not "near you". */
const place = ({ group }: NearLine, city: string) => (group === null ? `in ${city}` : 'near you');

/** What to do about it, on the line of somebody who is not verified. Not said while the team looks. */
const VERIFY_TO_JOIN = 'Verify to join.';

/**
 * "3 hangouts near you this week.", "1 hangout near you now.", and for somebody who is not verified
 * "2 events and 3 hangouts in Gulberg this week." with what to do. `now`: it says what is on now. Null with
 * nothing on: no line at all.
 */
export function nearText(
  line: NearLine,
  { access, city, checking = false }: { access: NearAccess; city: string; checking?: boolean },
): { text: string; then: string | null; now: boolean } | null {
  if (line.rows.length === 0) return null;
  if (access === 'verify') {
    const what = [
      line.events > 0 ? count(line.events, 'event') : null,
      line.week > 0 ? count(line.week, 'hangout') : null,
    ].filter(Boolean);
    return {
      text: `${what.join(' and ')} in ${line.group ?? city} this week.`,
      then: checking ? null : together(VERIFY_TO_JOIN),
      now: false,
    };
  }
  const now = line.now > 0;
  const text = now
    ? `${count(line.now, 'hangout')} ${place(line, city)} now.`
    : `${count(line.week, 'hangout')} ${place(line, city)} this week.`;
  return { text, then: null, now };
}

export const NOTHING_ON = 'Nothing on this week yet';

/** The headline of the list. */
export function nearTitle(line: NearLine, access: NearAccess, city: string): string {
  if (line.rows.length === 0) return NOTHING_ON;
  if (access === 'verify') return `This week in ${line.group ?? city}`;
  return `${line.now > 0 ? 'Hangouts' : 'This week'} ${place(line, city)}`;
}

/** "Fri 30 Oct · Gulberg II": never when on that day, nor at which café. */
export const nearEventAt = ({ day, area }: NearEvent, now: Date): string =>
  `${hangoutWhen({ day, startsAt: null }, now)} · ${area}`;

/**
 * "Fri 30 Oct, 6 pm · Gulberg II", and for one that is on "Until 4:30 pm · Gulberg III". A café is named for
 * a friend's that is on now, and never for another. Not verified: the day, or "Now", and the area.
 */
export function nearHangoutAt(hangout: NearHangout, now: Date): string {
  const area = hangoutArea(hangout);
  if (!hangout.now) return `${hangoutWhen(hangout, now)} · ${area}`;
  if (!hangout.until) return `Now · ${area}`;
  const until = untilText(hangout.until);
  return `${until.charAt(0).toUpperCase()}${until.slice(1)} · ${hangout.where ?? area}`;
}

/** "3 places left · Started by Zoya". `women`: said here where the row's end says "Now". */
export const nearHangoutMore = (hangout: NearHangout, women: boolean): string | null =>
  [women && hangout.womenOnly ? 'Women only' : null, openText(hangout)]
    .filter(Boolean)
    .join(' · ') || null;
