// The reviews part of the simulated world (boards 8.6, 8.10 to 8.13), and its rules from CLAUDE.md
// (Reviews, Ranking, Trust):
// - only a customer with a verified visit to the café in the last 30 days may review it; at a café
//   without a punch card a check-in is that visit, and the review says so;
// - one review per customer per café: writing again edits it;
// - staff never review their own café;
// - overall stars 1 to 5 are required; coffee, atmosphere and service are optional; up to 3 tags
//   and 600 characters;
// - a report, or hiding a person, changes what the customer sees, never the café's score;
// - the score and rank follow the ranking rule (lib/ranking) with every review counted.
// The invented cafés carry their review counts and averages (invented/explore); the reviews kept
// here are the ones a screen shows in full. A review the customer writes is added to the count.
import { hasCard } from '../../lib/cafe';
import { rankCafes } from '../../lib/ranking';
import { BRANDS, CITY_CAFES, STAFF, type InventedCity } from '../invented';
import {
  REVIEW_MAX_CHARS,
  REVIEW_MAX_TAGS,
  REVIEW_TAGS,
  REVIEW_VISIT_DAYS,
  type CafeReviews,
  type ReportReason,
  type ReviewAccess,
  type ReviewDraft,
  type ReviewInput,
  type ReviewItem,
  type ReviewParts,
  type ReviewSort,
  type ReviewToReport,
} from '../reviewTypes';
import type { CafeDetails, CafePage, CafeReview, MapCafe } from '../types';
import { lastCheckInAt } from './rules/checkIns';
import { DAY_MS, dayStart } from './time';
import type { World } from './types';

export type SimReview = {
  id: string;
  cafeId: string;
  /** A customer's account id, or an invented reviewer's id ("r:…"). */
  authorId: string;
  name: string;
  /** The verified visit the review belongs to (ISO). */
  visitedAt: string;
  /** When it was written or last edited (ISO). */
  at: string;
  stars: number;
  parts: Partial<ReviewParts>;
  tags: string[];
  text: string;
  reply: string | null;
  /** From a check-in at a café without a punch card. */
  checkedIn: boolean;
  /** Invented before the world began: already in the café's count and average. */
  seeded: boolean;
};

export type SimReport = {
  id: string;
  reviewId: string;
  userId: string;
  reason: ReportReason;
  note: string;
  at: string;
};

export type ReviewsPart = {
  reviews: SimReview[];
  reports: SimReport[];
  /** By customer: the people whose reviews and name they hid, for themselves only. */
  hiddenAuthors: Record<string, string[]>;
  /** By customer: reviews they reported, which they no longer see. */
  hiddenReviews: Record<string, string[]>;
  /** By customer: the version of the review terms they accepted last. */
  acceptedTerms: Record<string, string>;
  seq: number;
};

// ---------------------------------------------------------------------------------------------
// The seed

type Seed = {
  name: string;
  daysAgo: number;
  stars: number;
  tags: string[];
  text: string;
  reply?: string;
};

/** Grove's reviews are the boards' own words; the others' are made up. Every person is invented. */
const WRITTEN: Record<string, Seed[]> = {
  'grove-coffee': [
    {
      name: 'Zainab Qureshi',
      daysAgo: 5,
      stars: 5,
      tags: ['Good for work', 'Quiet mornings'],
      text: 'The flat white is consistent and the upstairs room stays quiet until about 9. It gets loud after that, so come early if you need to work.',
      reply: 'Thank you, Zainab. We have added more plug sockets upstairs this month.',
    },
    {
      name: 'Usman Tariq',
      daysAgo: 10,
      stars: 4,
      tags: ['Good value'],
      text: 'Good pour-over and fair prices, Rs 650 for a large latte. Parking on MM Alam Road is hard after 5.',
    },
    {
      name: 'Hira Javed',
      daysAgo: 18,
      stars: 3,
      tags: ['Busy at weekends'],
      text: 'Coffee was good but we waited 20 minutes for two cappuccinos on a Saturday.',
      reply: 'Sorry for the wait, Hira. There are two of us behind the counter on Saturdays now.',
    },
    {
      name: 'Maryam Aslam',
      daysAgo: 26,
      stars: 5,
      tags: ['Plug sockets', 'Good for work'],
      text: 'Spent a whole afternoon upstairs with my laptop. Nobody rushed me and the second coffee came to the table.',
    },
    {
      name: 'Faraz Khan',
      daysAgo: 41,
      stars: 2,
      tags: ['Busy at night'],
      text: 'Too loud after 5 for a conversation, and the music is turned up. Fine for a quick coffee to take away.',
      reply: 'Thanks, Faraz. We now keep the music lower downstairs in the evening.',
    },
  ],
  juniper: [
    {
      name: 'Sana Malik',
      daysAgo: 2,
      stars: 5,
      tags: ['Good for groups'],
      text: 'Bright, full of plants and the long table fits a group of eight. The cardamom latte is worth the walk.',
    },
    {
      name: 'Omar Farooq',
      daysAgo: 6,
      stars: 4,
      tags: ['Quiet'],
      text: 'Friendly and calm in the afternoon. Only a few plug sockets, so bring a charged laptop.',
      reply: 'Thanks, Omar. More sockets are on the way.',
    },
  ],
  // It has no punch card, so nobody there answers.
  fernhouse: [
    {
      name: 'Nida Hashmi',
      daysAgo: 4,
      stars: 5,
      tags: ['Good for groups'],
      text: 'Six of us sat in the garden until late and nobody hurried us. Order at the window and they bring it out.',
    },
    {
      name: 'Hamid Rauf',
      daysAgo: 9,
      stars: 4,
      tags: ['Quiet'],
      text: 'A shady corner for an afternoon with a book. The cold brew is strong, so ask for extra ice.',
    },
    {
      name: 'Sadia Noor',
      daysAgo: 21,
      stars: 3,
      tags: ['Busy at weekends'],
      text: 'Lovely garden, slow kitchen. On a Saturday the sandwiches took half an hour.',
    },
  ],
};

/** Two short reviews for every other café with reviews, so each page has some. Invented. */
const PLAIN: { name: string; text: string; tags: string[] }[] = [
  {
    name: 'Ahmed Raza',
    text: 'Friendly staff and a good cappuccino. It fills up after work, so come early for a table.',
    tags: ['Friendly staff'],
  },
  {
    name: 'Mehwish Iqbal',
    text: 'A calm place to read for an hour. The chai latte was better than the coffee.',
    tags: ['Quiet'],
  },
  {
    name: 'Daniyal Sheikh',
    text: 'Fair prices and quick service at the counter. Not many seats inside.',
    tags: ['Good value'],
  },
  {
    name: 'Rabia Anwar',
    text: 'Good iced latte on a hot afternoon. The music was a little loud for a call.',
    tags: ['Busy at night'],
  },
];

/** A café without a punch card has no barista who scans: there a check-in is the visit. */
const withCard = (cafeId: string) => {
  const cafe = CITY_CAFES.find((c) => c.id === cafeId);
  return cafe === undefined || hasCard(cafe);
};

const slug = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '-');
const iso = (ms: number) => new Date(ms).toISOString();

function seedOne(cafeId: string, seed: Seed, start: number, k: number): SimReview {
  const visited = start - seed.daysAgo * DAY_MS;
  return {
    id: `rv-${cafeId}-${k + 1}`,
    cafeId,
    authorId: `r:${slug(seed.name)}`,
    name: seed.name,
    visitedAt: iso(visited),
    at: iso(visited + 2 * 60 * 60 * 1000),
    stars: seed.stars,
    parts: {},
    tags: seed.tags,
    text: seed.text,
    reply: seed.reply ?? null,
    checkedIn: !withCard(cafeId),
    seeded: true,
  };
}

export function seedReviews(start: number): ReviewsPart {
  const reviews: SimReview[] = [];
  CITY_CAFES.forEach((cafe, c) => {
    const written = WRITTEN[cafe.id];
    if (written) {
      written.forEach((seed, k) => reviews.push(seedOne(cafe.id, seed, start, k)));
      return;
    }
    const count = Math.min(2, cafe.reviews);
    const near = Math.round(cafe.rating ?? 4);
    for (let k = 0; k < count; k++) {
      const plain = PLAIN[(c + k) % PLAIN.length]!;
      const stars = Math.min(5, Math.max(1, near - k));
      reviews.push(seedOne(cafe.id, { ...plain, daysAgo: 3 + 7 * k + (c % 5), stars }, start, k));
    }
  });
  return { reviews, reports: [], hiddenAuthors: {}, hiddenReviews: {}, acceptedTerms: {}, seq: 0 };
}

// ---------------------------------------------------------------------------------------------
// Rules

/** Whether a staff member of the café's brand: staff never review their own café. */
export function isStaffAt(userId: string, cafeId: string): boolean {
  const brand = BRANDS.find((b) => b.cafeIds.includes(cafeId));
  const cafes = brand ? brand.cafeIds : [cafeId];
  return STAFF.some((s) => s.userId === userId && !s.left && cafes.includes(s.cafeId));
}

/** The customer's latest verified visit to this café in the last 30 days, or null. */
export function verifiedVisitAt(
  world: World,
  userId: string,
  cafeId: string,
  now: number,
): string | null {
  const latest = lastVisitAt(world, userId, cafeId, now);
  return latest && Date.parse(latest) >= now - REVIEW_VISIT_DAYS * DAY_MS ? latest : null;
}

/** The latest one ever, or null. */
function lastVisitAt(world: World, userId: string, cafeId: string, now: number): string | null {
  let latest: string | null = null;
  for (const visit of world.loyalty.visits) {
    if (visit.userId !== userId || visit.cafeId !== cafeId || visit.undoneAt) continue;
    const at = Date.parse(visit.at);
    if (at > now) continue;
    if (!latest || at > Date.parse(latest)) latest = visit.at;
  }
  return latest;
}

export function reviewAccess(
  world: World,
  userId: string | null,
  cafeId: string,
  now: number,
): ReviewAccess {
  if (!userId) return { kind: 'signedOut' };
  if (isStaffAt(userId, cafeId)) return { kind: 'staff' };
  const terms = termsToAccept(world.reviews, userId);
  const visitedAt = verifiedVisitAt(world, userId, cafeId, now);
  if (visitedAt) return { kind: 'open', visitedAt, checkedIn: false, terms };
  const byCard = withCard(cafeId);
  const checkedInAt = byCard ? null : lastCheckInAt(world, userId, cafeId, now);
  if (checkedInAt) return { kind: 'open', visitedAt: checkedInAt, checkedIn: true, terms };
  return {
    kind: 'noVisit',
    needs: byCard ? 'scan' : 'checkIn',
    lastVisitAt: lastVisitAt(world, userId, cafeId, now),
  };
}

/** The invented server's version of the review terms. */
export const SIM_TERMS = 'invented-1';

/** The version this person has to accept before a review; null once accepted, or with a review up. */
export function termsToAccept(part: ReviewsPart, userId: string): string | null {
  const asked =
    part.acceptedTerms[userId] === SIM_TERMS || part.reviews.some((r) => r.authorId === userId);
  return asked ? null : SIM_TERMS;
}

/** Keeps that a person accepted the terms, if it is the current version they were shown. */
export const acceptTerms = (part: ReviewsPart, userId: string, version: string): ReviewsPart =>
  version === SIM_TERMS
    ? { ...part, acceptedTerms: { ...part.acceptedTerms, [userId]: version } }
    : part;

/** Overall stars are required; the rest has limits. */
export function validReview(input: ReviewInput): boolean {
  const star = (n: number | undefined) =>
    n === undefined || (Number.isInteger(n) && n >= 1 && n <= 5);
  return (
    Number.isInteger(input.stars) &&
    input.stars >= 1 &&
    input.stars <= 5 &&
    star(input.parts.coffee) &&
    star(input.parts.atmosphere) &&
    star(input.parts.service) &&
    input.tags.length <= REVIEW_MAX_TAGS &&
    new Set(input.tags).size === input.tags.length &&
    input.tags.every((tag) => (REVIEW_TAGS as readonly string[]).includes(tag)) &&
    input.text.length <= REVIEW_MAX_CHARS
  );
}

const nameOf = (world: World, userId: string) =>
  world.auth.accounts.find((a) => a.id === userId)?.name?.trim() || 'Commotion customer';

/**
 * Writes the customer's review of a café, or edits the one they wrote: one per person per café.
 * Null when it is refused (no access, the review breaks a limit, or the terms are not accepted).
 */
export function writeReview(
  world: World,
  userId: string,
  cafeId: string,
  input: ReviewInput,
  now: number,
): ReviewsPart | null {
  const access = reviewAccess(world, userId, cafeId, now);
  if (access.kind !== 'open' || !validReview(input)) return null;
  const part = world.reviews;
  if (termsToAccept(part, userId)) return null;
  const before = part.reviews.find((r) => r.cafeId === cafeId && r.authorId === userId);
  const review: SimReview = {
    id: before?.id ?? `rv-own-${part.seq + 1}`,
    cafeId,
    authorId: userId,
    name: nameOf(world, userId),
    // Of a check-in only the day: others read this while the person may still be there.
    visitedAt: access.checkedIn
      ? iso(dayStart(Date.parse(access.visitedAt)) + DAY_MS / 2)
      : access.visitedAt,
    checkedIn: access.checkedIn,
    at: iso(now),
    stars: input.stars,
    parts: input.parts,
    tags: input.tags,
    text: input.text.trim(),
    reply: before?.reply ?? null,
    seeded: false,
  };
  return {
    ...part,
    seq: before ? part.seq : part.seq + 1,
    reviews: before
      ? part.reviews.map((r) => (r.id === before.id ? review : r))
      : [...part.reviews, review],
  };
}

const addTo = (list: Record<string, string[]>, key: string, value: string) => ({
  ...list,
  [key]: [...new Set([...(list[key] ?? []), value])],
});

/** Reports a review: the Commotion team looks at it; the reporter no longer sees it. */
export function reportReview(
  part: ReviewsPart,
  userId: string,
  reviewId: string,
  reason: ReportReason,
  note: string,
  now: number,
): ReviewsPart | null {
  const review = part.reviews.find((r) => r.id === reviewId);
  if (!review || review.authorId === userId) return null;
  return {
    ...part,
    seq: part.seq + 1,
    reports: [
      ...part.reports,
      { id: `rp-${part.seq + 1}`, reviewId, userId, reason, note: note.trim(), at: iso(now) },
    ],
    hiddenReviews: addTo(part.hiddenReviews, userId, reviewId),
  };
}

/** Hides every review and the name of a review's writer, for this customer only. */
export function hideAuthor(
  part: ReviewsPart,
  userId: string,
  reviewId: string,
): ReviewsPart | null {
  const review = part.reviews.find((r) => r.id === reviewId);
  if (!review || review.authorId === userId) return null;
  return { ...part, hiddenAuthors: addTo(part.hiddenAuthors, userId, review.authorId) };
}

/** Whether the customer sees a review: not one they reported, or by someone they hid. */
export function seenBy(part: ReviewsPart, userId: string | null, review: SimReview): boolean {
  if (!userId) return true;
  return (
    !(part.hiddenReviews[userId] ?? []).includes(review.id) &&
    !(part.hiddenAuthors[userId] ?? []).includes(review.authorId)
  );
}

// ---------------------------------------------------------------------------------------------
// The score and rank

/** The reviews written in the world, by café: they add to the invented counts and averages. */
function added(part: ReviewsPart): Map<string, SimReview[]> {
  const byCafe = new Map<string, SimReview[]>();
  for (const review of part.reviews) {
    if (review.seeded) continue;
    byCafe.set(review.cafeId, [...(byCafe.get(review.cafeId) ?? []), review]);
  }
  return byCafe;
}

/**
 * The city with the world's reviews counted: each café's average and count, and every café's place
 * by the ranking rule. Recent reviews weigh 1 (lib/ranking). Hidden and reported reviews still count:
 * only the Commotion team removes a review.
 */
export function withReviews(city: InventedCity, part: ReviewsPart): InventedCity {
  const more = added(part);
  const cafes = city.cafes.map((cafe): MapCafe => {
    const mine = more.get(cafe.id);
    if (!mine?.length) return cafe;
    const sum = (cafe.rating ?? 0) * cafe.reviews + mine.reduce((s, r) => s + r.stars, 0);
    const reviews = cafe.reviews + mine.length;
    // Unrounded, so the rank sees every review; screens show one decimal.
    return { ...cafe, reviews, rating: sum / reviews };
  });
  if (more.size === 0) return city;
  const places = rankCafes(
    cafes.map((cafe) => ({
      ...cafe,
      sums: { weight: cafe.reviews, weightedStars: (cafe.rating ?? 0) * cafe.reviews },
    })),
  );
  return {
    ...city,
    cafes: cafes.map((cafe) => {
      const got = places.get(cafe.id);
      return { ...cafe, rank: got ? { area: cafe.rank?.area ?? cafe.area, ...got } : null };
    }),
  };
}

/** How many reviews have each star, 5 first, for an average and a count (invented). */
export function spreadFor(
  rating: number | null,
  count: number,
): [number, number, number, number, number] {
  if (count <= 0 || rating === null) return [0, 0, 0, 0, 0];
  // Shares fall away from 5 stars by a factor found so the average comes out at the rating.
  const mean = (f: number) => {
    const w = [1, f, f * f, f ** 3, f ** 4];
    const total = w.reduce((a, b) => a + b, 0);
    return w.reduce((s, x, i) => s + x * (5 - i), 0) / total;
  };
  let lo = 0;
  let hi = 20;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (mean(mid) > rating) lo = mid;
    else hi = mid;
  }
  const f = (lo + hi) / 2;
  const w = [1, f, f * f, f ** 3, f ** 4];
  const total = w.reduce((a, b) => a + b, 0);
  const counts = w.map((x) => Math.floor((x / total) * count));
  let left = count - counts.reduce((a, b) => a + b, 0);
  for (let i = 0; left > 0; i = (i + 1) % 5, left--) counts[i]! += 1;
  return counts as [number, number, number, number, number];
}

/** Grove's spread as board 8.10 draws it. */
const BOARD_SPREAD: Record<string, [number, number, number, number, number]> = {
  'grove-coffee': [87, 28, 8, 4, 1],
};

// ---------------------------------------------------------------------------------------------
// Reads

const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

function itemOf(review: SimReview, userId: string | null): ReviewItem {
  return {
    id: review.id,
    name: review.name,
    initials: initialsOf(review.name),
    visitedAt: review.visitedAt,
    checkedIn: review.checkedIn,
    stars: review.stars,
    tags: review.tags,
    text: review.text,
    reply: review.reply,
    mine: review.authorId === userId,
  };
}

const byVisit = (a: SimReview, b: SimReview) => Date.parse(b.visitedAt) - Date.parse(a.visitedAt);

const SORTS: Record<ReviewSort, (a: SimReview, b: SimReview) => number> = {
  recent: byVisit,
  highest: (a, b) => b.stars - a.stars || byVisit(a, b),
  lowest: (a, b) => a.stars - b.stars || byVisit(a, b),
  replies: byVisit,
};

/** The reviews of a café the customer sees, sorted, their own first. */
export function visibleReviews(
  part: ReviewsPart,
  userId: string | null,
  cafeId: string,
  sort: ReviewSort,
): ReviewItem[] {
  const here = part.reviews.filter((r) => r.cafeId === cafeId && seenBy(part, userId, r));
  const mine = here.filter((r) => r.authorId === userId);
  const others = here
    .filter((r) => r.authorId !== userId && (sort !== 'replies' || r.reply !== null))
    .sort(SORTS[sort]);
  return [...mine, ...others].map((r) => itemOf(r, userId));
}

/** Part scores with the world's reviews counted in. */
function partsWith(
  base: CafeDetails['scores'],
  count: number,
  mine: SimReview[],
): ReviewParts | null {
  if (!base) {
    if (!mine.length) return null;
    base = { coffee: 0, atmosphere: 0, service: 0 };
    count = 0;
  }
  const one = (key: keyof ReviewParts) => {
    const given = mine.flatMap((r) => (r.parts[key] === undefined ? [] : [r.parts[key]!]));
    if (!given.length) return base![key];
    const n = count + given.length;
    return Math.round(((base![key] * count + given.reduce((a, b) => a + b, 0)) / n) * 10) / 10;
  };
  return { coffee: one('coffee'), atmosphere: one('atmosphere'), service: one('service') };
}

/** The café page with the world's reviews: the latest two the customer sees, and the scores. */
export function pageWithReviews(
  page: CafePage,
  world: World,
  userId: string | null,
  now: number,
): CafePage {
  const part = world.reviews;
  const mine = added(part).get(page.cafe.id) ?? [];
  const before = page.cafe.reviews - mine.length;
  const latest: CafeReview[] = visibleReviews(part, userId, page.cafe.id, 'recent')
    .slice(0, 2)
    .map(({ id, name, initials, visitedAt, checkedIn, stars, text, reply }) => ({
      id,
      name,
      initials,
      visitedAt,
      checkedIn,
      stars,
      text,
      reply,
    }));
  const tags = page.details.tags.map((tag) => ({
    ...tag,
    count: tag.count + mine.filter((r) => r.tags.includes(tag.label)).length,
  }));
  return {
    ...page,
    reviewAccess: reviewAccess(world, userId, page.cafe.id, now),
    details: {
      ...page.details,
      reviews: latest,
      tags,
      scores: partsWith(page.details.scores, before, mine),
    },
  };
}

/** All reviews of a café (8.10), as the customer sees them. */
export function cafeReviewsFrom(
  page: CafePage,
  world: World,
  userId: string | null,
  now: number,
  sort: ReviewSort,
): CafeReviews {
  const part = world.reviews;
  const { cafe } = page;
  const mine = added(part).get(cafe.id) ?? [];
  const before = cafe.reviews - mine.length;
  const base = BOARD_SPREAD[cafe.id] ?? spreadFor(page.cafe.rating, before);
  const spread = [...base] as CafeReviews['spread'];
  // A board's base spread may not add up to the count: then the spread is the invented one.
  const baseOk = base.reduce((a, b) => a + b, 0) === before;
  const counted = baseOk ? spread : spreadFor(cafe.rating, before);
  for (const review of mine) counted[5 - review.stars]! += 1;
  return {
    cafe,
    spread: counted,
    parts: partsWith(page.details.scores, before, mine),
    reviews: visibleReviews(part, userId, cafe.id, sort),
    access: reviewAccess(world, userId, cafe.id, now),
  };
}

export function reviewDraftFrom(
  page: CafePage,
  world: World,
  userId: string | null,
  now: number,
): ReviewDraft {
  const own = world.reviews.reviews.find((r) => r.cafeId === page.cafe.id && r.authorId === userId);
  return {
    cafe: page.cafe,
    access: reviewAccess(world, userId, page.cafe.id, now),
    mine: own ? { stars: own.stars, parts: own.parts, tags: own.tags, text: own.text } : null,
    terms: userId ? termsToAccept(world.reviews, userId) : null,
  };
}

export function reviewToReportOf(
  world: World,
  userId: string | null,
  reviewId: string,
): ReviewToReport | null {
  const review = world.reviews.reviews.find((r) => r.id === reviewId);
  const cafe = review && CITY_CAFES.find((c) => c.id === review.cafeId);
  if (!review || !cafe) return null;
  return {
    id: review.id,
    cafeId: cafe.id,
    cafeName: cafe.name,
    author: review.name,
    visitedAt: review.visitedAt,
    mine: review.authorId === userId,
  };
}
