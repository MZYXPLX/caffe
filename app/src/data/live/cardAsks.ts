// Asking for a punch card at a café without one, on the server (supabase/README.md, "Asking for a punch
// card, and giving one"). Every rule is the server's: this file only words the question.
import type { TypedSupabaseClient } from '../../lib/supabase';
import type { CardAskRefusal, CardAsksSource } from '../types/cardAsks';

/** By the code. 55000 has one meaning here: the café has a card. */
const REFUSALS: Record<string, CardAskRefusal> = {
  '42501': 'signed_out',
  P0002: 'not_found',
  '55000': 'has_card',
};

export function liveCardAsks({
  client,
  signedInUser,
  cardAsksChanged,
  cafesChanged,
}: {
  client: () => TypedSupabaseClient | null;
  signedInUser: (db: TypedSupabaseClient) => Promise<string | null>;
  /** The screens that show whether the person asked read again. */
  cardAsksChanged: () => void;
  /** It got its card in the meantime, or is gone: the map and the page read the café again. */
  cafesChanged: () => void;
}): CardAsksSource {
  async function signedIn(): Promise<TypedSupabaseClient | null> {
    const db = client();
    return db && (await signedInUser(db)) ? db : null;
  }

  return {
    async mine() {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('my_card_asks');
      if (error) throw error;
      return data;
    },
    async ask(cafeId) {
      const db = await signedIn();
      if (!db) return { ok: false, reason: 'signed_out' };
      const { data, error } = await db.rpc('ask_for_card', { p_cafe_id: cafeId });
      if (error) {
        const reason = REFUSALS[error.code];
        if (!reason) throw error;
        if (reason !== 'signed_out') cafesChanged();
        return { ok: false, reason };
      }
      cardAsksChanged();
      return { ok: true, cafeIds: data };
    },
  };
}
