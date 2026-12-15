import type {
  CafePage,
  CafeSearch,
  CheckInPass,
  CheckInScenario,
  CheckInVisit,
  CounterInvite,
  Explore,
  ExploreScenario,
  Home,
  HomeScenario,
  ListScope,
  RankedCafes,
  RedeemPass,
  Wallet,
  WalletCard,
  WalletScenario,
} from './types';

/**
 * Where screen data comes from. Every read is asynchronous, so a screen written for invented
 * data keeps working when the server takes over. Later steps add reads here.
 */
export type DataSource = {
  /** The invite a counter-added customer opened, or null when there is none. */
  counterInvite(id: string): Promise<CounterInvite | null>;
  /** What Home shows. The scenario picks an invented customer; a real source ignores it. */
  home(scenario: HomeScenario): Promise<Home | null>;
  /** The cafés on the Explore map. */
  explore(scenario: ExploreScenario): Promise<Explore | null>;
  /**
   * The cafés of a neighbourhood or the whole city, ranked (canvas 5a); null when no such
   * neighbourhood has partner cafés. The scenario picks the invented moment, as for the map.
   */
  rankedCafes(scope: ListScope, scenario: ExploreScenario): Promise<RankedCafes | null>;
  /** Cafés and neighbourhoods whose names match the search (canvas 5b and 5c). */
  searchCafes(query: string, scenario: ExploreScenario): Promise<CafeSearch | null>;
  /** One café's full page, or null when there is no such café. */
  cafePage(id: string, scenario: ExploreScenario): Promise<CafePage | null>;
  /** The check-in pass at a café, or null when there is no such café. */
  checkInPass(cafeId: string): Promise<CheckInPass | null>;
  /**
   * Follows scans of this phone's pass at a café and calls `onScan` with each visit a barista
   * records. Returns a function that stops following. The scenario picks what the invented
   * barista does; a real source ignores it.
   */
  watchCheckIns(
    cafeId: string,
    scenario: CheckInScenario,
    onScan: (visit: CheckInVisit) => void,
  ): () => void;
  /** Every punch card the customer holds. The scenario picks an invented customer. */
  wallet(scenario: WalletScenario): Promise<Wallet | null>;
  /** The customer's card at the brand a café belongs to, or null if they hold none there. */
  walletCard(cafeId: string, scenario: WalletScenario): Promise<WalletCard | null>;
  /** The code to show for redeeming one of that card's rewards, or null if it is not ready. */
  redeemPass(
    cafeId: string,
    rewardId: string,
    scenario: WalletScenario,
  ): Promise<RedeemPass | null>;
};

/** Knows nothing. What a production build reads until the server source exists. */
export const emptySource: DataSource = {
  counterInvite: async () => null,
  home: async () => null,
  explore: async () => null,
  rankedCafes: async () => null,
  searchCafes: async () => null,
  cafePage: async () => null,
  checkInPass: async () => null,
  watchCheckIns: () => () => {},
  wallet: async () => null,
  walletCard: async () => null,
  redeemPass: async () => null,
};
