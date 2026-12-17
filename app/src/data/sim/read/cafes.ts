// The Explore map, ranked lists, search and the café page (pages 5 and 8).
import { cafePageIn, exploreAt, rankedIn, searchIn } from '../../invented';
import type { CafePage, CafeSearch, Explore, ListScope, RankedCafes } from '../../types';
import { pageWithReviews } from '../reviews';
import { mapEventsOf } from './communities';
import { View, cityOf, momentOf } from './view';

export function exploreOf(view: View): Explore {
  return exploreAt(momentOf(view), mapEventsOf(view.world, view.now));
}

export const rankedOf = (view: View, scope: ListScope): RankedCafes | null =>
  rankedIn(cityOf(view), scope);

export const searchOf = (view: View, query: string): CafeSearch => searchIn(cityOf(view), query);

export function cafePageOf(view: View, id: string): CafePage | null {
  const page = cafePageIn(cityOf(view), id, new Date(view.now));
  const events = mapEventsOf(view.world, view.now).filter((e) => e.cafeId === id);
  return (
    page && {
      ...pageWithReviews(page, view.world, view.world.auth.session?.userId ?? null),
      events,
    }
  );
}
