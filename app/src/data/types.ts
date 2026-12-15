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
    /** That challenge's name, for the card on the map: "Late shift". */
    challengeTitle?: string;
    /** The walk from where the customer is; null with location off. */
    walkMinutes: number | null;
    /** Average stars from reviews, 1 to 5; null with no reviews. */
    rating: number | null;
    /** Reviews from verified visits. A café is ranked from 5 (see lib/cafe). */
    reviews: number;
    /** Its place per neighbourhood and in the city; null until it is ranked. */
    rank: CafeRank | null;
  };

/** "#2 in Gulberg · #14 in Lahore". Rank is never paid for. */
export type CafeRank = { area: string; inArea: number; inCity: number };

export type Explore = {
  /** The neighbourhood being browsed. */
  area: string;
  city: string;
  /** Where the customer is; null with location off. */
  position: Place | null;
  /** Minutes after midnight, now. */
  clock: number;
  /** Every café near enough to show, in no particular order. */
  cafes: MapCafe[];
  /** Community events at these cafés from today to the end of the week (Events on, C1a to C1c). */
  events: MapEvent[];
};

/** A community event at a partner café, as the Explore map shows it. */
export type MapEvent = {
  id: string;
  cafeId: string;
  community: { id: string; name: string; kind: string };
  /** Days from today: 0 is today. */
  day: number;
  /** Minutes after midnight. */
  starts: number;
  ends: number;
  going: number;
  /** Places, 4 to 60 (CLAUDE.md, Events). */
  capacity: number;
};

/**
 * Preview only: which invented moment Explore shows. The café states (canvas 4b to 4f) move the
 * clock or the customer: Grove closing soon, closed, new, or the customer standing in it.
 */
export type ExploreScenario =
  | 'default'
  | 'nothingOpen'
  | 'locationOff'
  | 'closingSoon'
  | 'closed'
  | 'newCafe'
  | 'here'
  | 'hereClosed'
  | 'eventsTwo'
  | 'eventsNone';

export const EXPLORE_SCENARIOS: readonly ExploreScenario[] = [
  'default',
  'nothingOpen',
  'locationOff',
  'closingSoon',
  'closed',
  'newCafe',
  'here',
  'hereClosed',
  'eventsTwo',
  'eventsNone',
];

/** A neighbourhood with partner cafés, and how many it has (canvas 5b: "Gulberg III, 12 cafés"). */
export type Neighbourhood = { name: string; cafes: number };

/** Which cafés a ranked list holds: the customer's own neighbourhood, one named, or the city. */
export type ListScope = { kind: 'nearby' } | { kind: 'area'; area: string } | { kind: 'city' };

/**
 * A ranked list of cafés (canvas 5a). Cafés are ranked per neighbourhood and per city from
 * verified visitors' reviews; rank is never paid for (CLAUDE.md, Ranking).
 */
export type RankedCafes = {
  /** The neighbourhood ranked; null when the list is the whole city. */
  area: string | null;
  city: string;
  /** Minutes after midnight, now. */
  clock: number;
  /** Where the customer is; null with location off. */
  position: Place | null;
  /**
   * The ranked cafés best first, by place in the neighbourhood (or the city), then the cafés too
   * new to rank, the most reviewed first.
   */
  cafes: MapCafe[];
};

/** What a search for cafés or neighbourhoods finds (canvas 5b, and 5c when it finds nothing). */
export type CafeSearch = {
  query: string;
  /** The whole city, when the search is empty or names it: "All of Lahore". */
  city: Neighbourhood | null;
  /** Neighbourhoods whose names match, the most cafés first; every one when the search is empty. */
  neighbourhoods: Neighbourhood[];
  /** Every café in the first neighbourhood found, best ranked first; null when none was found. */
  inArea: { area: string; cafes: MapCafe[] } | null;
  /** Cafés whose names match, best ranked in the city first, leaving out those in `inArea`. */
  named: MapCafe[];
  /** Minutes after midnight, now. */
  clock: number;
};

/** A review from a verified visit, as the café page shows it. */
export type CafeReview = {
  id: string;
  name: string;
  initials: string;
  /** The verified visit the review belongs to (ISO). */
  visitedAt: string;
  /** Overall, 1 to 5. */
  stars: number;
  text: string;
  /** The café's reply, if it wrote one. */
  reply: string | null;
};

/** What the full café page adds to the map's facts (canvas 4e). */
export type CafeDetails = {
  description: string | null;
  address: string;
  /** Captions of marked placeholders, until the café supplies its own photos. */
  photos: string[];
  /** Opening hours by days, as the café gives them; `today` marks the row for today. */
  week: { days: string; hours: string; today: boolean }[];
  /** The café's own words, for example "6 punches = 1 standard drink". */
  rewardText: string;
  /** Average stars for each part; null until it has reviews. */
  scores: { coffee: number; atmosphere: number; service: number } | null;
  /** Review tags and how many reviews chose each. */
  tags: { label: string; count: number }[];
  /** The latest reviews, newest first. */
  reviews: CafeReview[];
};

/** Everything the full café page shows: the café as the map knows it, the moment, and more. */
export type CafePage = {
  cafe: MapCafe;
  /** Minutes after midnight, now. */
  clock: number;
  /** Where the customer is; null with location off. */
  position: Place | null;
  details: CafeDetails;
};

/**
 * The check-in pass at one café (canvas 7a): who is checking in, the card a scan punches, and the
 * code. The code's text sits behind the data layer: invented in S1, and in M5 the real pass,
 * `caffe1:<device_id>:<code>` from the phone's own secret (see "The check-in pass" in
 * supabase/README.md), without the screen changing.
 */
export type CheckInPass = {
  cafe: Cafe;
  /** The customer's name, as the barista sees it. */
  customerName: string;
  /** The customer's card at this café's brand; null before their first punch here. */
  card: PunchCard | null;
  /** XP one drink adds to the season, for the line under the code. Never punches. */
  xpPerDrink: number;
  /**
   * The QR code's text for one 30-second code window, counted from 1970 (see lib/checkIn).
   * Works offline: the phone needs only its clock.
   */
  codeFor(window: number): string;
};

/** A visit the barista recorded by scanning the pass (canvas 7b). Punches and XP stay apart. */
export type CheckInVisit = {
  cafe: Cafe;
  /** The first name of the barista who confirmed it. */
  confirmedBy: string;
  /** When the barista confirmed it (ISO). */
  at: string;
  /** Punches the visit added. Past a full card they go on a new card. */
  punches: number;
  /** The card before the visit. */
  card: { slots: number; punchesBefore: number };
  /** What a full card gives, in the café's words: "1 standard drink". */
  rewardItem: string;
  xp: {
    /** XP the same visit added to the season. */
    added: number;
    /** The season's XP after the visit. */
    seasonTotal: number;
    /** The place above and how much XP it is ahead; null at the top or hidden from boards. */
    ahead: { rank: number; xp: number } | null;
  };
};

/**
 * Preview only: what the invented barista does once the pass is showing. `none` never scans;
 * the others scan Grove's card at 4 of 6 a moment later: one drink, two (the card fills, as
 * board 7b draws), or three (the card fills and one punch goes on a new card).
 */
export type CheckInScenario = 'none' | 'punch' | 'full' | 'newCard';

export const CHECK_IN_SCENARIOS: readonly CheckInScenario[] = ['none', 'punch', 'full', 'newCard'];

/**
 * A café brand: one café, or a chain whose cafés share one punch card. Punches and rewards belong
 * to the brand, and a reward is used at any of its cafés (D48).
 */
export type Brand = {
  id: string;
  name: string;
  /** The short name, as on "Grove's rules". */
  shortName: string;
  /** Every café of the brand, nearest first. A single café has one. */
  cafes: Cafe[];
};

/** A reward a full card made, ready to use at any café of its brand (D48). */
export type WalletReward = {
  id: string;
  /** What it gives, in the café's words when the card filled: "1 standard drink". */
  item: string;
  /** When the card filled (ISO). */
  earnedAt: string;
  /** When it stops working (ISO): 90 days after it was earned (see lib/wallet). */
  expiresAt: string;
  /** The café whose visit filled the card. */
  cafe: Cafe;
};

/** A visit that punched a card, as the card's history lists it. */
export type CardVisit = {
  id: string;
  /** When the barista confirmed it (ISO). */
  at: string;
  punches: number;
  /** The barista's first name; null where none is shown. */
  by: string | null;
  /** The visit at the counter that started the card. */
  joined: boolean;
  /** Where it was: for a chain, one of its cafés. */
  cafe: Cafe;
};

/**
 * A customer's punch card at one brand, as Wallet shows it (canvas 8a to 8c). A full card turns
 * into a reward and starts again, so `punches` is always below `slots`; a reward kept for later
 * stays in `rewards` while new drinks punch the new card.
 */
export type WalletCard = {
  brand: Brand;
  /** Set by the café, 6 to 12. */
  slots: number;
  /** Punches on the card now. */
  punches: number;
  /** The café's own words, for example "6 punches = 1 standard drink". */
  rewardText: string;
  /** What a full card gives, in the café's words: "1 standard drink". */
  rewardItem: string;
  /** The café's note on what the reward covers, if it wrote one. */
  rewardNote: string | null;
  /** When the card was started (ISO). */
  joinedAt: string;
  /** Rewards ready to use: not used and not expired. */
  rewards: WalletReward[];
  /** Every visit that punched this card, newest first. */
  history: CardVisit[];
  /** The walk to the brand's nearest café; null with location off. */
  walkMinutes: number | null;
  /** Where the brand's nearest café is, for Route to Google Maps; null where it is not known. */
  place: { lat: number; lon: number } | null;
};

/** Every punch card the customer holds (canvas 8a). */
export type Wallet = { cards: WalletCard[] };

/**
 * The code a barista scans to redeem a reward (canvas 8d). Its text sits behind the data layer,
 * as the check-in pass's does: invented in S1, and in M5 whatever the server's redeem needs.
 * Nothing on the phone redeems a reward; only the barista's scan does.
 */
export type RedeemPass = {
  card: WalletCard;
  reward: WalletReward;
  /** The QR code's text for one 30-second code window (see lib/checkIn). */
  codeFor(window: number): string;
  /**
   * Four digits to read out when the scan fails, for one window. Invented: the server has no
   * read-out code yet.
   */
  readOutFor(window: number): string;
};

/**
 * Preview only: which invented wallet shows. `returning` is Ayesha's four cards (canvas 8a);
 * `firstDay` is Hira's one card, just started at the counter; `filled` and `filledAndNew` are
 * Ayesha's after the check-in boards' scan fills her Grove card with two drinks or three (7b).
 */
export type WalletScenario = 'returning' | 'firstDay' | 'filled' | 'filledAndNew';

export const WALLET_SCENARIOS: readonly WalletScenario[] = [
  'returning',
  'firstDay',
  'filled',
  'filledAndNew',
];
