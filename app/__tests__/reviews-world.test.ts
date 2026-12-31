// The reviews part of the simulated world against its rules (CLAUDE.md, Reviews, Ranking, Trust):
// verified visit in the last 30 days, one review per person per café, staff never review their own
// café, the limits, reporting and hiding only for the customer, and the rank by the ranking rule.
import { cafePageOf, cityOf, type View } from '../src/data/sim/read';
import {
  acceptTerms,
  cafeReviewsFrom,
  hideAuthor,
  pageWithReviews,
  reportReview,
  reviewAccess,
  SIM_TERMS,
  spreadFor,
  termsToAccept,
  validReview,
  visibleReviews,
  withReviews,
  writeReview,
} from '../src/data/sim/reviews';
import { DAY_MS } from '../src/data/sim/time';
import type { SimVisit, World } from '../src/data/sim/types';
import type { ReviewInput } from '../src/data/reviewTypes';
import { boardView, BOARD_START } from '../testing/world';

const NOW = BOARD_START;
const GROVE = 'grove-coffee';

function visit(userId: string, cafeId: string, daysAgo: number, undone = false): SimVisit {
  const at = new Date(NOW - daysAgo * DAY_MS).toISOString();
  return {
    id: `t-${userId}-${cafeId}-${daysAgo}`,
    userId,
    cafeId,
    brandId: cafeId,
    staffId: null,
    drinks: 1,
    method: 'pass',
    deviceId: null,
    codeWindow: null,
    at,
    undoneAt: undone ? at : null,
    undoneStaffId: null,
    punchesNet: 1,
    rewardIds: [],
  };
}

function withVisits(world: World, visits: SimVisit[]): World {
  return { ...world, loyalty: { ...world.loyalty, visits: [...world.loyalty.visits, ...visits] } };
}

// Ayesha has accepted the review terms, except in the tests about them.
const asked = boardView().world;
const base: World = { ...asked, reviews: acceptTerms(asked.reviews, 'ayesha', SIM_TERMS) };
const good: ReviewInput = { stars: 5, parts: {}, tags: [], text: 'Lovely.' };

describe('who may review', () => {
  test('Ayesha last visited Grove 52 days ago: no review until she checks in again', () => {
    const access = reviewAccess(base, 'ayesha', GROVE, NOW);
    expect(access).toMatchObject({ kind: 'noVisit', needs: 'scan' });
    const last = access.kind === 'noVisit' ? Date.parse(access.lastVisitAt!) : NOW;
    expect(Math.floor((NOW - last) / DAY_MS)).toBe(52);
    expect(writeReview(base, 'ayesha', GROVE, good, NOW)).toBeNull();
  });

  test('a visit 29 days ago opens it; 31 days ago does not', () => {
    const recent = withVisits(base, [visit('ayesha', GROVE, 29)]);
    expect(reviewAccess(recent, 'ayesha', GROVE, NOW).kind).toBe('open');
    const old = withVisits(base, [visit('ayesha', GROVE, 31)]);
    expect(reviewAccess(old, 'ayesha', GROVE, NOW).kind).toBe('noVisit');
  });

  test('an undone visit does not count', () => {
    const undone = withVisits(base, [visit('ayesha', GROVE, 2, true)]);
    expect(reviewAccess(undone, 'ayesha', GROVE, NOW).kind).toBe('noVisit');
  });

  test('staff cannot review their own café, even after a visit', () => {
    const world = withVisits(base, [visit('hina', GROVE, 1)]);
    expect(reviewAccess(world, 'hina', GROVE, NOW)).toEqual({ kind: 'staff' });
    expect(writeReview(world, 'hina', GROVE, good, NOW)).toBeNull();
  });

  test('nobody signed in', () => {
    expect(reviewAccess(base, null, GROVE, NOW)).toEqual({ kind: 'signedOut' });
  });
});

describe('the limits', () => {
  test('only overall stars are required', () => {
    expect(validReview({ stars: 4, parts: {}, tags: [], text: '' })).toBe(true);
    expect(validReview({ stars: 0, parts: {}, tags: [], text: 'x' })).toBe(false);
    expect(validReview({ stars: 6, parts: {}, tags: [], text: 'x' })).toBe(false);
  });

  test('up to 3 tags, from the list, and 600 characters', () => {
    const tags = ['Good for work', 'Quiet', 'Plug sockets'];
    expect(validReview({ ...good, tags })).toBe(true);
    expect(validReview({ ...good, tags: [...tags, 'Good value'] })).toBe(false);
    expect(validReview({ ...good, tags: ['Made up'] })).toBe(false);
    expect(validReview({ ...good, text: 'a'.repeat(600) })).toBe(true);
    expect(validReview({ ...good, text: 'a'.repeat(601) })).toBe(false);
  });

  test('part scores are 1 to 5 when given', () => {
    expect(validReview({ ...good, parts: { coffee: 5, service: 1 } })).toBe(true);
    expect(validReview({ ...good, parts: { coffee: 0 } })).toBe(false);
  });
});

describe('the review terms', () => {
  const world = withVisits(asked, [visit('ayesha', GROVE, 3)]);

  test('a first review is refused until the current version is accepted', () => {
    expect(termsToAccept(world.reviews, 'ayesha')).toBe(SIM_TERMS);
    expect(writeReview(world, 'ayesha', GROVE, good, NOW)).toBeNull();
    const older = acceptTerms(world.reviews, 'ayesha', 'older');
    expect(writeReview({ ...world, reviews: older }, 'ayesha', GROVE, good, NOW)).toBeNull();
    const accepted = acceptTerms(world.reviews, 'ayesha', SIM_TERMS);
    expect(termsToAccept(accepted, 'ayesha')).toBeNull();
    expect(writeReview({ ...world, reviews: accepted }, 'ayesha', GROVE, good, NOW)).not.toBeNull();
  });

  test('someone who already has a review is not asked', () => {
    const mine = { ...world.reviews.reviews[0]!, authorId: 'ayesha' };
    expect(termsToAccept({ ...world.reviews, reviews: [mine] }, 'ayesha')).toBeNull();
  });
});

describe('one review per person per café', () => {
  const world = withVisits(base, [visit('ayesha', GROVE, 3)]);

  test('writing again edits it, and it comes first in every sort', () => {
    const first = writeReview(world, 'ayesha', GROVE, { ...good, stars: 2 }, NOW)!;
    const again = writeReview({ ...world, reviews: first }, 'ayesha', GROVE, good, NOW)!;
    const mine = again.reviews.filter((r) => r.cafeId === GROVE && r.authorId === 'ayesha');
    expect(mine).toHaveLength(1);
    expect(mine[0]!.stars).toBe(5);
    for (const sort of ['recent', 'highest', 'lowest', 'replies'] as const) {
      expect(visibleReviews(again, 'ayesha', GROVE, sort)[0]!.mine).toBe(true);
    }
  });
});

describe('score and rank', () => {
  test('a new review adds to the count and the average, and the rank follows the rule', () => {
    const view: View = { ...boardView(), world: withVisits(base, [visit('ayesha', GROVE, 3)]) };
    const before = cityOf(view).cafes.find((c) => c.id === GROVE)!;
    const reviews = writeReview(view.world, 'ayesha', GROVE, { ...good, stars: 1 }, NOW)!;
    const after = cityOf({ ...view, world: { ...view.world, reviews } }).cafes.find(
      (c) => c.id === GROVE,
    )!;
    expect(after.reviews).toBe(before.reviews + 1);
    expect(after.rating!).toBeLessThan(before.rating!);
    expect(after.rank).not.toBeNull();
  });

  test('enough low reviews move a café down its neighbourhood', () => {
    const city = cityOf(boardView());
    const grove = city.cafes.find((c) => c.id === GROVE)!;
    const many = Array.from({ length: 200 }, (_, k) => ({
      id: `x${k}`,
      cafeId: GROVE,
      authorId: `p${k}`,
      name: 'Someone Else',
      visitedAt: new Date(NOW).toISOString(),
      at: new Date(NOW).toISOString(),
      stars: 1,
      parts: {},
      tags: [],
      text: '',
      reply: null,
      checkedIn: false,
      seeded: false,
    }));
    const moved = withReviews(city, { ...base.reviews, reviews: many });
    const after = moved.cafes.find((c) => c.id === GROVE)!;
    expect(after.rank!.inArea).toBeGreaterThan(grove.rank!.inArea);
  });

  test('a café under 5 reviews has no rank', () => {
    const city = cityOf(boardView('newCafe'));
    expect(city.cafes.find((c) => c.id === GROVE)!.rank).toBeNull();
  });
});

describe('reporting and hiding', () => {
  const hira = base.reviews.reviews.find((r) => r.name === 'Hira Javed' && r.cafeId === GROVE)!;

  test('a report hides the review from the reporter only, and the score stays', () => {
    const reported = reportReview(base.reviews, 'ayesha', hira.id, 'Fake or spam', '', NOW)!;
    expect(reported.reports).toHaveLength(1);
    const ids = (userId: string) =>
      visibleReviews(reported, userId, GROVE, 'recent').map((r) => r.id);
    expect(ids('ayesha')).not.toContain(hira.id);
    expect(ids('hina')).toContain(hira.id);
    const view = boardView();
    const before = cafePageOf(view, GROVE)!.cafe;
    const after = cafePageOf({ ...view, world: { ...view.world, reviews: reported } }, GROVE)!.cafe;
    expect(after.rating).toBe(before.rating);
    expect(after.reviews).toBe(before.reviews);
  });

  test('hiding a person hides all their reviews, for that customer only', () => {
    const hidden = hideAuthor(base.reviews, 'ayesha', hira.id)!;
    expect(hidden.hiddenAuthors.ayesha).toEqual([hira.authorId]);
    expect(
      visibleReviews(hidden, 'ayesha', GROVE, 'recent').some((r) => r.name === 'Hira Javed'),
    ).toBe(false);
    expect(
      visibleReviews(hidden, 'hina', GROVE, 'recent').some((r) => r.name === 'Hira Javed'),
    ).toBe(true);
  });

  test('nobody reports or hides their own review', () => {
    const world = withVisits(base, [visit('ayesha', GROVE, 3)]);
    const reviews = writeReview(world, 'ayesha', GROVE, good, NOW)!;
    const mine = reviews.reviews.find((r) => r.authorId === 'ayesha')!;
    expect(reportReview(reviews, 'ayesha', mine.id, 'Fake or spam', '', NOW)).toBeNull();
    expect(hideAuthor(reviews, 'ayesha', mine.id)).toBeNull();
  });
});

describe('what the screens read', () => {
  test('All reviews: the board spread for Grove adds up to its count', () => {
    const view = boardView();
    const page = cafePageOf(view, GROVE)!;
    const all = cafeReviewsFrom(page, view.world, 'ayesha', NOW, 'recent');
    expect(all.spread).toEqual([87, 28, 8, 4, 1]);
    expect(all.spread.reduce((a, b) => a + b, 0)).toBe(page.cafe.reviews);
  });

  test('With replies keeps only reviews the café answered', () => {
    const list = visibleReviews(base.reviews, 'ayesha', GROVE, 'replies');
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((r) => r.reply !== null)).toBe(true);
  });

  test('the café page shows the two latest reviews', () => {
    const view = boardView();
    const page = pageWithReviews(cafePageOf(view, GROVE)!, view.world, 'ayesha', NOW);
    expect(page.details.reviews.map((r) => r.name)).toEqual(['Zainab Qureshi', 'Usman Tariq']);
  });

  test('an invented spread averages near the rating and adds up', () => {
    const spread = spreadFor(4.3, 47);
    expect(spread.reduce((a, b) => a + b, 0)).toBe(47);
    const mean = spread.reduce((s, n, i) => s + n * (5 - i), 0) / 47;
    expect(Math.abs(mean - 4.3)).toBeLessThan(0.15);
  });
});
