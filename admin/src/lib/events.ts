// Events as team_events and team_event return them (docs/contracts/events-access.md, "For the team").

import { dbErrorMessage } from './dbErrors';
import { formatDateTime } from './format';
import { text, type FormSource, type Parsed } from './validation/form';

export type EventState = 'requested' | 'confirmed' | 'done' | 'cancelled' | 'declined' | 'lapsed';

export type TeamEvent = {
  id: string;
  title: string;
  state: EventState;
  community: { id: string; name: string };
  cafe: { id: string; name: string; area: string; city: string; has_card: boolean };
  starts_at: string;
  ends_at: string;
  going: number;
  capacity: number;
  /** Guests a host recorded at the door. Hosts are not counted. */
  came: number;
  /** How many of them were marked by hand, without their ticket. */
  by_hand: number;
  /** Which host marked how many. The name is null when the account is gone. */
  marked_by: { id: string | null; name: string | null; people: number }[];
  /** In rupees; null for a free event. */
  price: number | null;
  /** Null for an event on its own, else how many of the run can still be cancelled. */
  run_left: number | null;
  hosts: { id: string; name: string; role: string }[];
  by_team: boolean;
};

export type TeamEventList = { total: number; events: TeamEvent[] };

export type TeamEventDetail = TeamEvent & {
  description: string;
  audience: string;
  approval: boolean;
  walk_ins: boolean;
  address: string;
  waitlist: number;
  asking: number;
  paying: number;
  run: { id: string; starts_at: string; state: EventState; going: number }[];
  cancelled: {
    at: string;
    by_team: boolean;
    by_id: string | null;
    by: string | null;
    reason: string | null;
  } | null;
};

export const REASON_MAX = 300;

const STATES: Record<EventState, string> = {
  requested: 'Waiting for the café',
  confirmed: 'Live',
  done: 'Over',
  cancelled: 'Cancelled',
  declined: 'Declined by the café',
  lapsed: 'Not answered by the café',
};

export const eventStateLabel = (state: EventState): string => STATES[state] ?? state;

/** Whether this one event can still be cancelled. */
export const isOpen = (state: EventState): boolean =>
  state === 'confirmed' || state === 'requested';

const people = (n: number) => (n === 1 ? '1 person' : `${n} people`);

/** Whether the door says anything yet: once it is over, or as soon as somebody was recorded. */
export const doorKnown = ({ state, came }: Pick<TeamEvent, 'state' | 'came'>): boolean =>
  state === 'done' || came > 0;

/** "11 people came. 3 of them were marked by hand, the others had their ticket scanned." */
export function cameLine({ came, by_hand: byHand }: Pick<TeamEvent, 'came' | 'by_hand'>): string {
  if (came === 0) return 'Nobody was recorded at the door.';
  const start = `${people(came)} came.`;
  if (byHand === 0) {
    return `${start} ${came === 1 ? 'Their ticket was' : 'All of their tickets were'} scanned.`;
  }
  if (byHand === came) {
    return `${start} ${came === 1 ? 'They were' : 'All of them were'} marked by hand.`;
  }
  const others = came - byHand === 1 ? 'the other one' : 'the others';
  return `${start} ${byHand} of them ${byHand === 1 ? 'was' : 'were'} marked by hand, ${others} had their ticket scanned.`;
}

/** "Zara Iqbal marked 2 people". */
export const markedLine = ({ name, people: n }: TeamEvent['marked_by'][number]): string =>
  `${name ?? 'Somebody whose account is gone'} marked ${people(n)}`;

/** What the team is asked before it cancels: it says what will happen. */
export function cancelConfirm(event: TeamEventDetail, wholeRun: boolean): string {
  const lines: string[] = [];
  if (wholeRun) {
    const left = event.run.filter((one) => isOpen(one.state));
    const places = left.reduce((sum, one) => sum + one.going, 0);
    lines.push(
      left.length === 1
        ? 'Cancel the one event left in this run?'
        : `Cancel all ${left.length} events left in this run?`,
      `${places === 1 ? '1 place is' : `${places} places are`} taken between them. Everybody going or waiting is told.`,
    );
  } else {
    const told = event.going + event.waitlist + event.asking + event.paying;
    lines.push(
      'Cancel this event?',
      told === 0
        ? 'Nobody is going or waiting, so no guest is told.'
        : `${people(told)} going or waiting ${told === 1 ? 'is' : 'are'} told.`,
    );
  }
  lines.push('The hosts are told too, and read your reason.');
  if (event.price !== null) {
    lines.push('It is a paid event: the hosts get the list of who paid, and must refund them.');
  }
  lines.push('This cannot be undone.');
  return lines.join('\n');
}

export type Cancellation = { reason: string; wholeRun: boolean };

export function parseCancellation(form: FormSource): Parsed<Cancellation> {
  const reason = text(form, 'reason');
  if (reason.length === 0) return { ok: false, errors: { reason: 'Say why.' } };
  // Counted as the database counts: an emoji is one character.
  if ([...reason].length > REASON_MAX) {
    return {
      ok: false,
      errors: { reason: `Keep the reason to ${REASON_MAX} characters or fewer.` },
    };
  }
  return { ok: true, data: { reason, wholeRun: text(form, 'which') === 'run' } };
}

/** Why team_cancel_event refused, in plain words. */
export function cancelRefusal(error: { code?: string; details?: string | null }): string {
  if (error.details === 'no_change') return 'This event is cancelled already. Reload the page.';
  if (error.details === 'not_open') return 'This event is over, so it cannot be cancelled.';
  if (error.details === 'reason') return `Say why, in 1 to ${REASON_MAX} characters.`;
  return dbErrorMessage(error);
}

/** Who cancelled it and when, for a cancelled event. */
export function cancelledLine(cancelled: NonNullable<TeamEventDetail['cancelled']>): string {
  const who = cancelled.by_team
    ? `the Commotion team${cancelled.by ? ` (${cancelled.by})` : ''}`
    : (cancelled.by ?? 'somebody who left');
  return `Cancelled by ${who}, ${formatDateTime(cancelled.at)}`;
}
