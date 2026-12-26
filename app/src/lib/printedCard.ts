// The printed one-time card (docs/contracts/one-time-cards.md): what its QR code holds, and the words
// for it on both sides. All pure, so it is tested. Whether a card is still good is never worked out
// here: only the server knows.
import type { PrintedCardRefusal } from '../data/types';
import { clock } from './dates';
import { PUNCHES_OR_XP } from './xpWords';

/** The same pattern as the server's: the whole link, or the code alone, in capitals or not. */
const CARD = /^(?:https?:\/\/(?:www\.)?thecommotion\.app\/c\/)?([0-9a-f]{32})\/?(?:[?#].*)?$/i;

/** The code of a printed card in what the camera read, or null when it is anything else. */
export function cardCodeOf(text: string | null | undefined): string | null {
  return CARD.exec((text ?? '').trim())?.[1]?.toLowerCase() ?? null;
}

/** The app's page for a card, the same path as the link in its QR code. */
export const cardLinkPath = (code: string) => `/c/${encodeURIComponent(code)}`;

/** Where the customer scans a card with the app's own camera. */
export const SCAN_CARD = '/scan-card';

export type CardProblem = {
  title: string;
  body: string;
  /** What the main button does: the same card again, or another scan. Left out, there is only Close. */
  next?: 'retry' | 'scan';
};

/** Why a card gave no punches, in plain words. It never says who used it. */
export function cardProblem(refusal: PrintedCardRefusal): CardProblem {
  switch (refusal.status) {
    case 'not_on':
      return {
        title: 'This card is not switched on',
        body: `Ask the staff at ${refusal.cafeName} to switch it on, then try again.`,
        next: 'retry',
      };
    case 'used':
      return {
        title: 'This card was already used',
        body: `Each printed card works once. If it came with your bill, tell the staff at ${refusal.cafeName}.`,
      };
    case 'over':
      return {
        title: 'This card is out of date',
        body: `A printed card works only on the day it comes with your bill. Ask the staff at ${refusal.cafeName} for help.`,
      };
    case 'withdrawn':
      return {
        title: 'This card no longer works',
        body: `It was stopped before anyone used it. Ask the staff at ${refusal.cafeName} for another one.`,
      };
    case 'undone':
      return {
        title: 'These punches were taken back',
        body: `The staff at ${refusal.cafeName} undid this card. If that is not right, ask them.`,
      };
    case 'staff_here':
      return {
        title: 'You work here',
        body: `Staff cannot earn ${PUNCHES_OR_XP} at their own café. This card still works for a customer of ${refusal.cafeName}.`,
      };
    case 'not_a_card':
      return {
        title: 'This is not a card we know',
        body: 'Scan the code on the printed card again, or ask the staff for help.',
        next: 'scan',
      };
    case 'too_many_tries':
      return {
        title: 'Too many tries',
        body: refusal.tryAgainAt
          ? `Nothing was added. Try again after ${clock(new Date(refusal.tryAgainAt))}.`
          : 'Nothing was added. Try again in an hour.',
      };
  }
}

/** No answer came. The punches may be on the card already, so it does not say that they are not. */
export const NO_CARD_ANSWER: CardProblem = {
  title: 'No answer yet',
  body: 'Check your connection and try again with the same card. Punches are never added twice.',
  next: 'retry',
};
