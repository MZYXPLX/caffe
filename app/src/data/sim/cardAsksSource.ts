// Asking for a punch card in the simulated world. Every invented café on the map has a card, so a screen
// is tried with one that has none (lib/cafe `hasCard`); any other id is a café nobody can see.
import { hasCard } from '../../lib/cafe';
import type { CardAskAnswer, CardAsksSource } from '../types/cardAsks';
import { cafeById } from './read/view';
import { changePerson, personOf } from './rules/person';
import { actOnWorld, loadWorld } from './store';

export const simCardAsks: CardAsksSource = {
  async mine() {
    const { auth, person } = await loadWorld();
    return auth.session ? (personOf(person, auth.session.userId).cardAsks ?? []) : null;
  },
  ask: (cafeId) =>
    actOnWorld<CardAskAnswer>(({ auth, person }) => {
      const me = auth.session?.userId;
      if (!me) return { patch: null, result: { ok: false, reason: 'signed_out' } };
      const asked = personOf(person, me).cardAsks ?? [];
      if (asked.includes(cafeId)) return { patch: null, result: { ok: true, cafeIds: asked } };
      const cafe = cafeById(cafeId);
      if (!cafe || hasCard(cafe)) {
        return { patch: null, result: { ok: false, reason: cafe ? 'has_card' : 'not_found' } };
      }
      const cafeIds = [...asked, cafeId];
      return {
        patch: { person: changePerson(person, me, { cardAsks: cafeIds }) },
        result: { ok: true, cafeIds },
      };
    }),
};
