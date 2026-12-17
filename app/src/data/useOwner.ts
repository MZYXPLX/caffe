// The café owner's reads for the screens (page 14). They read again when the account, reviews,
// events, visits or the clock change, so a reply, a report, a saved look or a scan shows at once.
// Writes: `ownerData()`.
import { useCallback } from 'react';

import { dataSource } from './active';
import type {
  LookView,
  ManageCafe,
  OwnedCafe,
  OwnerReview,
  OwnerReviewFilter,
  OwnerReviews,
} from './ownerTypes';
import type { Topic } from './source';
import { useData, type Loaded } from './useData';

const TOPICS: Topic[] = ['account', 'cards', 'clock', 'events', 'reviews'];

export const ownerData = () => dataSource().owner;

const none = () => Promise.resolve(null);

export function useOwnedCafes(): Loaded<OwnedCafe[] | null> {
  const load = useCallback(() => ownerData().cafes(), []);
  return useData(load, ['account']);
}

export function useManageCafe(cafeId: string | undefined): Loaded<ManageCafe | null> {
  const load = useCallback(() => (cafeId ? ownerData().manage(cafeId) : none()), [cafeId]);
  return useData(load, TOPICS);
}

export function useOwnerReviews(
  cafeId: string | undefined,
  filter: OwnerReviewFilter,
): Loaded<OwnerReviews | null> {
  const load = useCallback(
    () => (cafeId ? ownerData().reviews(cafeId, filter) : none()),
    [cafeId, filter],
  );
  return useData(load, TOPICS);
}

export function useOwnerReview(
  reviewId: string | undefined,
): Loaded<(OwnerReview & { cafeId: string; cafeName: string }) | null> {
  const load = useCallback(() => (reviewId ? ownerData().review(reviewId) : none()), [reviewId]);
  return useData(load, TOPICS);
}

export function useCafeLook(cafeId: string | undefined): Loaded<LookView | null> {
  const load = useCallback(() => (cafeId ? ownerData().look(cafeId) : none()), [cafeId]);
  return useData(load, TOPICS);
}
