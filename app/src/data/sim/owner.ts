// The café owner's part of the simulated world (page 14), and its rules:
// - only the café's owner, signed in with their own number, sees and changes this: no PIN;
// - the numbers are the last 7 full days against the 7 before, from the café's history before the
//   world began (invented/owner) and the visits since; until the first scan, the first week (14.2);
// - one reply per review, up to 300 characters, editable and removable; the customer gets a push;
// - a report goes to the Commotion team, once per review; the review stays up meanwhile;
// - the look changes once every 30 days by the owner (the Commotion team at any time), and a saved
//   look shows everywhere, the map included (`dressLooks`).
// Event requests are the communities part's (14.3, 17.1): read and answered there, never here.
import { BUILDING_NAME, BUILDINGS, type CafeLook } from '../../lib/cafeIcon';
import { PAINTS } from '../../theme';
import { BRANDS, CITY_CAFES, rewardTextOf, STAFF, type StaffMember } from '../invented';
import { OWNER_HISTORY } from '../invented/owner';
import {
  LOOK_EVERY_DAYS,
  OWNER_NOTE_MAX_CHARS,
  OWNER_REPORT_REASONS,
  REPLY_MAX_CHARS,
  type LookView,
  type ManageCafe,
  type OwnedCafe,
  type OwnerReportReason,
  type OwnerReview,
  type OwnerReviewFilter,
  type OwnerReviews,
  type WeekFigure,
} from '../ownerTypes';
import type { CafePage, MapCafe } from '../types';
import { cafePageOf, eventRequestsAt, type View } from './read';
import { eventOf } from './rules/communities';
import { sendPush } from './rules/inbox';
import type { SimReview } from './reviews';
import { dayStart, DAY_MS } from './time';
import type { InboxPart, World } from './types';

/** A look the owner or the Commotion team saved over the café's first one. */
export type SavedLook = { look: CafeLook; at: string; by: 'owner' | 'team' };

/** An owner's report of a review to the Commotion team (14.6). */
export type OwnerReport = {
  id: string;
  reviewId: string;
  cafeId: string;
  staffId: string;
  reason: OwnerReportReason;
  note: string;
  at: string;
};

export type OwnerPart = {
  /** When the world began: the history before it is invented, after it is the world's. */
  startedAt: string;
  /** By café. */
  looks: Record<string, SavedLook>;
  reports: OwnerReport[];
  /** Cafés just added, with no history before the world began (14.2). */
  justAdded: string[];
  seq: number;
};

export function seedOwner(start: number): OwnerPart {
  return {
    startedAt: new Date(start).toISOString(),
    looks: {},
    reports: [],
    justAdded: [],
    seq: 0,
  };
}

const iso = (ms: number) => new Date(ms).toISOString();

// ---------------------------------------------------------------------------------------------
// Who owns what

/** The owner of a café's brand signed in with their own account, or null. Baristas never are. */
export function ownerOf(userId: string | null, cafeId: string): StaffMember | null {
  if (!userId) return null;
  const brand = BRANDS.find((b) => b.cafeIds.includes(cafeId));
  const cafes = brand?.cafeIds ?? [cafeId];
  return (
    STAFF.find(
      (s) => s.userId === userId && s.role === 'owner' && !s.left && cafes.includes(s.cafeId),
    ) ?? null
  );
}

/** Every café this person owns, as the switch lists them. */
export function ownedCafes(userId: string | null): OwnedCafe[] {
  if (!userId) return [];
  return CITY_CAFES.filter((cafe) => ownerOf(userId, cafe.id)).map(({ id, name }) => ({
    id,
    name,
  }));
}

const userOf = (world: World) => world.auth.session?.userId ?? null;

// ---------------------------------------------------------------------------------------------
// The numbers (14.1, 14.2)

const brandOf = (cafeId: string) => BRANDS.find((b) => b.cafeIds.includes(cafeId));

type Totals = { visits: number; punches: number; rewards: number; newCards: number };

/** What happened at the café in the world between two moments. */
/** The extra punch per drink a double punch event gave with this visit (14.3), 0 otherwise. */
function perkPunches(world: World, visitId: string, drinks: number): number {
  const part = world.communities;
  const attended = part.attendance.find((a) => a.visitId === visitId);
  const event = attended && eventOf(part, attended.eventId);
  return event?.perk === 'double_punch' ? drinks : 0;
}

function worldTotals(world: World, cafeId: string, from: number, to: number): Totals {
  const since = Math.max(from, Date.parse(world.owner.startedAt));
  const inside = (at: string | null) => {
    if (!at) return false;
    const ms = Date.parse(at);
    return ms >= since && ms < to;
  };
  const visits = world.loyalty.visits.filter(
    (v) => v.cafeId === cafeId && !v.undoneAt && inside(v.at),
  );
  const brand = brandOf(cafeId);
  return {
    visits: visits.length,
    punches: visits.reduce((sum, v) => sum + v.drinks + perkPunches(world, v.id, v.drinks), 0),
    rewards: world.loyalty.rewards.filter(
      (r) => r.redeemedCafeId === cafeId && !r.voidedAt && inside(r.redeemedAt),
    ).length,
    newCards: world.loyalty.cards.filter((c) => c.brandId === brand?.id && inside(c.joinedAt))
      .length,
  };
}

/** The invented history, unless the café was just added. */
const historyOf = (world: World, cafeId: string) =>
  world.owner.justAdded.includes(cafeId) ? null : (OWNER_HISTORY[cafeId] ?? null);

/** Nobody has been scanned here: no history and no visit in the world. */
export function inFirstWeek(world: World, cafeId: string): boolean {
  if (historyOf(world, cafeId)) return false;
  const since = Date.parse(world.owner.startedAt);
  return !world.loyalty.visits.some((v) => v.cafeId === cafeId && Date.parse(v.at) >= since);
}

/** The invented history between two moments: the week before the world began day by day for
 * visits, the rest spread evenly over its week. */
function historyBetween(world: World, cafeId: string, from: number, to: number): Totals {
  const history = historyOf(world, cafeId);
  const none = { visits: 0, punches: 0, rewards: 0, newCards: 0 };
  if (!history || to <= from) return none;
  const started = dayStart(Date.parse(world.owner.startedAt));
  const share = (a: number, b: number) =>
    Math.max(0, Math.min(to, b) - Math.max(from, a)) / (7 * DAY_MS);
  const last = share(started - 7 * DAY_MS, started);
  const earlier = share(started - 14 * DAY_MS, started - 7 * DAY_MS);
  const visits = history.days.reduce((sum, n, i) => {
    const day = started - (7 - i) * DAY_MS;
    return sum + (day >= from && day < to ? n : 0);
  }, 0);
  const figure = (key: Exclude<keyof Totals, 'visits'>) =>
    Math.round(history.week[key] * last + history.before[key] * earlier);
  return {
    visits: visits + Math.round(history.before.visits * earlier),
    punches: figure('punches'),
    rewards: figure('rewards'),
    newCards: figure('newCards'),
  };
}

const plus = (a: Totals, b: Totals): Totals => ({
  visits: a.visits + b.visits,
  punches: a.punches + b.punches,
  rewards: a.rewards + b.rewards,
  newCards: a.newCards + b.newCards,
});

const totalsBetween = (world: World, cafeId: string, from: number, to: number) =>
  plus(historyBetween(world, cafeId, from, to), worldTotals(world, cafeId, from, to));

/**
 * The last 7 full days against the 7 before; today counts once it is over. The invented history
 * stands for the two weeks before the world began, the world's visits for the days since.
 */
export function weekNumbers(world: World, cafeId: string, now: number) {
  const today = dayStart(now);
  const from = today - 7 * DAY_MS;
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = from + i * DAY_MS;
    return { day: iso(day), visits: totalsBetween(world, cafeId, day, day + DAY_MS).visits };
  });
  const week = totalsBetween(world, cafeId, from, today);
  const before = totalsBetween(world, cafeId, from - 7 * DAY_MS, from);
  const figure = (key: keyof Totals): WeekFigure => ({ now: week[key], before: before[key] });
  return {
    from: iso(from),
    to: iso(today - DAY_MS),
    days,
    visits: figure('visits'),
    punches: figure('punches'),
    rewards: figure('rewards'),
    newCards: figure('newCards'),
  };
}

// ---------------------------------------------------------------------------------------------
// Looks

/** The café's look: saved over its first one, or the first. */
export function lookAt(world: World, cafe: { id: string; look?: CafeLook }): CafeLook {
  return (
    world.owner.looks[cafe.id]?.look ?? cafe.look ?? { building: BUILDINGS[0], paint: 'bottle' }
  );
}

/** When the owner may change the look again; null when they may now. */
export function nextLookChange(world: World, cafeId: string, now: number): number | null {
  const saved = world.owner.looks[cafeId];
  if (!saved || saved.by !== 'owner') return null;
  const next = Date.parse(saved.at) + LOOK_EVERY_DAYS * DAY_MS;
  return next > now ? next : null;
}

/** "Corner shop in bottle green": the paint's name in lower case. */
export const lookName = (look: CafeLook, paintName: string) =>
  `${BUILDING_NAME[look.building]} in ${paintName.toLowerCase()}`;

export function saveLook(
  world: World,
  userId: string | null,
  cafeId: string,
  look: CafeLook,
  now: number,
): { part: World['owner']; nextChangeAt: string } | { reason: string } {
  const owner = ownerOf(userId, cafeId);
  if (!owner) return { reason: 'not_owner' };
  if (!BUILDINGS.includes(look.building) || !PAINTS.includes(look.paint)) {
    return { reason: 'no_such_look' };
  }
  if (nextLookChange(world, cafeId, now) !== null) return { reason: 'too_soon' };
  const cafe = CITY_CAFES.find((c) => c.id === cafeId);
  const current = cafe ? lookAt(world, cafe) : null;
  if (current && current.building === look.building && current.paint === look.paint) {
    return { reason: 'same_look' };
  }
  const part = {
    ...world.owner,
    looks: { ...world.owner.looks, [cafeId]: { look, at: iso(now), by: 'owner' as const } },
  };
  return { part, nextChangeAt: iso(now + LOOK_EVERY_DAYS * DAY_MS) };
}

/**
 * The value with every café in it wearing its saved look: anything with the café's `id` and a
 * `look`. Reads build cafés from the invented ones, so this is where a saved look reaches them
 * all, the map included. Nothing is copied when no look was saved.
 */
export function dressLooks<T>(value: T, looks: Record<string, SavedLook>): T {
  if (Object.keys(looks).length === 0) return value;
  const dress = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(dress);
    if (!v || typeof v !== 'object' || Object.getPrototypeOf(v) !== Object.prototype) return v;
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(v)) out[key] = dress(inner);
    const id = out.id;
    if (typeof id === 'string' && looks[id] && out.look && typeof out.look === 'object') {
      out.look = looks[id]!.look;
    }
    return out;
  };
  return dress(value) as T;
}

// ---------------------------------------------------------------------------------------------
// Reviews (14.4 to 14.7)

const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

const reportedBy = (world: World, cafeId: string, reviewId: string) =>
  world.owner.reports.some((r) => r.reviewId === reviewId && r.cafeId === cafeId);

function ownerReviewOf(world: World, review: SimReview): OwnerReview {
  return {
    id: review.id,
    name: review.name,
    initials: initialsOf(review.name),
    visitedAt: review.visitedAt,
    checkedIn: review.checkedIn,
    stars: review.stars,
    text: review.text,
    reply: review.reply,
    reported: reportedBy(world, review.cafeId, review.id),
  };
}

const FILTERS: Record<OwnerReviewFilter, (r: OwnerReview) => boolean> = {
  noReply: (r) => r.reply === null && !r.reported,
  all: () => true,
  reported: (r) => r.reported,
};

/** Every review of the café, none hidden: a café cannot remove or hide one. */
export function ownerReviewsOf(
  view: View,
  cafeId: string,
  filter: OwnerReviewFilter,
): OwnerReviews | null {
  const { world } = view;
  if (!ownerOf(userOf(world), cafeId)) return null;
  const page = cafePageOf(view, cafeId);
  if (!page) return null;
  const all = world.reviews.reviews
    .filter((r) => r.cafeId === cafeId)
    .map((r) => ownerReviewOf(world, r))
    .sort(
      (a, b) =>
        Number(FILTERS.noReply(b)) - Number(FILTERS.noReply(a)) ||
        Date.parse(b.visitedAt) - Date.parse(a.visitedAt),
    );
  return {
    cafe: page.cafe,
    rating: page.cafe.rating,
    count: page.cafe.reviews,
    rank: page.cafe.rank,
    counts: {
      noReply: all.filter(FILTERS.noReply).length,
      all: all.length,
      reported: all.filter(FILTERS.reported).length,
    },
    reviews: all.filter(FILTERS[filter]),
  };
}

export function ownerReviewOne(world: World, reviewId: string) {
  const review = world.reviews.reviews.find((r) => r.id === reviewId);
  const cafe = review && CITY_CAFES.find((c) => c.id === review.cafeId);
  if (!review || !cafe || !ownerOf(userOf(world), cafe.id)) return null;
  return { ...ownerReviewOf(world, review), cafeId: cafe.id, cafeName: cafe.name };
}

/** Writes, edits or (with null) removes the café's reply. The customer gets a push. */
export function setReply(
  world: World,
  reviewId: string,
  text: string | null,
  now: number,
): { reviews: World['reviews']; inbox: InboxPart } | { reason: string } {
  const review = world.reviews.reviews.find((r) => r.id === reviewId);
  if (!review) return { reason: 'not_found' };
  if (!ownerOf(userOf(world), review.cafeId)) return { reason: 'not_owner' };
  const reply = text === null ? null : text.trim();
  if (reply !== null && (reply.length === 0 || reply.length > REPLY_MAX_CHARS)) {
    return { reason: 'length' };
  }
  if (reply === null && review.reply === null) return { reason: 'no_reply' };
  const reviews = {
    ...world.reviews,
    reviews: world.reviews.reviews.map((r) => (r.id === reviewId ? { ...r, reply } : r)),
  };
  // Invented reviewers have no phone to push to; a customer in the world does.
  const author = world.auth.accounts.find((a) => a.id === review.authorId);
  const cafe = CITY_CAFES.find((c) => c.id === review.cafeId);
  const inbox =
    author && reply !== null && cafe
      ? sendPush(
          world.inbox,
          {
            userId: author.id,
            kind: 'review',
            title: `${cafe.name} replied to your review`,
            body: reply,
            link: `/explore/reviews/${cafe.id}`,
            about: review.id,
          },
          now,
        )
      : world.inbox;
  return { reviews, inbox };
}

export function reportAsOwner(
  world: World,
  reviewId: string,
  reason: OwnerReportReason,
  note: string,
  now: number,
): World['owner'] | { reason: string } {
  const review = world.reviews.reviews.find((r) => r.id === reviewId);
  if (!review) return { reason: 'not_found' };
  const owner = ownerOf(userOf(world), review.cafeId);
  if (!owner) return { reason: 'not_owner' };
  if (!OWNER_REPORT_REASONS.includes(reason)) return { reason: 'no_reason' };
  if (note.length > OWNER_NOTE_MAX_CHARS) return { reason: 'length' };
  if (reportedBy(world, review.cafeId, reviewId)) return { reason: 'already' };
  const part = world.owner;
  return {
    ...part,
    seq: part.seq + 1,
    reports: [
      ...part.reports,
      {
        id: `orp-${part.seq + 1}`,
        reviewId,
        cafeId: review.cafeId,
        staffId: owner.id,
        reason,
        note: note.trim(),
        at: iso(now),
      },
    ],
  };
}

// ---------------------------------------------------------------------------------------------
// Manage café (14.1, 14.2) and Icon and colour (14.8)

function withLook(world: World, cafe: MapCafe): MapCafe {
  return { ...cafe, look: lookAt(world, cafe) };
}

export function manageCafeOf(view: View, cafeId: string): ManageCafe | null {
  const { world, now } = view;
  const userId = userOf(world);
  const owner = ownerOf(userId, cafeId);
  if (!owner) return null;
  const page: CafePage | null = cafePageOf(view, cafeId);
  const brand = brandOf(cafeId);
  if (!page || !brand) return null;
  const requests = eventRequestsAt(world, cafeId, now).filter((r) => !r.answered);
  const soonest = [...requests].sort((a, b) => Date.parse(a.answerBy) - Date.parse(b.answerBy))[0];
  const reviews = world.reviews.reviews.filter((r) => r.cafeId === cafeId);
  const numbers = weekNumbers(world, cafeId, now);
  return {
    cafe: withLook(world, page.cafe),
    staffId: owner.id,
    cafes: ownedCafes(userId),
    firstWeek: inFirstWeek(world, cafeId),
    ...numbers,
    requests: {
      count: requests.length,
      firstId: soonest?.eventId ?? null,
      answerBy: soonest?.answerBy ?? null,
    },
    reviews: {
      rating: page.cafe.rating,
      count: page.cafe.reviews,
      rank: page.cafe.rank,
      noReply: reviews.filter((r) => r.reply === null && !reportedBy(world, cafeId, r.id)).length,
    },
    look: lookAt(world, page.cafe),
    punchCard: rewardTextOf(brand),
    staff: STAFF.filter((s) => brand.cafeIds.includes(s.cafeId) && s.role === 'barista' && !s.left)
      .filter((s) => s.cafeId === cafeId)
      .map((s) => s.name),
  };
}

export function lookViewOf(view: View, cafeId: string): LookView | null {
  const { world, now } = view;
  if (!ownerOf(userOf(world), cafeId)) return null;
  const page = cafePageOf(view, cafeId);
  if (!page) return null;
  const next = nextLookChange(world, cafeId, now);
  return {
    cafe: withLook(world, page.cafe),
    look: lookAt(world, page.cafe),
    nextChangeAt: next === null ? null : iso(next),
  };
}
