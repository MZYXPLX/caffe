// Review reads for the screens (boards 8.10 to 8.13). They read again when reviews, the account,
// visits or the clock change, so a review the customer posts shows at once.
import { useCallback } from 'react';

import { dataSource } from './active';
import type { CafeReviews, ReviewDraft, ReviewSort, ReviewToReport } from './reviewTypes';
import type { Topic } from './source';
import { useData, type Loaded } from './useData';

const REVIEW_TOPICS: Topic[] = ['account', 'cards', 'checkIn', 'clock', 'reviews'];

export const reviewsData = () => dataSource().reviews;

export function useCafeReviews(
  cafeId: string | undefined,
  sort: ReviewSort,
): Loaded<CafeReviews | null> {
  const load = useCallback(
    () => (cafeId ? reviewsData().cafeReviews(cafeId, sort) : Promise.resolve(null)),
    [cafeId, sort],
  );
  return useData(load, REVIEW_TOPICS);
}

export function useReviewDraft(cafeId: string | undefined): Loaded<ReviewDraft | null> {
  const load = useCallback(
    () => (cafeId ? reviewsData().reviewDraft(cafeId) : Promise.resolve(null)),
    [cafeId],
  );
  return useData(load, ['account', 'cards', 'checkIn', 'clock']);
}

export function useReviewToReport(reviewId: string | undefined): Loaded<ReviewToReport | null> {
  const load = useCallback(
    () => (reviewId ? reviewsData().reviewToReport(reviewId) : Promise.resolve(null)),
    [reviewId],
  );
  return useData(load, ['account']);
}
