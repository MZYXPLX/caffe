// Season reads for the screens (page 11). They read again when the account, visits, the clock or
// the season part change, so a check-in moves the board and a month end shows at once.
import { useCallback } from 'react';

import { dataSource } from './active';
import { useNext } from './early';
import type { Topic } from './source';
import type {
  ChallengeDetail,
  PastSeasons,
  SeasonChallenges,
  SeasonId,
  SeasonPeople,
  SeasonResult,
} from './types';
import { useData, type Loaded } from './useData';

const SEASON_TOPICS: Topic[] = ['account', 'cards', 'clock', 'season'];

export const seasonData = () => dataSource().season;

/** 11.1. This season's, or a past month's, which the phone keeps no copy of. */
export function useSeasonPeople(season?: SeasonId): Loaded<SeasonPeople | null> {
  const load = useCallback(() => seasonData().people(season), [season]);
  return useNext('people', useData(load, SEASON_TOPICS, season ? undefined : 'people'));
}

export function useSeasonChallenges(): Loaded<SeasonChallenges | null> {
  const load = useCallback(() => seasonData().challenges(), []);
  return useData(load, SEASON_TOPICS, 'challenges');
}

export function useChallenge(id: string | undefined): Loaded<ChallengeDetail | null> {
  const load = useCallback(() => (id ? seasonData().challenge(id) : Promise.resolve(null)), [id]);
  return useData(load, [...SEASON_TOPICS, 'location']);
}

export function usePastSeasons(): Loaded<PastSeasons | null> {
  const load = useCallback(() => seasonData().pastSeasons(), []);
  return useData(load, SEASON_TOPICS);
}

export function useSeasonResult(id: SeasonId | undefined): Loaded<SeasonResult | null> {
  const load = useCallback(() => (id ? seasonData().result(id) : Promise.resolve(null)), [id]);
  return useData(load, SEASON_TOPICS);
}

/** The result to open by itself, once; null when there is none. */
export function useResultToOpen(): Loaded<SeasonId | null> {
  const load = useCallback(() => seasonData().resultToOpen(), []);
  return useData(load, SEASON_TOPICS);
}
