// One-time cards as the team_ functions return them (docs/contracts/one-time-cards.md), and what the
// print sheets say.

import { text, wholeNumber, type FormSource, type Parsed } from './validation/form';

/** What the plain code on tables and the counter opens: the right store. */
export const GET_LINK = 'https://thecommotion.app/get';

export const cardLink = (code: string) => `https://thecommotion.app/c/${code}`;

export type CardBatch = {
  id: string;
  /** The numbers printed on its first and last card. */
  first: number;
  last: number;
  made_at: string;
  made_by: string | null;
  /** Never switched on, or switched off again today. */
  unused: number;
  on: number;
  used: number;
  /** Switched on, and nobody used them that day. */
  over: number;
  withdrawn_at: string | null;
  withdrawn_by: string | null;
};

export type PrintedCard = { number: number; code: string };

/** The answer of team_make_cards: the only time the codes can be read. */
export type MadeCards = {
  batch: CardBatch;
  cafe: { id: string; name: string };
  cards: PrintedCard[];
};

export const CARDS_PER_PAGE = 8;
export const TABLE_CODES_PER_PAGE = 4;
export const CARDS_MAX = 200;

export function parseCardCount(form: FormSource): Parsed<{ count: number }> {
  const count = wholeNumber(text(form, 'count'));
  if (count === null || count < 1 || count > CARDS_MAX) {
    return { ok: false, errors: { count: `Enter a number from 1 to ${CARDS_MAX}.` } };
  }
  return { ok: true, data: { count } };
}

/** A list in pages of a print sheet. */
export function pagesOf<T>(items: T[], perPage: number): T[][] {
  const pages: T[][] = [];
  for (let at = 0; at < items.length; at += perPage) pages.push(items.slice(at, at + perPage));
  return pages;
}

/** "Card 7" or "Cards 1 to 24". */
export function batchName(batch: Pick<CardBatch, 'first' | 'last'>): string {
  return batch.first === batch.last
    ? `Card ${batch.first}`
    : `Cards ${batch.first} to ${batch.last}`;
}
