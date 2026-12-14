// The shapes screens read. They say what a screen needs, not how the server stores it, so the
// invented source and the server source (M5 to M11) can both fill them.

export type Cafe = {
  id: string;
  name: string;
  /** Neighbourhood, for example "Gulberg III". */
  area: string;
  city: string;
  /** The short name, as on "Check in at Grove". */
  shortName: string;
};

/** A customer's punch card at one café brand. Punches and XP are separate currencies. */
export type PunchCard = {
  cafe: Cafe;
  /** Set by the café, 6 to 12. */
  slots: number;
  /** Punches on the card now. */
  punches: number;
  /** The café's own words, for example "6 punches = 1 free drink". */
  rewardText: string;
  /** When the card was started (ISO), where a screen says so. */
  joinedAt?: string;
};

/** What a customer added at the counter sees from the invite link (canvas 1a, 1b and 1d). */
export type CounterInvite = {
  id: string;
  card: PunchCard;
  /** XP the same visit earned on the leaderboard. Never punches. */
  xpEarned: number;
};

/** "Check in" is offered only this close to a café (CLAUDE.md, Check-in). */
export const CHECK_IN_RADIUS_METRES = 150;

/** A reward that is ready to claim at a café brand. */
export type ReadyReward = {
  id: string;
  cafe: Cafe;
  /** The café's own words, for example "1 free drink". */
  item: string;
  walkMinutes: number;
};

/** The next event the customer is going to. */
export type NextEvent = {
  id: string;
  title: string;
  community: string;
  cafe: Cafe;
  startsAt: string;
};

/** A challenge under way. XP only, never punches. */
export type Challenge = {
  id: string;
  title: string;
  xp: number;
  done: number;
  goal: number;
  /** What is counted, plural: "neighbourhoods". */
  unit: string;
  endsAt: string;
};

export type ChallengeSuggestion = { id: string; title: string; note: string; xp: number };

export type Season = {
  city: string;
  endsAt: string;
  /** Null until the customer is on the board. */
  standing: {
    rank: number;
    xp: number;
    /** The place above and how much XP it is ahead; null at the top. */
    ahead: { rank: number; xp: number } | null;
  } | null;
};

/** Everything Home shows (canvas 2 and 2b). A part with nothing to show is null or empty. */
export type Home = {
  customer: { firstName: string; initials: string; area: string; newNotifications: number };
  /** The nearest café and the customer's card there. */
  nearby: { cafe: Cafe; distanceMetres: number; card: PunchCard | null } | null;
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

/** Preview only: which invented customer Home shows. */
export type HomeScenario = 'returning' | 'firstDay' | 'away';

/** A spot on the ground in Lahore, in degrees. */
export type Place = { lat: number; lon: number };

/** A café as the map shows it, with what it means to this customer. */
export type MapCafe = Cafe &
  Place & {
    /** Opening hours in minutes after midnight. */
    opens: number;
    closes: number;
    /** Slots on this café's punch card. */
    slots: number;
    /** Punches on the customer's card here; null if they hold none. */
    punches: number | null;
    /** A visit here counts toward a challenge the customer has under way. */
    challenge: boolean;
    /** The walk from where the customer is; null with location off. */
    walkMinutes: number | null;
  };

/** A neighbourhood's name, for the map zoomed out. */
export type AreaName = Place & { name: string };

export type Explore = {
  /** The neighbourhood being browsed. */
  area: string;
  city: string;
  /** Where the customer is; null with location off. */
  position: Place | null;
  /** The middle of the area being browsed, for when there is no position. */
  centre: Place;
  /** Minutes after midnight, now. */
  clock: number;
  cafes: MapCafe[];
  areas: AreaName[];
};

/** Preview only: which invented moment Explore shows. */
export type ExploreScenario = 'default' | 'nothingOpen' | 'locationOff';
