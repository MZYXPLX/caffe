// Invented seasons and challenges (page 11): the parts of Home that later steps make live (S4),
// as fixed invented data per person until then: Ayesha's challenge under way (board 7.1), and the
// suggestion everyone else sees (board 7.2). Dates follow the world's clock.
import type { Challenge, ChallengeSuggestion } from '../types';

/** Midnight at the end of the month `now` is in. */
export function endOfMonth(now: Date): string {
  return new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59).toISOString();
}

/** What a person has under way, by their account id. */
type Challenges = {
  shown: Omit<Challenge, 'endsAt'>;
  count: number;
  /** The cafés a visit to counts toward one of them, with that challenge's name. */
  cafes: Record<string, string>;
};

const UNDER_WAY: Record<string, Challenges> = {
  ayesha: {
    shown: {
      id: 'five-neighbourhoods',
      title: 'Visit cafés in 5 neighbourhoods this month',
      xp: 150,
      done: 3,
      goal: 5,
      unit: 'neighbourhoods',
    },
    count: 3,
    cafes: { 'grove-coffee': 'Late shift', nightjar: 'Late shift', sable: 'Late shift' },
  },
};

export function challengeFor(userId: string, now: Date): Challenge | null {
  const got = UNDER_WAY[userId];
  return got ? { ...got.shown, endsAt: endOfMonth(now) } : null;
}

export function challengeCountFor(userId: string): number {
  return UNDER_WAY[userId]?.count ?? 0;
}

/** The cafés a visit to counts toward a challenge the person has under way. */
export function challengeCafesFor(userId: string | null): ReadonlyMap<string, string> {
  return new Map(Object.entries((userId && UNDER_WAY[userId]?.cafes) || {}));
}

/** A challenge to start, for anyone with none under way (board 2b). */
export const SUGGESTION: ChallengeSuggestion = {
  id: 'three-cafes',
  title: 'Try 3 partner cafés this month',
  note: 'Juniper and Lantern are both within a 10 min walk.',
  xp: 100,
};
