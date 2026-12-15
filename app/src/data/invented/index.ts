// Invented data for dev and staging builds only (D51). Screens never import this folder: they
// read through src/data, which hands it out only outside production.
import type { DataSource } from '../source';
import type { CounterInvite } from '../types';
import { inventedCafePage } from './cafePages';
import { groveCoffee } from './cafes';
import { inventedCheckInPass, inventedWatchCheckIns } from './checkIn';
import { inventedExplore } from './explore';
import { inventedHome } from './home';
import { inventedRankedCafes, inventedSearch } from './list';
import { inventedRedeemPass, inventedWallet, inventedWalletCard } from './wallet';

/** The id of the invented invite, as the preview page opens it. M5 gets real ones from a link. */
export const INVENTED_INVITE_ID = 'grove';

export { INVENTED_SCAN_DELAY_MS } from './checkIn';

const counterInvite: CounterInvite = {
  id: INVENTED_INVITE_ID,
  card: {
    cafe: groveCoffee,
    slots: 6,
    punches: 1,
    rewardText: '6 punches = 1 standard drink',
  },
  xpEarned: 10,
};

export const inventedSource: DataSource = {
  counterInvite: async (id) => (id === counterInvite.id ? counterInvite : null),
  home: async (scenario) => inventedHome(scenario, new Date()),
  explore: async (scenario) => inventedExplore(scenario),
  rankedCafes: async (scope, scenario) => inventedRankedCafes(scope, scenario),
  searchCafes: async (query, scenario) => inventedSearch(query, scenario),
  cafePage: async (id, scenario) => inventedCafePage(id, scenario, new Date()),
  checkInPass: async (cafeId) => inventedCheckInPass(cafeId),
  watchCheckIns: inventedWatchCheckIns,
  wallet: async (scenario) => inventedWallet(scenario, new Date()),
  walletCard: async (cafeId, scenario) => inventedWalletCard(cafeId, scenario, new Date()),
  redeemPass: async (cafeId, rewardId, scenario) =>
    inventedRedeemPass(cafeId, rewardId, scenario, new Date()),
};
