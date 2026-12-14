// The data layer (D51). Screens read everything except sign-in through this module. Connecting a
// screen to the server later means changing the source here, not the screen.
import { useCallback, useEffect, useRef } from 'react';

import { getAppEnv } from '../lib/appEnv';
import { inventedSource } from './invented';
import { emptySource, type DataSource } from './source';
import type {
  CafePage,
  CheckInPass,
  CheckInScenario,
  CheckInVisit,
  CounterInvite,
  Explore,
  ExploreScenario,
  Home,
  HomeScenario,
} from './types';
import { useData, type Loaded } from './useData';

export { INVENTED_INVITE_ID, INVENTED_SCAN_DELAY_MS } from './invented';
export type { DataSource } from './source';
export { CHECK_IN_RADIUS_METRES, CHECK_IN_SCENARIOS, EXPLORE_SCENARIOS } from './types';
export type {
  AreaName,
  Cafe,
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
  Season,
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
