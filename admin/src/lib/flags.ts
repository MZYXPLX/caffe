// Flags as team_flags returns them, and the words the page uses for them.

import { failed, text, type FieldErrors, type FormSource, type Parsed } from './validation/form';

export const FLAG_KINDS = {
  large_order: 'Large order',
  review_burst: 'Many reviews at once',
  same_customer: 'Same barista, same customer',
  // Only on flags from before hosts scanned tickets: nobody is checked in at a counter any more.
  late_scans: 'Late check-ins at an event, no longer used',
  organiser_staff: 'An organiser’s colleagues at an event',
  share_kept: 'Shared punches an undo could not take back',
  share_ring: 'The same people sharing punches',
  share_receiver: 'Gets far more punches than they buy',
  check_in_burst: 'Check-ins at many cafés in a short time',
} as const;

export type FlagKind = keyof typeof FLAG_KINDS;

export type Flag = {
  id: string;
  kind: FlagKind;
  status: 'open' | 'dismissed' | 'actioned';
  created_at: string;
  /** Counts only; which ones depends on the kind. */
  detail: Record<string, unknown>;
  cafe: { id: string; name: string } | null;
  /** The name on the counter phone. */
  barista: string | null;
  /** A first name. Null when there is no customer, they gave no name, or the account is gone. */
  customer: string | null;
  event: { title: string; starts_at: string; community_id: string; community: string } | null;
  /** The visit was undone at the counter since. */
  undone: boolean;
  note: string | null;
  resolved_at: string | null;
  resolved_by: string | null;
};

export type Flags = { open: Flag[]; answered: Flag[] };

/** team_flags gives at most this many open ones. */
export const OPEN_MAX = 200;
export const NOTE_MAX = 300;

export const FLAG_ANSWERS = { dismissed: 'Dismissed', actioned: 'Dealt with' } as const;

function count(value: unknown, one: string, many: string): string {
  const n = typeof value === 'number' ? value : 0;
  return `${n} ${n === 1 ? one : many}`;
}

/** What happened, in one or two sentences. */
export function flagText(flag: Pick<Flag, 'kind' | 'detail' | 'barista' | 'customer' | 'undone'>) {
  const d = flag.detail;
  const barista = flag.barista ?? 'A barista';
  const customer = flag.customer ?? 'a customer';
  const person = flag.customer ?? 'A customer';
  switch (flag.kind) {
    case 'large_order':
      return `${barista} recorded ${count(d.drinks, 'drink', 'drinks')} for ${customer} in one go.${
        flag.undone ? ' It was undone at the counter afterwards.' : ''
      }`;
    case 'review_burst':
      return `${count(d.reviews, 'new review', 'new reviews')} came in within ${count(d.minutes, 'minute', 'minutes')}.`;
    case 'same_customer':
      return `${barista} recorded visits for ${customer} on ${count(d.days, 'day', 'days')} in one week, ${count(d.drinks, 'drink', 'drinks')} in all.`;
    case 'late_scans':
      return `${barista} checked in ${count(d.people, 'person', 'people')} in the last ${count(d.minutes, 'minute', 'minutes')} of the event.`;
    case 'organiser_staff':
      return `${count(d.people, 'person', 'people')} of the ${count(d.of, 'guest', 'guests')} who came work at the same café as one of the community’s organisers.`;
    case 'share_kept':
      return `${barista} undid an order whose punches were shared. ${person} had already collected a reward with ${count(d.punches, 'punch', 'punches')} of it.`;
    case 'share_ring':
      return `${person} and ${count(d.people, 'other person', 'other people')} shared punches with each other on ${count(d.days, 'day', 'days')} in one week, ${count(d.punches, 'punch', 'punches')} in all.`;
    case 'share_receiver':
      return `${person} got ${count(d.received, 'punch', 'punches')} from ${count(d.people, 'person', 'people')} in 30 days and bought ${count(d.bought, 'drink', 'drinks')}.`;
    case 'check_in_burst': {
      // Which cafés is not said: the team sees no check-in.
      const quick = typeof d.cafes === 'number' && d.cafes >= 5;
      const days = typeof d.days === 'number' && d.days >= 3;
      return [
        quick &&
          `${person} checked in at ${count(d.cafes, 'café', 'cafés')} within ${count(d.hours, 'hour', 'hours')}.`,
        days &&
          `${person} checked in at 5 cafés a day on ${count(d.days, 'day', 'days')} in one week.`,
      ]
        .filter(Boolean)
        .join(' ');
    }
  }
}

export function parseFlagAnswer(
  form: FormSource,
): Parsed<{ answer: 'dismissed' | 'actioned'; note: string }> {
  const errors: FieldErrors = {};
  // A browser sends a new line as two characters; the database counts one.
  const note = text(form, 'note').replace(/\r\n/g, '\n');
  if (note.length > NOTE_MAX) errors.note = `Keep the note to ${NOTE_MAX} characters or fewer.`;
  const answer = text(form, 'answer');
  if (answer !== 'dismissed' && answer !== 'actioned') {
    return { ok: false, errors: { ...errors, note: errors.note ?? 'Choose one of the buttons.' } };
  }
  if (failed(errors)) return { ok: false, errors };
  return { ok: true, data: { answer, note } };
}
