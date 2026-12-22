// The review reads and writes of the simulated world (boards 8.10 to 8.13), for the data source.
import type { ReviewsSource } from '../reviewTypes';
import { worldNow } from './counter';
import { cafePageOf, placeOf, type View } from './read';
import {
  acceptTerms,
  cafeReviewsFrom,
  hideAuthor,
  reportReview,
  reviewDraftFrom,
  reviewToReportOf,
  writeReview,
} from './reviews';
import { actOnWorld, loadWorld } from './store';

async function view(): Promise<View> {
  const world = await loadWorld();
  return { world, now: worldNow(world), position: placeOf(world.place.location) };
}

const userOf = (v: View) => v.world.auth.session?.userId ?? null;

export const simReviews: ReviewsSource = {
  async cafeReviews(cafeId, sort) {
    const v = await view();
    const page = cafePageOf(v, cafeId);
    return page && cafeReviewsFrom(page, v.world, userOf(v), v.now, sort);
  },

  async reviewDraft(cafeId) {
    const v = await view();
    const page = cafePageOf(v, cafeId);
    return page && reviewDraftFrom(page, v.world, userOf(v), v.now);
  },

  postReview: (cafeId, input, accept) =>
    actOnWorld((world) => {
      const userId = world.auth.session?.userId;
      if (!userId) return { patch: null, result: { ok: false } };
      const accepted = accept ? acceptTerms(world.reviews, userId, accept) : world.reviews;
      const reviews = writeReview(
        { ...world, reviews: accepted },
        userId,
        cafeId,
        input,
        worldNow(world),
      );
      return { patch: reviews && { reviews }, result: { ok: reviews !== null } };
    }),

  async reviewToReport(reviewId) {
    const world = await loadWorld();
    return reviewToReportOf(world, world.auth.session?.userId ?? null, reviewId);
  },

  reportReview: (reviewId, reason, note) =>
    actOnWorld((world) => {
      const userId = world.auth.session?.userId;
      const reviews = userId
        ? reportReview(world.reviews, userId, reviewId, reason, note, worldNow(world))
        : null;
      return { patch: reviews && { reviews }, result: { ok: reviews !== null } };
    }),

  hideAuthorOf: (reviewId) =>
    actOnWorld((world) => {
      const userId = world.auth.session?.userId;
      const reviews = userId ? hideAuthor(world.reviews, userId, reviewId) : null;
      return { patch: reviews && { reviews }, result: { ok: reviews !== null } };
    }),
};
