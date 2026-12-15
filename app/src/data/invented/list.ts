// The ranked lists and search over every invented café in the city (canvas 5a to 5c): the map's
// cafés in Gulberg III and Ferrow, and the farther neighbourhoods. Ranks come from the ranking
// rule (lib/ranking), so a café's place is the same on the map, its page and every list.
import { rankOrder } from '../../lib/rankedList';
import { searchCity } from '../../lib/search';
import type { CafeSearch, ListScope, RankedCafes } from '../types';
import type { InventedCity } from './explore';

export function rankedIn(city: InventedCity, scope: ListScope): RankedCafes | null {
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

export function searchIn(city: InventedCity, query: string): CafeSearch {
  return searchCity(city, query);
}
