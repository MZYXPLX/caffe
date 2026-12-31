// "Ask for a punch card here" (docs/LAUNCH-FLOWS.md, flow 5): once per person and café. When the café
// gets its card, everybody who asked is told.

/** Why asking did nothing: nobody signed in, no café people can see, or it has a card by now. */
export type CardAskRefusal = 'signed_out' | 'not_found' | 'has_card';
export type CardAskAnswer =
  /** Every café the person asked for, this one too: also when they had asked before. */
  { ok: true; cafeIds: string[] } | { ok: false; reason: CardAskRefusal };

export type CardAsksSource = {
  /** The cafés this person asked for, to keep as a set. Null with nobody signed in. */
  mine(): Promise<string[] | null>;
  /** Asks for a card at a café without one (lib/cafe `hasCard`). Throws when it did not get there. */
  ask(cafeId: string): Promise<CardAskAnswer>;
};

export const emptyCardAsks: CardAsksSource = {
  mine: async () => null,
  ask: async () => ({ ok: false, reason: 'signed_out' }),
};
