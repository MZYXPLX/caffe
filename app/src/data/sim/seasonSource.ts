// The season reads and writes of the simulated world (page 11), for the data source.
import { CITY } from '../invented';
import type { SeasonSource } from '../types';
import { worldNow } from './counter';
import {
  challengeDetailOf,
  pastSeasonsOf,
  placeOf,
  resultToOpenOf,
  seasonChallengesOf,
  seasonPeopleOf,
  seasonResultOf,
  type View,
} from './read';
import { markResultShown, seasonFromId } from './rules/season';
import { actOnWorld, loadWorld } from './store';

async function view(): Promise<View> {
  const world = await loadWorld();
  return { world, now: worldNow(world), position: placeOf(world.place.location) };
}

export const simSeason: SeasonSource = {
  people: async (season) => seasonPeopleOf(await view(), season),
  challenges: async () => seasonChallengesOf(await view()),
  challenge: async (id) => challengeDetailOf(await view(), id),
  pastSeasons: async () => pastSeasonsOf(await view()),
  result: async (id) => seasonResultOf(await view(), id),
  resultToOpen: async () => resultToOpenOf(await view()),
  markResultShown: (id) =>
    actOnWorld((world) => {
      const userId = world.auth.session?.userId;
      const season = userId ? markResultShown(world.season, userId, seasonFromId(CITY, id)) : null;
      return { patch: season && { season }, result: undefined };
    }),
};
