// A price written with a new event and refused after the event went to the café: kept in memory until
// it is saved, so that nobody types it twice. It holds an account, so it is never in a link or saved.
import type { PriceTerms } from '../../data';

let kept: { eventId: string; terms: PriceTerms } | null = null;

export const keepPrice = (eventId: string, terms: PriceTerms): void => {
  kept = { eventId, terms };
};
export const keptPrice = (eventId: string): PriceTerms | null =>
  kept?.eventId === eventId ? kept.terms : null;
export const forgetPrice = (): void => {
  kept = null;
};
