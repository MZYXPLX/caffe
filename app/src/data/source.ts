import { phoneLocationState, turnOnLocation, type LocationState } from './location';
import { dateNow } from '../lib/serverClock';
import { emptyCommunities, type CommunitiesSource } from './communityTypes';
import { emptyOwner, type OwnerSource } from './ownerTypes';
import { emptyReviews, type ReviewsSource } from './reviewTypes';
import type {
  Cafe,
  CafePage,
  CafeSearch,
  CheckInPass,
  CheckInVisit,
  CounterInvite,
  Explore,
  Home,
  ListScope,
  MissingCafeResult,
  RankedCafes,
  RedeemPass,
  RewardDigits,
  RewardEnd,
  SeasonSource,
  Wallet,
  WalletCard,
} from './types';
import { emptyAccount, type AccountSource } from './types/account';
import { emptyCardAsks, type CardAsksSource } from './types/cardAsks';
import { emptyChats, type ChatsSource } from './types/chats';
import { emptyCheckIn, type CheckInSource } from './types/checkIn';
import { emptyDoor, type DoorSource } from './types/door';
import { emptyFriends, type FriendsSource } from './types/friends';
import { emptyHangouts, type HangoutsSource } from './types/hangouts';
import { emptyPayments, type PaymentsSource } from './types/payments';
import { emptyPeople, type PeopleSource } from './types/people';
import { emptyRoleLinks, type RoleLinkSource } from './types/roleLinks';
import { emptySeason } from './types/season';
import { emptyVerification, type VerificationSource } from './types/verification';

/**
 * What a read depends on, so it can run again when that changes: the signed-in person, their
 * cards and rewards, where they are, the time, events, and what was sent to them.
 */
export type Topic =
  | 'account'
  | 'cards'
  | 'location'
  | 'clock'
  | 'events'
  | 'inbox'
  /** Read or not, the switches and the home neighbourhood: Home shows none of them. */
  | 'notices'
  | 'reviews'
  | 'season'
  /** The person pages, and who is blocked. */
  | 'people'
  /** Whether the person was checked by the team. */
  | 'verification'
  /** Hangouts, and who is in them. */
  | 'hangouts'
  /** The cafés the person asked for a punch card at. */
  | 'cardAsks'
  /** Where the person is checked in, and with it whether they may review that café. */
  | 'checkIn';

/**
 * Where screen data comes from. Every read is asynchronous, so a screen written for the simulated
 * world keeps working when the server takes over (M5 onward). Later steps add reads here.
 */
export type DataSource = {
  /** The invite a counter-added customer opened, or null when there is none. */
  counterInvite(id: string): Promise<CounterInvite | null>;
  /** What Home shows; null when nobody is signed in. */
  home(): Promise<Home | null>;
  /** The cafés on the Explore map. */
  explore(): Promise<Explore | null>;
  /**
   * The cafés of a neighbourhood or the whole city, ranked (canvas 5a); null when no such
   * neighbourhood has partner cafés.
   */
  rankedCafes(scope: ListScope): Promise<RankedCafes | null>;
  /** Cafés and neighbourhoods whose names match the search (canvas 5b and 5c). */
  searchCafes(query: string): Promise<CafeSearch | null>;
  /** "Can't find your café? Tell us": for anybody signed in. The same name again counts once. */
  tellMissingCafe(name: string, area?: string): Promise<MissingCafeResult>;
  /** One café's full page, or null when there is no such café. */
  cafePage(id: string): Promise<CafePage | null>;
  /**
   * The card's code at a café, or null when there is no such café or nobody signed in. With '' for
   * the café, the same code with no café named ("Show my card"). Works with no internet.
   */
  checkInPass(cafeId: string): Promise<CheckInPass | null>;
  /**
   * Follows scans of this phone's pass at a café, or at another branch of its chain, and calls `onScan` with each visit a barista
   * records. Returns a function that stops following.
   */
  watchCheckIns(cafeId: string, onScan: (visit: CheckInVisit) => void): () => void;
  /** Every punch card the customer holds. */
  wallet(): Promise<Wallet | null>;
  /** The customer's card at the brand a café belongs to, or null if they hold none there. */
  walletCard(cafeId: string): Promise<WalletCard | null>;
  /**
   * The café a card's Show my card is for: the brand's café within 150 m, or with location off its
   * first one (the code is the same at each). Null when they are all further away.
   */
  cardCheckIn(cafeId: string): Promise<Cafe | null>;
  /** The code to show for redeeming one of that card's rewards, or null if it is not ready. */
  redeemPass(cafeId: string, rewardId: string): Promise<RedeemPass | null>;
  /**
   * While a reward's code shows: lets the counter redeem it. Returns a function that stops. A
   * reward that was redeemed or taken back leaves the card, which the reads then show.
   */
  watchRedeem(cafeId: string, rewardId: string): () => void;
  /** The 4 digits of a ready reward to read out (10.5). Null where there are none. Rejects without internet. */
  rewardDigits(rewardId: string): Promise<RewardDigits | null>;
  /** What became of one of the person's rewards. Null where it still waits, ran out or is not theirs. */
  rewardEnd(rewardId: string): Promise<RewardEnd | null>;
  /** Calls `onChange` when something a read depends on changes. Returns a stop function. */
  watch(topics: readonly Topic[], onChange: () => void): () => void;
  /** The customer allows location (Explore's "Turn on"). */
  turnOnLocation(): Promise<void>;
  /** Whether the phone may still be asked for location (18.1), or no longer asks (18.2). */
  locationState(): Promise<LocationState>;
  /**
   * The last answers kept on the phone: they show first, and without internet (18.4). `useData` is
   * the way to them, for what a copy may not say is taken out there (copies.ts).
   */
  saved?: {
    /**
     * Asked for as a read starts and handed back with its answer, so what was read for one person is
     * never kept for another, or after signing out. Null with nobody signed in: nothing is kept.
     */
    ticket(): Promise<string | null>;
    read(key: string): Promise<{ data: unknown; at: number } | null>;
    write(key: string, data: unknown, ticket: string): Promise<void>;
  };
  /** Now, as the data has it. */
  now(): Date;
  /** Reviews: reading, writing, reporting and hiding (boards 8.10 to 8.13). */
  reviews: ReviewsSource;
  /** Communities and events: pages 12, 13 and 17, 9.4 and 11.2. */
  communities: CommunitiesSource;
  /** Tickets, the host's scanner and who came. Screens go through useDoor.ts. */
  door: DoorSource;
  /** Seasons, the leaderboard and challenges (page 11). */
  season: SeasonSource;
  /** The café owner's own area: page 14. */
  owner: OwnerSource;
  /** Profile, notifications and deleting the account: 7.3 to 7.8 and 18.3. */
  account: AccountSource;
  /** One-time links that give a role: `/l/<code>`. */
  roleLinks: RoleLinkSource;
  /** The person page, blocking and reporting people: 7.12 to 7.32. */
  people: PeopleSource;
  /** "Verify it's you": the picture, the live video and the team's answer. */
  verification: VerificationSource;
  /** Friends, and sharing punches with them (D128). */
  friends: FriendsSource;
  /** Chats with friends and in the group of a hangout (D129). Screens go through useChats.ts. */
  chats: ChatsSource;
  /** Hangouts: 21.1 to 21.20, and the request behind a person's page (7.15). */
  hangouts: HangoutsSource;
  /** Paid events: what a person pays the organisers, and what the organisers say of it (D127). */
  payments: PaymentsSource;
  /** "Ask for a punch card here", at a café without one. */
  cardAsks: CardAsksSource;
  /** "Check in", and the friends who let this person see where they are. Screens go through useCheckIn.ts. */
  checkIn: CheckInSource;
};

/** Knows nothing. What a production build reads until the server source exists. */
export const emptySource: DataSource = {
  counterInvite: async () => null,
  home: async () => null,
  explore: async () => null,
  rankedCafes: async () => null,
  searchCafes: async () => null,
  tellMissingCafe: async () => ({ ok: false, reason: 'not_saved' }),
  cafePage: async () => null,
  checkInPass: async () => null,
  watchCheckIns: () => () => {},
  wallet: async () => null,
  walletCard: async () => null,
  cardCheckIn: async () => null,
  redeemPass: async () => null,
  watchRedeem: () => () => {},
  rewardDigits: async () => null,
  rewardEnd: async () => null,
  watch: () => () => {},
  turnOnLocation: async () => {
    await turnOnLocation();
  },
  locationState: phoneLocationState,
  now: dateNow,
  reviews: emptyReviews,
  communities: emptyCommunities,
  door: emptyDoor,
  season: emptySeason,
  owner: emptyOwner,
  account: emptyAccount,
  roleLinks: emptyRoleLinks,
  people: emptyPeople,
  verification: emptyVerification,
  friends: emptyFriends,
  chats: emptyChats,
  hangouts: emptyHangouts,
  payments: emptyPayments,
  cardAsks: emptyCardAsks,
  checkIn: emptyCheckIn,
};
