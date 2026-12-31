// Check-in, punch cards, rewards and the wallet (pages 9 and 10). Punches and XP stay apart.
import type { Cafe, Place } from './cafes';

/** A customer's punch card at one café brand. Punches and XP are separate currencies. */
export type PunchCard = {
  cafe: Cafe;
  /** Set by the café, 6 to 12. */
  slots: number;
  /**
   * Punches on the card now; all of them while a reward waits and nothing is on the new one. Null in a
   * copy whose card was full: whether the reward still waits is not known yet (../copies.ts).
   */
  punches: number | null;
  /** The café's own words, for example "6 punches = 1 free drink". */
  rewardText: string;
  /** When the card was started (ISO), where a screen says so. */
  joinedAt?: string;
};

/** A card the server has just answered for. */
export type KnownPunchCard = PunchCard & { punches: number };

/** "Check in" is offered only this close to a café (CLAUDE.md, Check-in). */
export const CHECK_IN_RADIUS_METRES = 150;

/** A reward that is ready to claim at a café brand. */
export type ReadyReward = {
  id: string;
  /** The brand's nearest café; one of them with location off. */
  cafe: Cafe;
  /** Where that café is. */
  place: Place | null;
  /** The café's own words, for example "1 free drink". */
  item: string;
  /** The walk to the brand's nearest café; null with location off. */
  walkMinutes: number | null;
};

/**
 * The check-in pass at one café (canvas 7a): who is checking in, the card a scan punches, and the
 * code. The code's text sits behind the data layer: invented in S1, and in M5 the real pass,
 * `caffe1:<device_id>:<code>` from the phone's own secret (see "The check-in pass" in
 * supabase/README.md), without the screen changing.
 */
export type CheckInPass = {
  /** Null when the code was opened with no café in mind: it is the same at each. */
  cafe: Cafe | null;
  /** The customer's name, as the barista sees it. */
  customerName: string;
  /** The customer's card at this café's brand; null before their first punch here. */
  card: KnownPunchCard | null;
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
  /** The visit, to ask what being there at an event added to it (9.4). */
  visitId: string;
  cafe: Cafe;
  /** The first name of the barista who confirmed it. */
  confirmedBy: string;
  /** When the barista confirmed it (ISO). */
  at: string;
  /** Punches the visit added, one per drink. Past a full card they go on a new card. */
  punches: number;
  /** Punches on top of those from an event's perk, on real data. Left out when there are none. */
  perkPunches?: number;
  /**
   * The card before the visit. `nextSlots`: the slots of the new card after a full one, when the
   * café has changed them since this card was started.
   */
  card: { slots: number; punchesBefore: number; nextSlots?: number };
  /** What a full card gives, in the café's words: "1 free drink". */
  rewardItem: string;
  xp: {
    /** XP the same visit added to the season. */
    added: number;
    /** Drinks that earned XP: fewer than the punches past 3 drinks a day at a café. */
    drinksCounted?: number;
    /** The XP those drinks added, apart from an event's or a first visit's (9.4). */
    fromDrinks?: number;
    /** The XP of challenges the visit completed, on real data. Left out when there is none. */
    fromChallenges?: number;
    /** The season's XP after the visit. */
    seasonTotal: number;
    /** The place above and how much XP it is ahead; null at the top or hidden from boards. */
    ahead: { rank: number; xp: number } | null;
  };
};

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
  /** What it gives, in the café's words when the card filled: "1 free drink". */
  item: string;
  /** When the card filled (ISO). */
  earnedAt: string;
  /** When it stops working (ISO): 90 days after it was earned (see lib/wallet). */
  expiresAt: string;
  /** The café whose visit filled the card. */
  cafe: Cafe;
};

/** A reward that waits no more: used at the counter, or not used in its 90 days. */
export type PastReward = Pick<WalletReward, 'id' | 'item' | 'expiresAt'> & {
  /** When the barista gave it (ISO); null for one that ended. */
  usedAt: string | null;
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
  /** Taken back at the counter: it stays in the list, crossed through, with the reason. */
  undone?: { reason: string };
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
  /** The café's own words, for example "6 punches = 1 free drink". */
  rewardText: string;
  /** What a full card gives, in the café's words: "1 free drink". */
  rewardItem: string;
  /** The café's note on what the reward covers, if it wrote one. */
  rewardNote: string | null;
  /** When the card was started (ISO). */
  joinedAt: string;
  /** Rewards ready to use: not used and not expired. Null while only a copy is known. */
  rewards: WalletReward[] | null;
  /**
   * The rewards a kept copy had (../copies.ts): shown as saved, never as ready. Left out once the server has
   * answered.
   */
  savedRewards?: WalletReward[];
  /** For whoever opens one of them from an older notice. One whose punches were taken back is not among them. */
  pastRewards?: PastReward[];
  /** Every visit that punched this card, newest first. */
  history: CardVisit[];
  /** The walk to the brand's nearest café; null with location off. */
  walkMinutes: number | null;
  /** Where the brand's nearest café is, for Route to Google Maps; null where it is not known. */
  place: { lat: number; lon: number } | null;
  /** False when every café of the brand is closed now, so a reward cannot be redeemed. */
  open?: boolean;
};

/** A card whose rewards the server has said. */
export type KnownCard = WalletCard & { rewards: WalletReward[] };

/** Every punch card the customer holds (canvas 8a). */
export type Wallet = { cards: WalletCard[] };

/**
 * The code a barista scans to redeem a reward (canvas 8d). Its text sits behind the data layer,
 * as the check-in pass's does: invented in the simulated world, the pass payload on the server.
 * Nothing on the phone redeems a reward; only the barista's scan does.
 */
export type RedeemPass = {
  card: KnownCard;
  reward: WalletReward;
  /** The QR code's text for one 30-second code window (see lib/checkIn). */
  codeFor(window: number): string;
};

/** The 4 digits to read out when the camera does not work (10.5). In seconds from now, whatever the phone's clock says. */
export type RewardDigits = { digits: string; goodFor: number; askAgainIn: number };

/** What became of a reward that is not on the card any more. `takenBack`: it went with the order that filled the card. */
export type RewardEnd = { how: 'used' | 'takenBack'; at: string };
