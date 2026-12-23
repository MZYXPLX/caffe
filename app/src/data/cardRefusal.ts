// use_card's answers that record nothing (docs/contracts/one-time-cards.md, "For the app"), read the
// same way from the server and from the simulated world.
import type { PrintedCardRefusal } from './types';

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const AT_A_CAFE = ['not_on', 'used', 'over', 'withdrawn', 'undone', 'staff_here'] as const;

/** Throws on an answer it does not know: the screen then offers the same card again. */
export function cardRefusalOf(data: unknown): PrintedCardRefusal {
  if (isObject(data)) {
    const status = AT_A_CAFE.find((known) => known === data.status);
    if (status) {
      const name = isObject(data.cafe) && typeof data.cafe.name === 'string' ? data.cafe.name : '';
      return { status, cafeName: name || 'the café' };
    }
    if (data.status === 'not_a_card') return { status: 'not_a_card' };
    if (data.status === 'too_many_tries') {
      const at = data.try_again_at;
      return { status: 'too_many_tries', tryAgainAt: typeof at === 'string' ? at : null };
    }
  }
  throw new Error('Unknown answer to a printed card');
}
