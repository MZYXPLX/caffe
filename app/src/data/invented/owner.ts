// What a café did before the world began, for its owner's numbers (14.1). Invented, as board 14.1
// draws Grove's week. A café with no history here, or one marked just added, has only what
// happens in the world: until its first scan, Manage café shows the first week (14.2).

/** Visits, punches given, rewards redeemed and new cards over seven days. */
export type WeekTotals = { visits: number; punches: number; rewards: number; newCards: number };

export type OwnerHistory = {
  /** Visits on each of the last seven full days before the world began, the oldest first. */
  days: [number, number, number, number, number, number, number];
  /** The other figures of those seven days. */
  week: Omit<WeekTotals, 'visits'>;
  /** The seven days before them. */
  before: WeekTotals;
};

export const OWNER_HISTORY: Record<string, OwnerHistory> = {
  // Board 14.1: 186 visits (14 more), 241 punches (9 more), 19 rewards (3 fewer), 23 new cards
  // (5 more).
  'grove-coffee': {
    days: [31, 38, 35, 19, 18, 21, 24],
    week: { punches: 241, rewards: 19, newCards: 23 },
    before: { visits: 172, punches: 232, rewards: 22, newCards: 18 },
  },
};
