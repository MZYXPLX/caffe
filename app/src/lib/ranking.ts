// Café rankings (CLAUDE.md, Ranking): a score for each café from its verified reviews, pulled
// toward the city average while it has few, and the place that score gives it in its
// neighbourhood and in its city. Rank is never paid for: nothing here reads anything but reviews.
// The server keeps the same rule for `cafe_scores` (M8); the invented data uses it too, so its
// ranks and its lists agree.
import { RANKED_FROM_REVIEWS } from './cafe';

/** C: every café starts with this many reviews' worth of the city average. */
export const PRIOR_REVIEWS = 10;

/** w: a review's weight halves every 12 months. */
export const WEIGHT_HALF_LIFE_DAYS = 365;

/** A review's weight by its age: 1 today, 0.5 at a year, 0.25 at two. */
export const reviewWeight = (ageDays: number) =>
  0.5 ** (Math.max(0, ageDays) / WEIGHT_HALF_LIFE_DAYS);

/** What the score needs from a café's reviews: the sum of w, and the sum of w times the stars. */
export type ReviewSums = { weight: number; weightedStars: number };

export function sumReviews(reviews: readonly { stars: number; ageDays: number }[]): ReviewSums {
  return reviews.reduce(
    (sums, { stars, ageDays }) => {
      const w = reviewWeight(ageDays);
      return { weight: sums.weight + w, weightedStars: sums.weightedStars + w * stars };
    },
    { weight: 0, weightedStars: 0 },
  );
}

/** m: the city's average star, every review counted by its weight; 0 with no reviews. */
export function cityAverage(cafes: readonly ReviewSums[]): number {
  const weight = cafes.reduce((sum, cafe) => sum + cafe.weight, 0);
  const stars = cafes.reduce((sum, cafe) => sum + cafe.weightedStars, 0);
  return weight > 0 ? stars / weight : 0;
}

/** score = (C × m + Σ w·r) / (C + Σ w). */
export function cafeScore(sums: ReviewSums, average: number): number {
  return (PRIOR_REVIEWS * average + sums.weightedStars) / (PRIOR_REVIEWS + sums.weight);
}

/** A café as ranking sees it: where it is, how many reviews it has, and their sums. */
export type Rankable = {
  id: string;
  name: string;
  /** Its neighbourhood. */
  area: string;
  reviews: number;
  sums: ReviewSums;
};

/** A café's place in its neighbourhood and in the city, from 1. */
export type Places = { inArea: number; inCity: number };

/**
 * Every café's place, best score first, in its neighbourhood and in the city (all the cafés
 * given are one city's). A café with under 5 reviews has none: it shows "New". Equal scores go
 * to the café with more reviews, then by name: a working choice, the rules do not say.
 */
export function rankCafes(cafes: readonly Rankable[]): Map<string, Places | null> {
  const average = cityAverage(cafes.map((cafe) => cafe.sums));
  const scored = cafes
    .filter((cafe) => cafe.reviews >= RANKED_FROM_REVIEWS)
    .map((cafe) => ({ cafe, score: cafeScore(cafe.sums, average) }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.cafe.reviews - a.cafe.reviews ||
        a.cafe.name.localeCompare(b.cafe.name),
    );

  const places = new Map<string, Places | null>(cafes.map((cafe) => [cafe.id, null]));
  const inArea = new Map<string, number>();
  scored.forEach(({ cafe }, k) => {
    const place = (inArea.get(cafe.area) ?? 0) + 1;
    inArea.set(cafe.area, place);
    places.set(cafe.id, { inArea: place, inCity: k + 1 });
  });
  return places;
}
