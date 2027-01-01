// The data layer (D51). Screens read everything except sign-in through this module. Connecting a
// screen to the server later means changing the source here, not the screen. Reads follow what
// they depend on: when the world changes (a scan, the clock, where the customer stands), they
// read again and the screen updates.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { dataSource } from './active';
import { useNext } from './early';
import type { Topic } from './source';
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
  RankedCafes,
  RedeemPass,
  RewardEnd,
  Wallet,
  WalletCard,
} from './types';
import { onBackOnline } from '../lib/connection';
import { useData, type Loaded } from './useData';

export { dataSource } from './active';
export { phonePosition, type LocationState } from './location';
export { readAgain } from './useData';
export type { DataSource, Topic } from './source';
export { CHECK_IN_RADIUS_METRES, COMMUNITY_TAGS, REQUEST_OFTEN, REQUEST_PEOPLE } from './types';
export type {
  MapEvent,
  Announcement,
  CommunitiesTab,
  CommunityMark,
  CommunityPage,
  CommunityPhoto,
  CommunityRequest,
  CommunityRequestInput,
  CommunityRow,
  CommunitySettings,
  EventAudience,
  EventButtonState,
  EventCard,
  EventPage,
  LockedEvent,
  EventPerk,
  EventPhase,
  EventRequest,
  JoinRequest,
  ManagedNeed,
  MyMembership,
  MyRsvp,
  OrganiserEvent,
  OrganiserView,
  ReportTarget,
  ShownPerson,
  Cafe,
  CafeSearch,
  AreaGroup,
  MissingCafeResult,
  ListScope,
  Neighbourhood,
  RankedCafes,
  CafeDetails,
  CafePage,
  CafeRank,
  CafeReview,
  Challenge,
  CheckInPass,
  CheckInVisit,
  ChallengeSuggestion,
  CounterInvite,
  Explore,
  Home,
  HomeEvent,
  MapCafe,
  Place,
  PunchCard,
  ReadyReward,
  RedeemPass,
  RewardEnd,
  Season,
  SeasonPeople,
  SeasonChallenges,
  SeasonChallenge,
  ChallengeDetail,
  ChallengeStep,
  CountingCafe,
  PastSeasons,
  SeasonResult,
  SeasonId,
  BoardPlace,
  BoardYou,
  Brand,
  CardVisit,
  Wallet,
  WalletCard,
  WalletReward,
  KnownCard,
  KnownPunchCard,
} from './types';
export type { Loaded } from './useData';
export * from './reviewTypes';
export * from './useReviews';
export * from './communityTypes';
export * from './useCommunities';
export * from './types/door';
export * from './useDoor';
export * from './useTicket';
export { readMarksAgain, useCommunityMark } from './communityMarks';
export * from './useSeason';
export * from './ownerTypes';
export * from './useOwner';
export * from './types/account';
export * from './types/roleLinks';
export * from './types/notifications';
export * from './useAccount';
export * from './useNoticeSubjects';
export * from './useNoticeChats';
export * from './types/people';
export * from './usePeople';
export * from './types/verification';
export * from './useCardAsks';
export * from './useCheckIn';
export * from './useVerification';
export * from './types/friends';
export * from './useFriends';
export * from './types/chats';
export * from './types/hangouts';
export * from './useHangouts';
export * from './near';
export * from './useChats';
export * from './types/payments';
export * from './types/cardAsks';
export * from './types/checkIn';
export * from './paymentTerms';
export * from './usePayments';

/** Now, as the data has it: the simulated world's clock in dev and staging. */
export const dataNow = (): Date => dataSource().now();

/** The customer allows location (Explore's "Turn on"); the reads that need it read again. */
export const turnOnLocation = (): Promise<void> => dataSource().turnOnLocation();

export const locationState = () => dataSource().locationState();

/** "Can't find your café? Tell us". */
export const tellMissingCafe = (name: string, area?: string) =>
  dataSource().tellMissingCafe(name, area);

/** What the customer's own reads depend on. */
const PERSONAL: Topic[] = ['account', 'cards', 'location', 'clock', 'reviews'];
const EVERYTHING: Topic[] = [...PERSONAL, 'events', 'inbox', 'verification'];

/** The counter invite for this id; null when there is no id or no such invite. */
export function useCounterInvite(id: string | undefined): Loaded<CounterInvite | null> {
  const load = useCallback(
    () => (id ? dataSource().counterInvite(id) : Promise.resolve(null)),
    [id],
  );
  return useData(load, ['cards']);
}

/** What Home shows; null where there is no data (nobody signed in, or production). */
export function useHome(): Loaded<Home | null> {
  const load = useCallback(() => dataSource().home(), []);
  return useNext('home', useData(load, EVERYTHING, 'home'));
}

/** The cafés on the Explore map; null where there is no data. */
export function useExplore(): Loaded<Explore | null> {
  const load = useCallback(() => dataSource().explore(), []);
  return useNext('explore', useData(load, [...PERSONAL, 'events', 'verification'], 'explore'));
}

/**
 * A ranked list of cafés (canvas 5a): the customer's neighbourhood, one named, or the city; null
 * where there is no data or no such neighbourhood.
 */
export function useRankedCafes(scope: ListScope): Loaded<RankedCafes | null> {
  const kind = scope.kind;
  const area = scope.kind === 'area' ? scope.area : null;
  const load = useCallback(
    () =>
      dataSource().rankedCafes(
        kind === 'area' && area !== null
          ? { kind, area }
          : { kind: kind === 'city' ? 'city' : 'nearby' },
      ),
    [kind, area],
  );
  return useData(load, PERSONAL);
}

/**
 * What a search for cafés or neighbourhoods finds (canvas 5b, 5c); null where there is no data.
 * While the next search runs, the last one's results stay, so typing never flashes empty.
 */
export function useCafeSearch(query: string): Loaded<CafeSearch | null> {
  const [found, setFound] = useState<Loaded<CafeSearch | null>>({ status: 'loading' });
  useEffect(() => {
    let active = true;
    const read = () =>
      dataSource()
        .searchCafes(query)
        .then(
          (data) => active && setFound({ status: 'ready', data }),
          () => active && setFound({ status: 'error' }),
        );
    void read();
    const stop = dataSource().watch(PERSONAL, () => void read());
    const stopBack = onBackOnline(() => void read());
    return () => {
      active = false;
      stop();
      stopBack();
    };
  }, [query]);
  return found;
}

/** One café's full page; null where there is no data or no such café. Another `round` reads it again. */
export function useCafePage(id: string | undefined, round = 0): Loaded<CafePage | null> {
  const load = useCallback(
    () => (id && round >= 0 ? dataSource().cafePage(id) : Promise.resolve(null)),
    [id, round],
  );
  const topics: Topic[] = [...PERSONAL, 'checkIn', 'events', 'verification'];
  return useData(load, topics, id ? `cafe:${id}` : undefined);
}

/**
 * The check-in pass at a café; null where there is no data or no such café. `own` is the code with no
 * café named.
 */
export function useCheckInPass(
  cafeId: string | undefined,
  own = false,
): Loaded<CheckInPass | null> {
  const load = useCallback(
    () => (cafeId || own ? dataSource().checkInPass(cafeId ?? '') : Promise.resolve(null)),
    [cafeId, own],
  );
  return useData(load, ['account', 'cards']);
}

/**
 * Calls `onScan` when a barista records a visit from this phone's pass at the café, while
 * `watching` is true. The latest `onScan` is used, so it need not be memoised.
 */
export function useCheckInScans(
  cafeId: string | undefined,
  watching: boolean,
  onScan: (visit: CheckInVisit) => void,
): void {
  const latest = useRef(onScan);
  useEffect(() => {
    latest.current = onScan;
  });
  useEffect(() => {
    if (cafeId === undefined || !watching) return;
    return dataSource().watchCheckIns(cafeId, (visit) => latest.current(visit));
  }, [cafeId, watching]);
}

/** Every punch card the customer holds; null where there is no data. */
export function useWallet(): Loaded<Wallet | null> {
  const load = useCallback(() => dataSource().wallet(), []);
  return useData(load, PERSONAL, 'wallet');
}

/** The customer's card at the brand a café belongs to; null where there is none. */
export function useWalletCard(cafeId: string | undefined): Loaded<WalletCard | null> {
  const load = useCallback(
    () => (cafeId ? dataSource().walletCard(cafeId) : Promise.resolve(null)),
    [cafeId],
  );
  return useData(load, PERSONAL, cafeId ? `card:${cafeId}` : undefined);
}

/** The café whose code this card offers (8.5, odd cases), or null; see `cardCheckIn`. */
export function useCardCheckIn(cafeId: string | undefined): Cafe | null {
  const load = useCallback(
    () => (cafeId ? dataSource().cardCheckIn(cafeId) : Promise.resolve(null)),
    [cafeId],
  );
  const loaded = useData(load, ['account', 'cards', 'location']);
  return loaded.status === 'ready' ? loaded.data : null;
}

/** The code to show for redeeming a reward; null where it is not ready. */
export function useRedeemPass(
  cafeId: string | undefined,
  rewardId: string | undefined,
): Loaded<RedeemPass | null> {
  const load = useCallback(
    () => (cafeId && rewardId ? dataSource().redeemPass(cafeId, rewardId) : Promise.resolve(null)),
    [cafeId, rewardId],
  );
  return useData(load, ['account', 'cards', 'clock']);
}

/** No digits came: ask again after this long, and at once when the internet is back. */
const DIGITS_RETRY_MS = 15_000;

/**
 * The digits of a reward to read out while its code shows (10.5). They change before they end; null while
 * there are none, as without internet.
 */
export function useRewardDigits(rewardId: string | undefined, watching: boolean): string | null {
  const [digits, setDigits] = useState<string | null>(null);
  useEffect(() => {
    if (!rewardId || !watching) return;
    let active = true;
    let again: ReturnType<typeof setTimeout> | undefined;
    let end: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      clearTimeout(again);
      const got = await dataSource()
        .rewardDigits(rewardId)
        .catch(() => null);
      if (!active) return;
      if (got) {
        setDigits(got.digits);
        clearTimeout(end);
        end = setTimeout(() => setDigits(null), got.goodFor * 1000);
      }
      clearTimeout(again);
      // Digits that are known stay until they end, also when asking again fails.
      // 0 is less than a second, in which the server still gives the same ones.
      again = setTimeout(
        () => void ask(),
        got ? Math.max(got.askAgainIn, 1) * 1000 : DIGITS_RETRY_MS,
      );
    };
    void ask();
    const stopBack = onBackOnline(() => void ask());
    // The phone was away: its timers stood still, and the digits did not.
    const front = AppState.addEventListener('change', (state) => {
      if (state === 'active') void ask();
    });
    return () => {
      active = false;
      clearTimeout(again);
      clearTimeout(end);
      stopBack();
      front.remove();
      setDigits(null);
    };
  }, [rewardId, watching]);
  return digits;
}

/**
 * What became of a reward that has left the card. The server is asked now: a kept copy of the card, or one read
 * before the counter did anything, cannot say.
 */
export function useRewardEnd(rewardId: string | undefined): Loaded<RewardEnd | null> {
  const load = useCallback(
    () => (rewardId ? dataSource().rewardEnd(rewardId) : Promise.resolve(null)),
    [rewardId],
  );
  return useData(load, ['account', 'cards']);
}

/** While a reward's code shows: the counter may redeem it. */
export function useRedeemScans(
  cafeId: string | undefined,
  rewardId: string | undefined,
  watching: boolean,
): void {
  useEffect(() => {
    if (!cafeId || !rewardId || !watching) return;
    return dataSource().watchRedeem(cafeId, rewardId);
  }, [cafeId, rewardId, watching]);
}
