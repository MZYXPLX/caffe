// Seasons, XP and challenges (page 11). XP is status only and never spent. A season is one
// calendar month in one city, and XP starts again at 0 with each.
import type { MapCafe } from './cafes';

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
  /** Whether the customer has ever checked in, this season or before. */
  checkedIn: boolean;
  /** Null until the customer is on the board. */
  standing: {
    rank: number;
    xp: number;
    /** The place above and how much XP it is ahead; null at the top. */
    ahead: { rank: number; xp: number } | null;
  } | null;
};

/** A season's id in routes: its month, "2026-12". */
export type SeasonId = string;

/** One place on a board. A person who hides from boards is named "A Commotion member" to others. */
export type BoardPlace = {
  rank: number;
  /** As others see it, except on your own row. */
  name: string;
  /** Hidden from public boards, and not you. */
  hidden: boolean;
  you: boolean;
  xp: number;
};

/** The customer's own row on 11.1. */
export type BoardYou =
  /** On the board. `ahead` is the nearest place with more XP, and how far ahead it is. */
  | {
      kind: 'ranked';
      place: BoardPlace;
      ahead: { rank: number; xp: number } | null;
    }
  /** No XP yet this season: "Check in once to join". */
  | { kind: 'notYet'; name: string };

/** 11.1 Leaderboard, people. */
export type SeasonPeople = {
  id: SeasonId;
  city: string;
  /** "December". */
  month: string;
  /** ISO, the season's last minute. */
  endsAt: string;
  /** Whole days left after today; 0 on the last day. */
  daysLeft: number;
  /** Places 1 to 3, best first. */
  top: BoardPlace[];
  /**
   * Under the top three, best first: up to 49 places above you and 50 below, you among them. With
   * no XP yet it is the last 49 places. Nobody in the top three is in it (D99).
   */
  list: BoardPlace[];
  /** Null when nobody is signed in, and in a past month you earned no XP in. */
  you: BoardYou | null;
  /** How many people are on the board. */
  people: number;
};

/** One step of a challenge: a neighbourhood, a café, a morning. */
export type ChallengeStep = {
  label: string;
  /** Where and when it was earned, "Grove · 24 Dec"; null while it is still to do. */
  earned: string | null;
};

/** A challenge as 11.3 lists it and 11.4 shows it. */
export type SeasonChallenge = {
  id: string;
  /** "Visit cafés in 4 neighbourhoods this month". */
  title: string;
  /** For 11.4's heading: "Visit cafés in 4 neighbourhoods". */
  shortTitle: string;
  xp: number;
  done: number;
  goal: number;
  /** What is counted, plural and singular: "neighbourhoods", "neighbourhood". */
  unit: string;
  unitOne: string;
  /** ISO: when it was completed, and its XP paid; null while under way. */
  completedAt: string | null;
  /** ISO, the season's end: unfinished challenges close with it. */
  endsAt: string;
};

/** 11.3 Challenges. */
export type SeasonChallenges = {
  id: SeasonId;
  month: string;
  /** Under way first, the furthest along first; finished ones at the end. */
  challenges: SeasonChallenge[];
  /** XP the finished ones paid. */
  xpEarned: number;
};

/** A café that still counts toward a challenge, as 11.4 lists it. */
export type CountingCafe = {
  cafe: MapCafe;
  /** Minutes on foot; null with location off. */
  walkMinutes: number | null;
  /** On the Explore map, near the customer; cafés further away open their page instead. */
  onMap: boolean;
};

/** 11.4 One challenge. */
export type ChallengeDetail = {
  challenge: SeasonChallenge;
  steps: ChallengeStep[];
  /** The nearest cafés that still count, up to three; none once it is complete. */
  cafes: CountingCafe[];
};

/** One finished season as 11.5 lists it and 11.6 shows it. */
export type SeasonResult = {
  id: SeasonId;
  city: string;
  /** "November". */
  month: string;
  /** ISO, the first and last minutes of the month. */
  startsAt: string;
  endsAt: string;
  rank: number;
  xp: number;
  /** How many were on the board. */
  people: number;
  topXp: number;
  top: BoardPlace[];
  cafes: number;
  challenges: number;
  events: number;
  /** The season before, if the customer was on its board. */
  before: { month: string; rank: number } | null;
  /** Better than every season before. */
  best: boolean;
  /** The month after: "See the January season". */
  nextMonth: string;
};

/** 11.5 Past seasons. */
export type PastSeasons = {
  /** Newest first. */
  seasons: SeasonResult[];
  /** Null before the first finished season. */
  bestRank: number | null;
  /** Challenges completed in every season, this one too. */
  challengesDone: number;
  /** ISO: the day the customer first earned XP; null if never. */
  joinedOn: string | null;
  /** The season now, which moves here when it ends. */
  current: { month: string; endsAt: string };
};

/** What the season screens read and send (page 11). Each read is null where there is no data. */
export type SeasonSource = {
  /** 11.1: this season's board, or a past month's; with nobody on it where there is no season yet. */
  people(season?: SeasonId): Promise<SeasonPeople | null>;
  /** 11.3: the customer's challenges this season; null when nobody is signed in. */
  challenges(): Promise<SeasonChallenges | null>;
  /** 11.4: one challenge; null when there is no such challenge. */
  challenge(id: string): Promise<ChallengeDetail | null>;
  /** 11.5: the customer's finished seasons. */
  pastSeasons(): Promise<PastSeasons | null>;
  /** 11.6: one finished season's result; null when the customer has none for it. */
  result(id: SeasonId): Promise<SeasonResult | null>;
  /** The result to open by itself now, once (11.6); null when there is none. */
  resultToOpen(): Promise<SeasonId | null>;
  /** That result has opened by itself: it never does again. */
  markResultShown(id: SeasonId): Promise<void>;
};

/** Knows nothing: what a production build reads until the server has seasons. */
export const emptySeason: SeasonSource = {
  people: async () => null,
  challenges: async () => null,
  challenge: async () => null,
  pastSeasons: async () => null,
  result: async () => null,
  resultToOpen: async () => null,
  markResultShown: async () => {},
};
