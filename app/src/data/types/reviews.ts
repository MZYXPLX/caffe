// Reviews from verified visits (pages 8 and 14).

/** A review from a verified visit, as the café page shows it. */
export type CafeReview = {
  id: string;
  name: string;
  initials: string;
  /** The visit the review belongs to (ISO). With `checkedIn` only its day is true. */
  visitedAt: string;
  /** From a check-in at a café without a punch card ("Checked in"), not from a barista's scan. It stays. */
  checkedIn: boolean;
  /** Overall, 1 to 5. */
  stars: number;
  text: string;
  /** The café's reply, if it wrote one. */
  reply: string | null;
};
