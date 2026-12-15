// The data layer (D51). Screens read everything except sign-in through this module. Connecting a
// screen to the server later means changing the source here, not the screen.
import { useCallback, useEffect, useRef, useState } from 'react';

import { getAppEnv } from '../lib/appEnv';
import { inventedSource } from './invented';
import { emptySource, type DataSource } from './source';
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
import { useData, type Loaded } from './useData';

export { INVENTED_INVITE_ID, INVENTED_SCAN_DELAY_MS } from './invented';
export { phonePosition, usePhonePosition } from './location';
export type { DataSource } from './source';
export {
  CHECK_IN_RADIUS_METRES,
  CHECK_IN_SCENARIOS,
  EXPLORE_SCENARIOS,
  WALLET_SCENARIOS,
} from './types';
export type {
  MapEvent,
  Cafe,
  CafeSearch,
  ListScope,
  Neighbourhood,
  RankedCafes,
  CafeDetails,
  CafePage,
  CafeRank,
  CafeReview,
  Challenge,
  CheckInPass,
  CheckInScenario,
  CheckInVisit,
  ChallengeSuggestion,
  CounterInvite,
  Explore,
  ExploreScenario,
  Home,
  HomeScenario,
  MapCafe,
  NextEvent,
  Place,
  PunchCard,
  ReadyReward,
  RedeemPass,
  Season,
  Brand,
  CardVisit,
  Wallet,
  WalletCard,
  WalletReward,
  WalletScenario,
} from './types';
export type { Loaded } from './useData';

/**
 * Invented data is for dev and staging builds only. A production build, or one whose environment
 * is unknown (see getAppEnv), gets nothing.
 */
export function dataSource(): DataSource {
  return getAppEnv() === 'prod' ? emptySource : inventedSource;
}

/** The counter invite for this id; null when there is no id or no such invite. */
export function useCounterInvite(id: string | undefined): Loaded<CounterInvite | null> {
  const load = useCallback(
    () => (id ? dataSource().counterInvite(id) : Promise.resolve(null)),
    [id],
  );
  return useData(load);
}

/** What Home shows; null where there is no data (production, until the server source). */
export function useHome(scenario: HomeScenario): Loaded<Home | null> {
  const load = useCallback(() => dataSource().home(scenario), [scenario]);
  return useData(load);
}

/** The cafés on the Explore map; null where there is no data. */
export function useExplore(scenario: ExploreScenario): Loaded<Explore | null> {
  const load = useCallback(() => dataSource().explore(scenario), [scenario]);
  return useData(load);
}

/**
 * A ranked list of cafés (canvas 5a): the customer's neighbourhood, one named, or the city; null
 * where there is no data or no such neighbourhood.
 */
export function useRankedCafes(
  scope: ListScope,
  scenario: ExploreScenario,
): Loaded<RankedCafes | null> {
  const kind = scope.kind;
  const area = scope.kind === 'area' ? scope.area : null;
  const load = useCallback(
    () =>
      dataSource().rankedCafes(
        kind === 'area' && area !== null
          ? { kind, area }
          : { kind: kind === 'city' ? 'city' : 'nearby' },
        scenario,
      ),
    [kind, area, scenario],
  );
  return useData(load);
}

/**
 * What a search for cafés or neighbourhoods finds (canvas 5b, 5c); null where there is no data.
 * While the next search runs, the last one's results stay, so typing never flashes empty.
 */
export function useCafeSearch(query: string, scenario: ExploreScenario): Loaded<CafeSearch | null> {
  const [found, setFound] = useState<Loaded<CafeSearch | null>>({ status: 'loading' });
  useEffect(() => {
    let active = true;
    dataSource()
      .searchCafes(query, scenario)
      .then(
        (data) => active && setFound({ status: 'ready', data }),
        () => active && setFound({ status: 'error' }),
      );
    return () => {
      active = false;
    };
  }, [query, scenario]);
  return found;
}

/** One café's full page; null where there is no data or no such café. */
export function useCafePage(
  id: string | undefined,
  scenario: ExploreScenario,
): Loaded<CafePage | null> {
  const load = useCallback(
    () => (id ? dataSource().cafePage(id, scenario) : Promise.resolve(null)),
    [id, scenario],
  );
  return useData(load);
}

/** The check-in pass at a café; null where there is no data or no such café. */
export function useCheckInPass(cafeId: string | undefined): Loaded<CheckInPass | null> {
  const load = useCallback(
    () => (cafeId ? dataSource().checkInPass(cafeId) : Promise.resolve(null)),
    [cafeId],
  );
  return useData(load);
}

/**
 * Calls `onScan` when a barista records a visit from this phone's pass at the café, while
 * `watching` is true. The latest `onScan` is used, so it need not be memoised.
 */
export function useCheckInScans(
  cafeId: string | undefined,
  scenario: CheckInScenario,
  watching: boolean,
  onScan: (visit: CheckInVisit) => void,
): void {
  const latest = useRef(onScan);
  useEffect(() => {
    latest.current = onScan;
  });
  useEffect(() => {
    if (!cafeId || !watching) return;
    return dataSource().watchCheckIns(cafeId, scenario, (visit) => latest.current(visit));
  }, [cafeId, scenario, watching]);
}

/** Every punch card the customer holds; null where there is no data. */
export function useWallet(scenario: WalletScenario): Loaded<Wallet | null> {
  const load = useCallback(() => dataSource().wallet(scenario), [scenario]);
  return useData(load);
}

/** The customer's card at the brand a café belongs to; null where there is none. */
export function useWalletCard(
  cafeId: string | undefined,
  scenario: WalletScenario,
): Loaded<WalletCard | null> {
  const load = useCallback(
    () => (cafeId ? dataSource().walletCard(cafeId, scenario) : Promise.resolve(null)),
    [cafeId, scenario],
  );
  return useData(load);
}

/** The code to show for redeeming a reward; null where it is not ready. */
export function useRedeemPass(
  cafeId: string | undefined,
  rewardId: string | undefined,
  scenario: WalletScenario,
): Loaded<RedeemPass | null> {
  const load = useCallback(
    () =>
      cafeId && rewardId
        ? dataSource().redeemPass(cafeId, rewardId, scenario)
        : Promise.resolve(null),
    [cafeId, rewardId, scenario],
  );
  return useData(load);
}
