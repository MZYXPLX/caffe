// The shapes screens read. They say what a screen needs, not how the server stores it, so the
// invented source and the server source (M5 to M11) can both fill them.

export type Cafe = {
  id: string;
  name: string;
  /** Neighbourhood, for example "Gulberg III". */
  area: string;
  city: string;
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
};

/** What a customer added at the counter sees from the invite link (canvas 1a, 1b and 1d). */
export type CounterInvite = {
  id: string;
  card: PunchCard;
  /** XP the same visit earned on the leaderboard. Never punches. */
  xpEarned: number;
};
