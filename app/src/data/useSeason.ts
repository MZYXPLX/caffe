// Season reads for the screens (page 11). They read again when the account, visits, the clock or
// the season part change, so a check-in moves the board and a month end shows at once.
import { useCallback } from 'react';

import { dataSource } from './active';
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

export function useSeasonPeople(): Loaded<SeasonPeople | null> {
  const load = useCallback(() => seasonData().people(), []);
  return useData(load, SEASON_TOPICS);
}

export function useSeasonChallenges(): Loaded<SeasonChallenges | null> {
  const load = useCallback(() => seasonData().challenges(), []);
  return useData(load, SEASON_TOPICS);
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

/** The result to open by itself, once; null when there is none, or while `on` is false. */
export function useResultToOpen(on = true): Loaded<SeasonId | null> {
  const load = useCallback(() => (on ? seasonData().resultToOpen() : Promise.resolve(null)), [on]);
  return useData(load, SEASON_TOPICS);
}
