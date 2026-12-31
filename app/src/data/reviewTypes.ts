// What the review screens read and send (boards 8.10 to 8.13). Reviews come only from verified
// visits: one per person per café, editable (CLAUDE.md, Reviews). Hiding and reporting change
// what one person sees, never a café's score.
import type { MapCafe } from './types';

/** The order of All reviews (8.10). The customer's own review always comes first. */
export type ReviewSort = 'recent' | 'highest' | 'lowest' | 'replies';

/** Coffee, atmosphere and service, 1 to 5 each. */
export type ReviewParts = { coffee: number; atmosphere: number; service: number };

/** One review as All reviews lists it. */
export type ReviewItem = {
  id: string;
  name: string;
  initials: string;
  /** The verified visit the review belongs to (ISO). */
  visitedAt: string;
  /** From a check-in at a café without a punch card ("Checked in"), not from a barista's scan. It stays. */
  checkedIn: boolean;
  /** Overall, 1 to 5. */
  stars: number;
  tags: string[];
  text: string;
  /** The café's reply, if it wrote one. */
  reply: string | null;
  /** The customer's own: Edit in place of Report. */
  mine: boolean;
};

/**
 * Whether the person may write (or edit) a review here, and if not, why:
 * - `open`: they may. `checkedIn`: for a check-in, at a café without a punch card. `terms`: the review
 *   terms to accept first, by their version; null for none;
 * - `noVisit`: not in the last 30 days. `needs` is what opens it, a barista's scan or, at a café
 *   without a punch card, a check-in; null when nothing does, for the team removed their review.
 *   `lastVisitAt` is the last one before that: they have been here, only too long ago;
 * - `staff`: they work here.
 */
export type ReviewAccess =
  | { kind: 'open'; visitedAt: string; checkedIn: boolean; terms: string | null }
  | { kind: 'noVisit'; needs: 'scan' | 'checkIn' | null; lastVisitAt: string | null }
  | { kind: 'staff' }
  | { kind: 'signedOut' };

/** All reviews of one café (8.10). */
export type CafeReviews = {
  cafe: MapCafe;
  /** How many reviews have each star, 5 first: [5, 4, 3, 2, 1]. */
  spread: [number, number, number, number, number];
  /** Average part scores; null until it has reviews. */
  parts: ReviewParts | null;
  /** Sorted, the customer's own first, without the ones they reported or hid. */
  reviews: ReviewItem[];
  access: ReviewAccess;
};

/** What Write a review opens with (8.11): the customer's own review to edit, if any. */
export type ReviewDraft = {
  cafe: MapCafe;
  access: ReviewAccess;
  mine: ReviewInput | null;
  /** The version of the review terms to accept before this review can go out; null for none. */
  terms: string | null;
};

/** What a review sends. Only `stars` is required. */
export type ReviewInput = {
  stars: number;
  parts: Partial<ReviewParts>;
  /** Up to 3, from REVIEW_TAGS. */
  tags: string[];
  /** Up to 600 characters. */
  text: string;
};

/** The review a report is about (8.12), and whose it is. */
export type ReviewToReport = {
  id: string;
  cafeId: string;
  cafeName: string;
  author: string;
  visitedAt: string;
  mine: boolean;
};

export const REVIEW_TAGS = [
  'Good for work',
  'Quiet',
  'Plug sockets',
  'Friendly staff',
  'Good value',
  'Busy at night',
] as const;

export const REPORT_REASONS = [
  'Rude, hateful or threatening',
  'Shares private details',
  'Fake or spam',
  'Not about this café',
  'Something else',
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

export const REVIEW_MAX_CHARS = 600;
export const REVIEW_MAX_TAGS = 3;
/** A visit counts toward reviewing for this long (CLAUDE.md, Ranking). */
export const REVIEW_VISIT_DAYS = 30;

/** What the review screens can ask of the data. */
export type ReviewsSource = {
  cafeReviews(cafeId: string, sort: ReviewSort): Promise<CafeReviews | null>;
  reviewDraft(cafeId: string): Promise<ReviewDraft | null>;
  /**
   * Writes the customer's review, or edits it. Refused without access, or while there are terms to
   * accept. `accept` is the version they just accepted, kept before the review is written. The reason
   * is `words` when the text has a word that is not allowed.
   */
  postReview(
    cafeId: string,
    input: ReviewInput,
    accept?: string,
  ): Promise<{ ok: boolean; reason?: string }>;
  reviewToReport(reviewId: string): Promise<ReviewToReport | null>;
  /** Reports a review; the reporter no longer sees it. */
  /** `reason` is `day` when somebody has reported too much in 24 hours. */
  reportReview(
    reviewId: string,
    reason: ReportReason,
    note: string,
  ): Promise<{ ok: boolean; reason?: string }>;
  /** Hides every review and the name of the person who wrote this one, for the customer only. */
  hideAuthorOf(reviewId: string): Promise<{ ok: boolean }>;
};

export const emptyReviews: ReviewsSource = {
  cafeReviews: async () => null,
  reviewDraft: async () => null,
  postReview: async () => ({ ok: false }),
  reviewToReport: async () => null,
  reportReview: async () => ({ ok: false }),
  hideAuthorOf: async () => ({ ok: false }),
};
