// Reviews from verified visits (pages 8 and 14).

/** A review from a verified visit, as the café page shows it. */
export type CafeReview = {
  id: string;
  name: string;
  initials: string;
  /** The verified visit the review belongs to (ISO). */
  visitedAt: string;
  /** Overall, 1 to 5. */
  stars: number;
  text: string;
  /** The café's reply, if it wrote one. */
  reply: string | null;
};
