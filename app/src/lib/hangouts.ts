// The words of the hangouts (21.1 to 21.20): when, where, places left, what a refusal says, and the
// app's paths to them. None of them is ever given the place: that is drawn on one page only.
import type { Hangout, HangoutRefusal } from '../data/types/hangouts';
import { clock, daysBetween, monthOf, shortDay } from './dates';
import { namesText } from './friends';
import { ENOUGH_FOR_TODAY } from './dayLimit';

export const HANGOUTS_PATH = '/hangouts';
export const START_PATH = '/hangouts/start';
/** Plan a hangout, with this café filled in (21.3). */
export const planPath = (cafeId: string) => `${START_PATH}?cafe=${encodeURIComponent(cafeId)}`;
export const hangoutPath = (id: string) => `/hangouts/${encodeURIComponent(id)}`;
export const requestsPath = (id: string) => `${hangoutPath(id)}/requests`;
export const changePath = (id: string) => `${hangoutPath(id)}/change`;
/** `personId`: the person already picked. */
export const reportPath = (id: string, personId?: string) =>
  `${hangoutPath(id)}/report${personId ? `?person=${encodeURIComponent(personId)}` : ''}`;
/** Somebody's page, opened from a hangout: it knows then what to say before a block. */
export const personPath = (personId: string, hangoutId?: string, asked = false) =>
  `/person/${encodeURIComponent(personId)}${
    hangoutId ? `?hangout=${encodeURIComponent(hangoutId)}${asked ? '&ask=1' : ''}` : ''
  }`;

/** The same for one that is not there, one for women, and one that is over: never why. */
export const NOT_AVAILABLE = "This hangout isn't available to you.";

/** "2027-01-03" as that day on the phone. */
export function dayOfHangout(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year!, month! - 1, date);
}

/** "Tonight, 8 pm", "Tomorrow, 4 pm", "Sun 3 Jan, 4 pm", or the day alone where no time is known. */
export function hangoutWhen(
  { day, startsAt }: Pick<Hangout, 'day' | 'startsAt'>,
  now: Date,
): string {
  const date = startsAt ? new Date(startsAt) : dayOfHangout(day);
  const days = daysBetween(now, date);
  const today = startsAt && date.getHours() >= 17 ? 'Tonight' : 'Today';
  const name = days === 0 ? today : days === 1 ? 'Tomorrow' : shortDay(date);
  return startsAt ? `${name}, ${clock(date)}` : name;
}

/** The neighbourhood, or the city where it is far from every one with a partner café. */
export const hangoutArea = ({ area, city }: Pick<Hangout, 'area' | 'city'>): string => area ?? city;

/** Null while it is not known. */
export function placesText({ placesLeft }: Pick<Hangout, 'placesLeft'>): string | null {
  if (placesLeft === null) return null;
  if (placesLeft === 0) return 'Full';
  return placesLeft === 1 ? '1 place left' : `${placesLeft} places left`;
}

/** "2 places left · Started by Bilal" (21.1, 21.5); null where neither is known. */
export const openText = (h: Pick<Hangout, 'placesLeft' | 'starter'>): string | null =>
  [placesText(h), h.starter && `Started by ${h.starter.name}`].filter(Boolean).join(' · ') || null;

/** What a row of Yours says about it, and whether it waits for the person. */
export function yoursText(h: Hangout): { text: string | null; caution: boolean } {
  if (h.status === 'on') return { text: 'Started', caution: false };
  if (h.mine === 'starter' && h.waiting) {
    return { text: `${h.waiting} waiting`, caution: true };
  }
  const text =
    h.mine === 'starter'
      ? `${h.going} of ${h.people} going`
      : h.mine === 'going'
        ? 'Going'
        : h.mine === 'asked'
          ? 'Request sent'
          : null;
  return { text, caution: false };
}

export const waitingText = (n: number) =>
  n === 1 ? '1 person is waiting for your answer' : `${n} people are waiting for your answer`;

export const sinceText = (since: string): string => `On Commotion since ${monthOf(since)}`;

/** "Bilal and Hira", and from five on "Bilal, Hira and 3 others". */
export const nameList = (names: readonly string[]): string =>
  namesText(names.length > 4 ? [...names.slice(0, 2), `${names.length - 2} others`] : names);

/**
 * "Bilal and Hira are told" (21.16, 21.17). `going` is how many there are: somebody the starter hid
 * is told as well, and has no name here.
 */
export const toldText = (names: readonly string[], going: number): string =>
  `${names.length === going ? nameList(names) : going === 1 ? '1 person' : `${going} people`} ${
    going === 1 ? 'is' : 'are'
  } told`;

const REFUSED: Record<HangoutRefusal, string> = {
  not_found: NOT_AVAILABLE,
  verify: 'Our team has to check you first.',
  terms: 'Accept the terms for meeting people first.',
  suspended: 'The Commotion team has stopped your hangouts.',
  words: 'A word in it is not allowed. Change it and try again.',
  contact: 'The title cannot have a phone number or a link in it.',
  day: ENOUGH_FOR_TODAY,
  one_open: 'You have a hangout to come already. One at a time.',
  hangout_on: 'Your hangout is on already. One at a time.',
  not_here: 'You are not checked in here any more. Check in again to start one.',
  full: 'Every place is taken.',
  declined: 'You cannot ask again for this hangout.',
  cancelled: 'This hangout is cancelled.',
  started: 'This hangout has started.',
  over: 'This hangout is over.',
  women: 'Only a verified woman can make a hangout for women only.',
  going: 'More people than that are going already.',
  who: 'Someone is going, so who can ask stays as it is.',
  place_in_title: 'The title says where it is, and everyone can read it. Leave the place out.',
  starts_at: 'Pick a time that is still to come',
  point: 'Pick the area again.',
  signed_out: 'Sign in again to do this.',
  refused: 'Could not save. Try again.',
};

/** The person withdrew, or left: said of an answer to them, not of the hangout. */
export const NOT_WAITING = 'They are not waiting any more.';

export function refusalText(reason: HangoutRefusal, until: string | undefined, now: Date): string {
  if (reason !== 'day' || !until) return REFUSED[reason];
  const at = new Date(until);
  const day = daysBetween(now, at) === 0 ? 'at' : 'tomorrow at';
  return `That is a lot for one day. Try again ${day} ${clock(at)}.`;
}
