// The catalogue part: what the invented cafés are doing.
import type { SimEvent } from './communities';

export type CataloguePart = {
  events: SimEvent[];
  /** The events each person is going to, until S3 brings RSVPs. */
  going: Record<string, string[]>;
  /** Cafés shown as new, with under 5 reviews (board 4d shows Grove so). */
  newCafes: string[];
};
