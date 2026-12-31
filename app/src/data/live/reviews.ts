// Reviews, ratings and ranks from the server (C3): all reviews of a café, writing one, reporting one
// and hiding a person (8.10 to 8.13), and the owner's reviews, reply and report (14.4 to 14.7). The
// server works out every score and rank and decides who may review; nothing is worked out here.
import type { Database } from '../../lib/database.types';
import { clearPictures } from '../../lib/pictures';
import { rankOrder, scaleOf } from '../../lib/rankedList';
import type { TypedSupabaseClient } from '../../lib/supabase';
import type { OwnerResult, OwnerReview, OwnerSource } from '../ownerTypes';
import type {
  CafeReviews,
  ReviewAccess,
  ReviewItem,
  ReviewParts,
  ReviewsSource,
  ReviewToReport,
} from '../reviewTypes';
import type { DataSource } from '../source';
import type { MapCafe } from '../types';
import { liveOwner } from './owner';

type RankJson = { area: string; in_area: number; in_city: number };
/** What the server says of a café's reviews. `rating` and `rank` are null under 5 of them. */
type ScoreJson = { rating: number | null; count: number; rank: RankJson | null };
type ItemJson = {
  id: string;
  name: string;
  initials: string;
  visited_at: string;
  stars: number;
  tags: string[];
  text: string;
  reply: string | null;
  mine: boolean;
  /** Not there from a server without check-ins; so are the last four below. */
  checked_in?: boolean;
};
type AccessJson = {
  kind: 'open' | 'noVisit' | 'staff' | 'signedOut' | 'removed';
  visited_at?: string;
  checked_in?: boolean;
  terms?: string;
  needs?: 'scan' | 'check_in';
  last_visit_at?: string | null;
};
type ReviewsJson = ScoreJson & {
  parts: ReviewParts | null;
  spread: CafeReviews['spread'];
  tags: { label: string; count: number }[];
  access: AccessJson;
  total: number;
  reviews: ItemJson[];
};
type DraftJson = {
  access: AccessJson;
  mine:
    | ({ stars: number; tags: string[]; text: string } & {
        [K in keyof ReviewParts]: number | null;
      })
    | null;
  /** Only there when the person has review terms to accept. */
  terms?: string;
};
type ToReportJson = {
  id: string;
  cafe_id: string;
  cafe_name: string;
  author: string;
  visited_at: string;
  mine: boolean;
};
type OwnerItemJson = ItemJson & { reported: boolean };
type OwnerReviewsJson = ScoreJson & {
  counts: { no_reply: number; all: number; reported: number };
  reviews: OwnerItemJson[];
};

export type ScoreRow = Pick<
  Database['public']['Tables']['cafe_scores']['Row'],
  | 'cafe_id'
  | 'reviews'
  | 'rating'
  | 'coffee'
  | 'atmosphere'
  | 'service'
  | 'rank_in_area'
  | 'rank_in_city'
>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SCORE_COLUMNS =
  'cafe_id, reviews, rating, coffee, atmosphere, service, rank_in_area, rank_in_city';
/** The most reviews the server gives at once. */
export const PAGE = 50;
/** How many the café page shows. */
const LATEST = 2;

/**
 * A review the Commotion team removed cannot be written again. The app has no words for that, so it
 * shows the closed state it has, which then says that nothing opens it.
 */
export function accessOf(json: AccessJson): ReviewAccess {
  switch (json.kind) {
    case 'open':
      return {
        kind: 'open',
        visitedAt: json.visited_at!,
        checkedIn: json.checked_in ?? false,
        terms: json.terms ?? null,
      };
    case 'noVisit':
      return {
        kind: 'noVisit',
        needs: json.needs === 'check_in' ? 'checkIn' : 'scan',
        lastVisitAt: json.last_visit_at ?? null,
      };
    case 'removed':
      return { kind: 'noVisit', needs: null, lastVisitAt: null };
    default:
      return { kind: json.kind };
  }
}

const itemOf = (r: ItemJson): ReviewItem => ({
  id: r.id,
  name: r.name,
  initials: r.initials,
  visitedAt: r.visited_at,
  checkedIn: r.checked_in ?? false,
  stars: r.stars,
  tags: r.tags,
  text: r.text,
  reply: r.reply,
  mine: r.mine,
});

const ownerItemOf = (r: OwnerItemJson): OwnerReview => ({
  id: r.id,
  name: r.name,
  initials: r.initials,
  visitedAt: r.visited_at,
  checkedIn: r.checked_in ?? false,
  stars: r.stars,
  text: r.text,
  reply: r.reply,
  reported: r.reported,
});

const rankOf = (rank: RankJson | null) =>
  rank && { area: rank.area, inArea: rank.in_area, inCity: rank.in_city };

/** The café with its rating, count and rank as the server's reviews give them. */
const scored = (cafe: MapCafe, score: ScoreJson): MapCafe => ({
  ...cafe,
  rating: score.rating,
  reviews: score.count,
  rank: rankOf(score.rank),
});

/** The café with its row of cafe_scores; without one nobody has reviewed it. */
export const withScore = (cafe: MapCafe, row: ScoreRow | undefined): MapCafe =>
  scored(cafe, {
    rating: row?.rating ?? null,
    count: row?.reviews ?? 0,
    rank:
      row && row.rank_in_area !== null && row.rank_in_city !== null
        ? { area: cafe.area, in_area: row.rank_in_area, in_city: row.rank_in_city }
        : null,
  });

type Failure = { code?: string };
type Answer = { data: unknown; error: Failure | null };

/** Throws on a read error, so a screen shows its error state. */
function read<T>({ data, error }: Answer): T | null {
  if (error) throw error;
  return data as T | null;
}

/** As `read`, but null where the caller does not own the café or the review is gone. */
function readAsOwner<T>(answer: Answer): T | null {
  const code = answer.error?.code;
  return code === '42501' || code === 'P0002' ? null : read<T>(answer);
}

/** Reads on until every review is in: the server gives at most PAGE at once. */
async function whole<T extends { reviews: { id: string }[] }>(
  page: (offset: number) => Promise<T | null>,
  total: (first: T) => number,
): Promise<T | null> {
  const first = await page(0);
  if (!first) return null;
  // By id, as a review may move between pages while they are read.
  const found = new Map(first.reviews.map((r) => [r.id, r]));
  for (let offset = PAGE; offset < total(first); offset += PAGE) {
    const next = await page(offset);
    if (!next?.reviews.length) break;
    for (const review of next.reviews) if (!found.has(review.id)) found.set(review.id, review);
  }
  return { ...first, reviews: [...found.values()] };
}

/** The server's refusals by SQLSTATE. The screens say one thing for all of them. */
const REFUSALS: Record<string, string> = {
  '42501': 'not_owner',
  P0002: 'not_found',
  '22023': 'length',
  CF073: 'words',
  CF122: 'day',
};

/** What the live source already has, handed over so the two files do not import each other. */
export type ReviewTools = {
  client: () => TypedSupabaseClient | null;
  signedInUser: (db: TypedSupabaseClient) => Promise<string | null>;
  /** Every screen that shows the person's own data reads again. */
  changed: () => void;
  /** The café itself: its name, look, hours and place. */
  cafePage: DataSource['cafePage'];
};

type Me = { db: TypedSupabaseClient; userId: string };

export function liveReviews({ client, signedInUser, changed, cafePage }: ReviewTools): {
  reviews: ReviewsSource;
  owner: OwnerSource;
} {
  async function signedIn(): Promise<Me | null> {
    const db = client();
    const userId = db && (await signedInUser(db));
    return db && userId ? { db, userId } : null;
  }

  /**
   * Runs a write as the signed-in person. After an answer from the server, a refusal too, the
   * screens read again: a visit that has run out then shows as the closed Write a review.
   */
  async function write(
    id: string,
    run: (me: Me) => PromiseLike<{ error: Failure | null }>,
    done?: (me: Me) => void,
  ): Promise<OwnerResult> {
    try {
      const me = await signedIn();
      if (!me) return { ok: false, reason: 'signed_out' };
      if (!UUID.test(id)) return { ok: false, reason: 'not_found' };
      const { error } = await run(me);
      // No code from the server: the network failed, and nothing is known to have changed.
      if (error && !error.code) return { ok: false, reason: 'not_saved' };
      if (!error) done?.(me);
      changed();
      return error ? { ok: false, reason: REFUSALS[error.code!] ?? 'not_saved' } : { ok: true };
    } catch {
      return { ok: false, reason: 'not_saved' };
    }
  }

  /**
   * Reviews this person reported or hid the writer of since the app opened. The server no longer
   * gives them, but Report sent (8.13), which still names the writer, reads again meanwhile.
   */
  const acted = new Map<string, { userId: string; review: ReviewToReport }>();
  let lastRead: { userId: string; review: ReviewToReport } | null = null;
  const keep = ({ userId }: Me, reviewId: string) => {
    if (lastRead?.review.id === reviewId && lastRead.userId === userId) {
      acted.set(reviewId, lastRead);
    }
  };

  const reviews: ReviewsSource = {
    async cafeReviews(cafeId, sort) {
      const me = await signedIn();
      if (!me || !UUID.test(cafeId)) return null;
      const [page, found] = await Promise.all([
        cafePage(cafeId),
        whole(
          async (offset) =>
            read<ReviewsJson>(
              await me.db.rpc('cafe_reviews', {
                p_cafe_id: cafeId,
                p_sort: sort,
                p_limit: PAGE,
                p_offset: offset,
              }),
            ),
          (first) => first.total,
        ),
      ]);
      return (
        page &&
        found && {
          cafe: scored(page.cafe, found),
          spread: found.spread,
          parts: found.parts,
          reviews: found.reviews.map(itemOf),
          access: accessOf(found.access),
        }
      );
    },

    async reviewDraft(cafeId) {
      if (!UUID.test(cafeId)) return null;
      const me = await signedIn();
      const [page, draft] = await Promise.all([
        cafePage(cafeId),
        me && me.db.rpc('review_draft', { p_cafe_id: cafeId }).then((r) => read<DraftJson>(r)),
      ]);
      if (!page) return null;
      if (!me) return { cafe: page.cafe, access: { kind: 'signedOut' }, mine: null, terms: null };
      if (!draft) return null;
      const { access, mine } = draft;
      return {
        cafe: page.cafe,
        access: accessOf(access),
        mine: mine && {
          stars: mine.stars,
          parts: {
            ...(mine.coffee === null ? {} : { coffee: mine.coffee }),
            ...(mine.atmosphere === null ? {} : { atmosphere: mine.atmosphere }),
            ...(mine.service === null ? {} : { service: mine.service }),
          },
          tags: mine.tags,
          text: mine.text,
        },
        terms: draft.terms ?? null,
      };
    },

    async postReview(cafeId, { stars, parts, tags, text }, accept) {
      return write(cafeId, async ({ db }) => {
        if (accept) {
          const accepted = await db.rpc('accept_review_terms', { p_version: accept });
          if (accepted.error) return accepted;
        }
        return db.rpc('post_review', {
          p_cafe_id: cafeId,
          p_stars: stars,
          p_coffee: parts.coffee,
          p_atmosphere: parts.atmosphere,
          p_service: parts.service,
          p_tags: tags,
          p_text: text,
        });
      });
    },

    async reviewToReport(reviewId) {
      const me = await signedIn();
      if (!me || !UUID.test(reviewId)) return null;
      const found = read<ToReportJson>(
        await me.db.rpc('review_to_report', { p_review_id: reviewId }),
      );
      if (!found) {
        const before = acted.get(reviewId);
        return before?.userId === me.userId ? before.review : null;
      }
      const review: ReviewToReport = {
        id: found.id,
        cafeId: found.cafe_id,
        cafeName: found.cafe_name,
        author: found.author,
        visitedAt: found.visited_at,
        mine: found.mine,
      };
      lastRead = { userId: me.userId, review };
      return review;
    },

    async reportReview(reviewId, reason, note) {
      const done = await write(
        reviewId,
        ({ db }) =>
          db.rpc('report_review', { p_review_id: reviewId, p_reason: reason, p_note: note }),
        (me) => keep(me, reviewId),
      );
      if (!done.ok && done.reason === 'day') return { ok: false, reason: 'day' };
      return { ok: done.ok };
    },

    async hideAuthorOf(reviewId) {
      const { ok } = await write(
        reviewId,
        ({ db }) => db.rpc('hide_review_author', { p_review_id: reviewId }),
        (me) => keep(me, reviewId),
      );
      if (ok) clearPictures();
      return { ok };
    },
  };

  const FILTERS = { noReply: 'no_reply', all: 'all', reported: 'reported' } as const;

  const owner: OwnerSource = {
    // Manage café itself, its numbers, the look and the event perk.
    ...liveOwner({ client, signedInUser, changed, cafePage }),

    async reviews(cafeId, filter) {
      const me = await signedIn();
      if (!me || !UUID.test(cafeId)) return null;
      const [page, found] = await Promise.all([
        cafePage(cafeId),
        whole(
          async (offset) =>
            readAsOwner<OwnerReviewsJson>(
              await me.db.rpc('owner_reviews', {
                p_cafe_id: cafeId,
                p_filter: FILTERS[filter],
                p_limit: PAGE,
                p_offset: offset,
              }),
            ),
          (first) => first.counts[FILTERS[filter]],
        ),
      ]);
      return (
        page &&
        found && {
          cafe: scored(page.cafe, found),
          rating: found.rating,
          count: found.count,
          rank: rankOf(found.rank),
          counts: {
            noReply: found.counts.no_reply,
            all: found.counts.all,
            reported: found.counts.reported,
          },
          reviews: found.reviews.map(ownerItemOf),
        }
      );
    },

    async review(reviewId) {
      const me = await signedIn();
      if (!me || !UUID.test(reviewId)) return null;
      const found = readAsOwner<OwnerItemJson & { cafe_id: string; cafe_name: string }>(
        await me.db.rpc('owner_review', { p_review_id: reviewId }),
      );
      return found && { ...ownerItemOf(found), cafeId: found.cafe_id, cafeName: found.cafe_name };
    },

    reply: (reviewId, text) =>
      write(reviewId, ({ db }) =>
        db.rpc('owner_reply_review', { p_review_id: reviewId, p_text: text }),
      ),

    deleteReply: (reviewId) =>
      write(reviewId, ({ db }) => db.rpc('owner_delete_reply', { p_review_id: reviewId })),

    report: (reviewId, reason, note) =>
      write(reviewId, ({ db }) =>
        db.rpc('owner_report_review', { p_review_id: reviewId, p_reason: reason, p_note: note }),
      ),
  };

  return { reviews, owner };
}

type CafeReads = Pick<DataSource, 'explore' | 'rankedCafes' | 'searchCafes' | 'cafePage'>;

/**
 * The café reads with the ratings, counts and ranks of the reviews: on the map, in the ranked lists
 * and search, in the order they give, and on the café page with its scores, tags and latest
 * reviews. Signed-out people get the ratings and ranks, which anyone may read, and no reviews.
 */
export function withReviews<T extends CafeReads>(
  source: T,
  { client, signedInUser }: Pick<ReviewTools, 'client' | 'signedInUser'>,
): T {
  /** Puts the scores on cafés. One read holds every café that has a review. */
  async function scorer(): Promise<(cafe: MapCafe) => MapCafe> {
    const db = client();
    if (!db) return (cafe) => cafe;
    const rows = read<ScoreRow[]>(await db.from('cafe_scores').select(SCORE_COLUMNS)) ?? [];
    const byCafe = new Map(rows.map((row) => [row.cafe_id, row]));
    return (cafe) => withScore(cafe, byCafe.get(cafe.id));
  }

  const reads: CafeReads = {
    async explore() {
      const [found, score] = await Promise.all([source.explore(), scorer()]);
      return found && { ...found, cafes: found.cafes.map(score) };
    },

    async rankedCafes(scope) {
      const [found, score] = await Promise.all([source.rankedCafes(scope), scorer()]);
      return found && { ...found, cafes: rankOrder(found.cafes.map(score), scaleOf(found)) };
    },

    async searchCafes(query) {
      const [found, score] = await Promise.all([source.searchCafes(query), scorer()]);
      return (
        found && {
          ...found,
          inArea: found.inArea && {
            ...found.inArea,
            // In a group each neighbourhood has its own first place, so the city's decide.
            cafes: rankOrder(
              found.inArea.cafes.map(score),
              found.inArea.areas.length > 1 ? 'city' : 'area',
            ),
          },
          // As the server gives them: the best matches first, and the best ranked among equals.
          named: found.named.map(score),
        }
      );
    },

    async cafePage(id) {
      const db = client();
      if (!db || !UUID.test(id)) return source.cafePage(id);
      if (!(await signedInUser(db))) {
        const [page, row] = await Promise.all([
          source.cafePage(id),
          db
            .from('cafe_scores')
            .select(SCORE_COLUMNS)
            .eq('cafe_id', id)
            .maybeSingle()
            .then((r) => read<ScoreRow>(r)),
        ]);
        if (!page) return null;
        const { coffee, atmosphere, service } = row ?? {};
        return {
          ...page,
          reviewAccess: { kind: 'signedOut' },
          cafe: withScore(page.cafe, row ?? undefined),
          details: {
            ...page.details,
            scores:
              coffee != null && atmosphere != null && service != null
                ? { coffee, atmosphere, service }
                : null,
          },
        };
      }
      const [page, found] = await Promise.all([
        source.cafePage(id),
        db
          .rpc('cafe_reviews', { p_cafe_id: id, p_sort: 'recent', p_limit: LATEST })
          .then((r) => read<ReviewsJson>(r)),
      ]);
      if (!page || !found) return page;
      return {
        ...page,
        cafe: scored(page.cafe, found),
        details: {
          ...page.details,
          scores: found.parts,
          tags: found.tags,
          reviews: found.reviews.map((r) => {
            const {
              id: reviewId,
              name,
              initials,
              visitedAt,
              checkedIn,
              stars,
              text,
              reply,
            } = itemOf(r);
            return { id: reviewId, name, initials, visitedAt, checkedIn, stars, text, reply };
          }),
        },
        reviewAccess: accessOf(found.access),
      };
    },
  };
  return { ...source, ...reads };
}
