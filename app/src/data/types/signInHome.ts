// Sign-in and Home (pages 6 and 7).
import type { Cafe, Place } from './cafes';
import type { EventAudience } from './communities';
import type { Challenge, ChallengeSuggestion, Season } from './season';
import type { KnownPunchCard, PunchCard, ReadyReward } from './wallet';

/** What a customer added at the counter sees from the invite link (canvas 1a, 1b and 1d). */
export type CounterInvite = {
  id: string;
  card: KnownPunchCard;
  /** XP the same visit earned on the leaderboard. Never punches. */
  xpEarned: number;
};

/** The next event the person goes to or hosts (7.1, 7.36), until it ends. */
export type HomeEvent = {
  id: string;
  title: string;
  /** Its mark is found by the id (communityMarks.ts). */
  community: { id: string; name: string };
  cafe: Cafe;
  /** Where the café is. Null when only the day is known. */
  place: Place | null;
  startsAt: string;
  endsAt: string;
  audience: EventAudience;
  /**
   * Only the day and the city or neighbourhood are known, as in EventCard: from a copy, or, with
   * `verification`, because this person is not verified ("Verify to see where").
   */
  dayOnly?: boolean;
  verification?: 'needed' | null;
  /** They organise it, so there is no ticket: it opens the organiser's page of the event. */
  hosting: boolean;
  /** There is a ticket to open, as in EventCard. */
  ticket: boolean;
  /** "You're in": there is nothing left to show at the door. */
  checkedIn: boolean;
};

/**
 * Everything Home shows (canvas 2 and 2b). A part with nothing to show is null or empty. Where the person
 * is checked in, and which friends are out, is asked beside it and never kept (useCheckIn.ts).
 */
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
  /** Null while only a copy is known. */
  rewards: ReadyReward[] | null;
  event: HomeEvent | null;
  cards: PunchCard[];
  /** The first day (7.2): no card, visit, friend or event yet. */
  newOnes: boolean;
  challenge: Challenge | null;
  /** Challenges under way, the shown one included. */
  challengeCount: number;
  /** A challenge to start, when none is under way. */
  suggestion: ChallengeSuggestion | null;
  season: Season | null;
};
