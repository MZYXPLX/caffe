// Seasons, XP and challenges (page 11). XP is status only and never spent.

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
