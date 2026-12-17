// Sign-in and Home (pages 6 and 7).
import type { Cafe, Place } from './cafes';
import type { CommunityMark, NextEvent } from './communities';
import type { Challenge, ChallengeSuggestion, Season } from './season';
import type { PunchCard, ReadyReward } from './wallet';

/** What a customer added at the counter sees from the invite link (canvas 1a, 1b and 1d). */
export type CounterInvite = {
  id: string;
  card: PunchCard;
  /** XP the same visit earned on the leaderboard. Never punches. */
  xpEarned: number;
};

/** A community's invite link, as 6.8 shows it before anyone signs in. */
export type CommunityInvite = { code: string; community: CommunityMark };

/** Everything Home shows (canvas 2 and 2b). A part with nothing to show is null or empty. */
export type Home = {
  customer: { firstName: string; initials: string; area: string; newNotifications: number };
  /**
   * The nearest café and the customer's card there. Within 150 m Home offers Check in; further
   * away, Route to it (7.1), so it carries where it is and the walk.
   */
  nearby: {
    cafe: Cafe;
    distanceMetres: number;
    card: PunchCard | null;
    place: Place;
    walkMinutes: number | null;
  } | null;
  rewards: ReadyReward[];
  nextEvent: NextEvent | null;
  cards: PunchCard[];
  /** How far off the very first reward is, until one has been earned. */
  firstReward: { cafeName: string; punchesAway: number } | null;
  challenge: Challenge | null;
  /** Challenges under way, the shown one included. */
  challengeCount: number;
  /** A challenge to start, when none is under way. */
  suggestion: ChallengeSuggestion | null;
  season: Season | null;
};
