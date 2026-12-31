// The ends of sentences that name XP beside punches and rewards, and what they say while the
// leaderboard is hidden.
import { LEADERBOARD_SHOWN } from './firstVersion';

/** What an account keeps, after "Your punches" or "Your cards". */
export const AND_REWARDS = LEADERBOARD_SHOWN ? ', rewards and XP' : ' and rewards';

/** What staff cannot earn where they work. */
export const PUNCHES_OR_XP = LEADERBOARD_SHOWN ? 'punches or XP' : 'punches';

/** After "Only the punches move", when an order's punches are shared. */
export const STAYS_WITH_YOU = LEADERBOARD_SHOWN
  ? 'The XP from this order stays with you.'
  : 'The visit stays yours.';
