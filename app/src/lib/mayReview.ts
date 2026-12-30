// Who may review a café, in words (8.10, 8.11): a verified visit in the last 30 days where there is a
// punch card, a check-in where there is none. The server says which, and when they were last there.
import type { ReviewAccess } from '../data/reviewTypes';
import { dayMonth } from './dates';

type Locked = Exclude<ReviewAccess, { kind: 'open' }>;

/** On the button that is not one yet, and over the reason. Somebody who was here too long ago is told so. */
export function lockedTitle(access: Locked): string {
  switch (access.kind) {
    case 'signedOut':
      return 'Sign in to review';
    case 'staff':
      return 'Staff cannot review their own café';
    case 'noVisit':
      if (access.needs === null) return 'You cannot review this café';
      if (access.needs === 'scan') {
        return access.lastVisitAt ? 'Get a new punch here first' : 'Get a punch here first';
      }
      return access.lastVisitAt ? 'Check in here again first' : 'Check in here first';
  }
}

export function lockedWhy(access: Locked, shortName: string): string {
  switch (access.kind) {
    case 'signedOut':
      return 'Sign in to review a café.';
    case 'staff':
      return 'Staff cannot review their own café.';
    case 'noVisit': {
      const { needs, lastVisitAt } = access;
      if (needs === null) {
        return `The Commotion team removed your review of ${shortName}, so you cannot write another one.`;
      }
      const day = lastVisitAt ? dayMonth(new Date(lastVisitAt)) : null;
      return needs === 'scan'
        ? `${day ? `Your last visit was on ${day}. ` : ''}Only people with a verified visit in the last 30 days can review. Get a punch at ${shortName}, then come back.`
        : `${day ? `Your last check-in was on ${day}. ` : ''}Only people who checked in at ${shortName} in the last 30 days can review it. Check in when you are there, then come back.`;
    }
  }
}

/** The main button of All reviews: its words, and whether it does something. */
export function reviewButton(
  access: ReviewAccess,
  hasOwn: boolean,
): { label: string; disabled: boolean; signIn?: boolean } {
  if (access.kind === 'open') {
    return { label: hasOwn ? 'Edit your review' : 'Write a review', disabled: false };
  }
  const label = lockedTitle(access);
  return access.kind === 'signedOut'
    ? { label, disabled: false, signIn: true }
    : { label, disabled: true };
}
