// Community and event reads for the screens (pages 12, 13 and 17, 9.4, 11.2). They read again when
// the communities part, the account, visits, the clock or the customer's place change, so a
// Going, a scan or a café's answer shows at once. Writes: `communitiesData()`.
import { useCallback } from 'react';

import { inFirstVersion, PUSHES_WORK, useFirstVersion } from '../lib/firstVersion';
import { dataSource } from './active';
import type { CopyKey } from './copies';
import { useNext } from './early';
import type { Topic } from './source';
import type {
  CommunitiesTab,
  CommunityBoard,
  CommunityMark,
  CommunityPage,
  CommunityRequest,
  CommunitySettings,
  EventCheckIn,
  EventPage,
  LockedEvent,
  EventRequest,
  JoinRequest,
  ManagedNeed,
  OrganiserView,
  ReportTarget,
  SeasonId,
} from './types';
import { useData, type Loaded } from './useData';

const TOPICS: Topic[] = ['account', 'events', 'cards', 'clock', 'location', 'verification'];

export const communitiesData = () => dataSource().communities;

/**
 * Whether the community screens show everything on their boards. False on real data and in the first
 * version, where they hide what is not built on the server yet.
 */
export const useWholeCommunities = (): boolean => {
  const firstVersion = useFirstVersion();
  return communitiesData().whole && !firstVersion;
};

/** Whether the community screens speak of pushes and alerts: only where they show everything, and only
 * once pushes work (D111). */
export const useCommunityPushes = (): boolean => useWholeCommunities() && PUSHES_WORK;

/** Whether a community and an event have their Report line: wherever this version opens its screen. */
export const useReports = (): boolean => {
  const firstVersion = useFirstVersion();
  return !firstVersion || inFirstVersion('root', 'communities/report');
};

/** Whether an event has its waitlist, approval and organiser's tools, in the first version too. */
export const useEventLife = (): boolean => communitiesData().eventLife;

/** A read that runs again when its key (the ids it reads) changes. */
function useRead<T>(
  read: () => Promise<T | null>,
  deps: unknown[],
  saved?: CopyKey<T | null>,
): Loaded<T | null> {
  const key = JSON.stringify(deps);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(() => read(), [key]);
  return useData(load, TOPICS, saved);
}

const none = () => Promise.resolve(null);

export const useCommunitiesTab = (): Loaded<CommunitiesTab | null> =>
  useNext(
    'communities',
    useRead(() => communitiesData().tab(), [], 'communities'),
  );

export const useCommunityPage = (id: string | undefined): Loaded<CommunityPage | null> =>
  useRead(
    () => (id ? communitiesData().community(id) : none()),
    [id],
    id ? `community:${id}` : undefined,
  );

/** The person's request for a community; `on` false asks nothing. */
export const useCommunityRequest = (on = true): Loaded<CommunityRequest | null> =>
  useRead(() => (on ? communitiesData().communityRequest() : none()), [on]);

/** What waits in the communities they organise, for the rows of 12.15; no ids asks nothing. */
export const useManagedNeeds = (ids: string[]): Loaded<Record<string, ManagedNeed> | null> =>
  useRead(() => (ids.length ? communitiesData().managedNeeds(ids) : none()), ids);

export const useEventPage = (id: string | undefined): Loaded<EventPage | LockedEvent | null> =>
  useRead(() => (id ? communitiesData().event(id) : none()), [id]);

export const useCommunitySettings = (id: string | undefined): Loaded<CommunitySettings | null> =>
  useRead(() => (id ? communitiesData().settings(id) : none()), [id]);

export const useReportTarget = (
  kind: 'community' | 'event',
  id: string | undefined,
): Loaded<ReportTarget | null> =>
  useRead(() => (id ? communitiesData().reportTarget(kind, id) : none()), [kind, id]);

/** The community an invite link opens, before or after signing in (6.8). */
export const useInvite = (code: string | undefined): Loaded<CommunityMark | null> =>
  useRead(() => (code ? communitiesData().invite(code) : none()), [code]);

/** The running season's board, or that of a past month, "2026-11". */
export const useCommunityBoard = (season?: SeasonId): Loaded<CommunityBoard | null> =>
  useRead(() => communitiesData().board(season), [season], season ? undefined : 'board');

export const useEventCheckIn = (visitId: string | undefined): Loaded<EventCheckIn | null> =>
  useRead(() => (visitId ? communitiesData().eventCheckIn(visitId) : none()), [visitId]);

export const useOrganiser = (communityId: string | undefined): Loaded<OrganiserView | null> =>
  useRead(() => (communityId ? communitiesData().organiser(communityId) : none()), [communityId]);

export const useJoinRequests = (eventId: string | undefined): Loaded<JoinRequest[] | null> =>
  useRead(() => (eventId ? communitiesData().joinRequests(eventId) : none()), [eventId]);

export const useEventRequests = (cafeId: string | undefined): Loaded<EventRequest[] | null> =>
  useRead(() => (cafeId ? communitiesData().requests(cafeId) : none()), [cafeId]);

export const useEventRequest = (eventId: string | undefined): Loaded<EventRequest | null> =>
  useRead(() => (eventId ? communitiesData().request(eventId) : none()), [eventId]);
