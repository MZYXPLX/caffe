// The season part (page 11): what the loyalty part's visits and XP ledger do not hold. Season
// totals, challenge progress and results are worked out from the ledger and visits; this part
// holds only history from before the world began and which results have opened by themselves.

/** A finished season from before the world began, for one person. */
export type SeasonHistory = {
  /** "Lahore:2026-11". */
  season: string;
  userId: string;
  rank: number;
  xp: number;
  people: number;
  /** The top three as they stood: name and XP. */
  top: [string, number][];
  cafes: number;
  challenges: number;
  events: number;
};

export type SeasonPart = {
  history: SeasonHistory[];
  /** The day each person first earned XP, where it is older than the ledger says. */
  joined: Record<string, string>;
  /** Season results that opened by themselves, per person: each opens once. */
  shown: Record<string, string[]>;
};
