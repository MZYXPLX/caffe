// The ranked lists and search over every invented café in the city (canvas 5a to 5c): the map's
// cafés in Gulberg III and Ferrow, and the farther neighbourhoods. Ranks come from the ranking
// rule (lib/ranking), so a café's place is the same on the map, its page and every list.
import { rankOrder } from '../../lib/rankedList';
import { searchCity } from '../../lib/search';
import type { CafeSearch, ExploreScenario, ListScope, RankedCafes } from '../types';
import { inventedCity } from './explore';

export function inventedRankedCafes(
  scope: ListScope,
  scenario: ExploreScenario,
): RankedCafes | null {
  const city = inventedCity(scenario);
  const area = scope.kind === 'city' ? null : scope.kind === 'area' ? scope.area : city.area;
  const cafes = area === null ? city.cafes : city.cafes.filter((cafe) => cafe.area === area);
  if (cafes.length === 0) return null;
  return {
    area,
    city: city.city,
    clock: city.clock,
    position: city.position,
    cafes: rankOrder(cafes, area === null ? 'city' : 'area'),
  };
}

export function inventedSearch(query: string, scenario: ExploreScenario): CafeSearch {
  return searchCity(inventedCity(scenario), query);
}
