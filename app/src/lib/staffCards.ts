// The counter's calls for printed one-time cards (docs/contracts/one-time-cards.md, "For the counter
// phone"), read the same way as the scans in staffVisits.ts, and the words for what comes back.
import type { CounterSource } from './counterSource';
import type { Problem } from './staffCopy';
import { formatTime, punchCount, shortName, UNDO_WINDOW_MS } from './staffCopy';
import { call, type CallError } from './staffVisits';

export const CARD_STATES = ['new', 'on', 'off', 'used', 'over', 'withdrawn'] as const;

export type StaffCard = {
  id: string;
  /** Printed on the card. */
  number: number;
  state: (typeof CARD_STATES)[number];
  /** Null until it is switched on the first time. */
  drinks: number | null;
  switchedOnAt: string | null;
  switchedOnBy: string | null;
  worksUntil: string | null;
  usedAt: string | null;
  /** Who used it, as a scan names them. Null too when that account is gone. */
  customer: string | null;
  visitId: string | null;
  /** A barista took the visit back. The card stays used. */
  undone: boolean;
};

/** A card that can never be switched on again. */
type Finished = { status: 'used' | 'over' | 'withdrawn'; card: StaffCard };
type NotHere = { status: 'not_a_card' | 'other_cafe' };

export type LookResult = { status: 'ok'; card: StaffCard; maxDrinks: number } | NotHere | CallError;
export type SwitchOnResult =
  | { status: 'on'; card: StaffCard }
  | { status: 'too_many_drinks'; maxDrinks: number }
  | Finished
  | NotHere
  | CallError;
export type SwitchOffResult =
  | { status: 'off'; card: StaffCard }
  | { status: 'not_on'; card: StaffCard }
  | Finished
  | { status: 'not_found' }
  | CallError;
export type CardList = { status: 'ok'; on: StaffCard[]; used: StaffCard[] };

type Json = Record<string, unknown>;
const OTHER: CallError = { status: 'error', kind: 'other' };
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value : null);
const whole = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;

function staffCard(value: unknown): StaffCard | null {
  if (!isObject(value)) return null;
  const id = text(value.id);
  const number = whole(value.number);
  const state = CARD_STATES.find((known) => known === value.state);
  if (!id || !number || !state) return null;
  return {
    id,
    number,
    state,
    drinks: whole(value.drinks),
    switchedOnAt: text(value.switched_on_at),
    switchedOnBy: text(value.switched_on_by),
    worksUntil: text(value.works_until),
    usedAt: text(value.used_at),
    customer: text(value.customer),
    visitId: text(value.visit_id),
    undone: value.undone === true,
  };
}

const notHere = (data: Json): NotHere | null =>
  data.status === 'not_a_card' || data.status === 'other_cafe' ? { status: data.status } : null;

function finished(data: Json): Finished | null {
  const card = staffCard(data.card);
  return card && (data.status === 'used' || data.status === 'over' || data.status === 'withdrawn')
    ? { status: data.status, card }
    : null;
}

export function parseLook(data: unknown): LookResult {
  if (!isObject(data)) return OTHER;
  const card = staffCard(data.card);
  const maxDrinks = whole(data.max_drinks);
  if (data.status === 'ok' && card && maxDrinks) return { status: 'ok', card, maxDrinks };
  return notHere(data) ?? OTHER;
}

export function parseSwitchOn(data: unknown): SwitchOnResult {
  if (!isObject(data)) return OTHER;
  const card = staffCard(data.card);
  if (data.status === 'on' && card) return { status: 'on', card };
  const maxDrinks = whole(data.max_drinks);
  if (data.status === 'too_many_drinks' && maxDrinks) return { status: data.status, maxDrinks };
  return finished(data) ?? notHere(data) ?? OTHER;
}

export function parseSwitchOff(data: unknown): SwitchOffResult {
  if (!isObject(data)) return OTHER;
  const card = staffCard(data.card);
  if ((data.status === 'off' || data.status === 'not_on') && card) {
    return { status: data.status, card };
  }
  if (data.status === 'not_found') return { status: 'not_found' };
  return finished(data) ?? OTHER;
}

export function parseCards(data: unknown): CardList | CallError {
  if (!isObject(data) || !Array.isArray(data.on) || !Array.isArray(data.used)) return OTHER;
  const cards = (list: unknown[]) => list.flatMap((card) => staffCard(card) ?? []);
  return { status: 'ok', on: cards(data.on), used: cards(data.used) };
}

/** Whose card it is and how it stands. Changes nothing. */
export const lookAtCard = (source: CounterSource, shiftToken: string, code: string) =>
  call(() => source.rpc('staff_card', { p_shift_token: shiftToken, p_code: code }), parseLook);

/** Switches it on, or changes the drinks of one that is on. The same call twice is safe. */
export const switchOnCard = (
  source: CounterSource,
  shiftToken: string,
  code: string,
  drinks: number,
) =>
  call(
    () =>
      source.rpc('staff_switch_on_card', {
        p_shift_token: shiftToken,
        p_code: code,
        p_drinks: drinks,
      }),
    parseSwitchOn,
  );

export const switchOffCard = (source: CounterSource, shiftToken: string, cardId: string) =>
  call(
    () => source.rpc('staff_switch_off_card', { p_shift_token: shiftToken, p_card_id: cardId }),
    parseSwitchOff,
  );

/** The cards that are on, and those used in the last 12 hours. */
export const readCards = (source: CounterSource, shiftToken: string) =>
  call(() => source.rpc('staff_cards', { p_shift_token: shiftToken }), parseCards);

// Copy ------------------------------------------------------------------------------------------

export const printedName = (card: Pick<StaffCard, 'number'>) => `Printed card ${card.number}`;

export const drinkCount = (n: number) => `${n} ${n === 1 ? 'drink' : 'drinks'}`;

/** "6 pm" on the hour, "11:59 pm", or "midnight". */
export function untilText(worksUntil: string | null): string {
  if (!worksUntil) return 'the end of the day';
  const at = new Date(worksUntil);
  if (at.getMinutes() !== 0) return formatTime(at.getTime());
  if (at.getHours() === 0) return 'midnight';
  return formatTime(at.getTime()).replace(':00', '');
}

/** How a card stands, under its name. */
export function cardStanding(card: StaffCard): string {
  const by = card.switchedOnBy ? ` by ${card.switchedOnBy.split(' ')[0]}` : '';
  if (card.state === 'on' && card.drinks) {
    return `On for ${drinkCount(card.drinks)}${by}, until ${untilText(card.worksUntil)}.`;
  }
  if (card.state === 'off') {
    return `Switched off. It can go on again until ${untilText(card.worksUntil)}.`;
  }
  return 'New. Once it is on, it works today only.';
}

/** Whether the visit of a used card can still be taken back. */
export function canUndoCard(card: StaffCard, now: number): boolean {
  return (
    card.visitId !== null &&
    !card.undone &&
    card.usedAt !== null &&
    now - Date.parse(card.usedAt) < UNDO_WINDOW_MS
  );
}

const THROW_AWAY = 'Throw it away and take a new one.';

/** A card that cannot be switched on, or a card that is not one of this café's. */
export function staffCardProblem(
  result: Finished | NotHere | { status: 'not_found' },
  now: number,
): Problem {
  switch (result.status) {
    case 'other_cafe':
      return {
        kind: 'notCommotion',
        title: "Another café's card",
        message: 'This printed card belongs to another café. Use one of your own.',
      };
    case 'not_a_card':
    case 'not_found':
      return {
        kind: 'notCommotion',
        title: 'Not a card we know',
        message: 'This printed card is not on Commotion. Take another one.',
      };
    case 'used': {
      const { card } = result;
      const at = card.usedAt ? ` at ${formatTime(Date.parse(card.usedAt))}` : '';
      const undo = canUndoCard(card, now)
        ? ' To take the punches back, open Printed cards on the scanner.'
        : '';
      return {
        kind: 'used',
        title: 'Card already used',
        message: `${printedName(card)} was used${at}. ${THROW_AWAY}${undo}`,
      };
    }
    case 'over':
      return {
        kind: 'stale',
        title: 'Card is out of date',
        message: `Its day is over and nobody used it. ${THROW_AWAY}`,
      };
    case 'withdrawn':
      return {
        kind: 'stale',
        title: 'Card was withdrawn',
        message: `The Commotion team stopped this batch of cards. ${THROW_AWAY}`,
      };
  }
}

/** Asking about a card needs an answer: nothing is kept to send later. */
export function cardConnectionProblem(kind: string): Problem {
  return kind === 'network'
    ? {
        kind: 'offline',
        title: 'No connection',
        message:
          'A printed card can only be switched on with a connection. Nothing was switched on. Check the connection, then try again.',
      }
    : {
        kind: 'other',
        title: 'Something went wrong',
        message: 'Nothing was switched on. Try again.',
      };
}

/** Switching on got no answer. It may be on, so it says what is safe. */
export const switchOnFailed = (kind: string) =>
  kind === 'network'
    ? 'No connection. Do not hand the card out yet. Tap again when you are back online.'
    : 'Something went wrong. Do not hand the card out yet. Tap again.';

export const switchOffFailed = (kind: string) =>
  kind === 'network'
    ? 'No connection. The card may still be on. Tap Switch off again.'
    : 'Something went wrong. The card may still be on. Tap Switch off again.';

export const cardTooManyDrinks = (maxDrinks: number) =>
  `This café allows up to ${maxDrinks} drinks on one card. Check the number and try again.`;

const whose = (card: StaffCard) => (card.customer ? shortName(card.customer) : 'this customer');

export const cardUndoTitle = (card: StaffCard) =>
  `Undo ${punchCount(card.drinks ?? 1)} for ${whose(card)}?`;
