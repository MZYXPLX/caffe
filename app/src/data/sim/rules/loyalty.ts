// The loyalty server, simulated (D63): the M3 functions as plain functions over the world's
// loyalty part. Each mirrors its SQL in supabase/migrations (staff_scan, staff_record_visit and
// private.record_visit_core, staff_redeem_reward, staff_undo_visit, and the add-by-phone
// functions behind supabase/functions/staff-add-customer), and answers with the same JSON and
// statuses, so the counter's parsers read both. Nothing here keeps state: each takes the part and
// the moment, and returns the part as it is after, with the result. Refusals return the part as
// it was. Punches and XP stay separate currencies throughout.
import { maskE164 } from '../../../lib/phone';
import {
  BRANDS,
  CITY_CAFES,
  STAFF,
  laterField,
  rewardTextOf,
  type BrandTerms,
} from '../../invented';
import { DAY_MS, HOUR_MS, MINUTE_MS, dayKey, dayStart, seasonKey, windowOf } from '../time';
import { passCode } from '../../../lib/totp';
import {
  brandById,
  cardOf,
  punchSources,
  readyRewardsOf,
  punchesOf,
  takeFromCard,
  takeSharesBack,
} from './cards';
import { payChallenges } from './challenges';
import type {
  Json,
  JsonObject,
  LoyaltyPart,
  SimAccount,
  SimCard,
  SimDevice,
  SimReward,
  SimVisit,
  VisitMethod,
  XpRow,
} from '../types';

export { brandById, cardOf, readyRewardsOf } from './cards';

export const XP_PER_DRINK = 10;
/** Per customer, per café, per day: only the first 2 check-ins earn, and across them 3 drinks. */
export const XP_DRINKS_PER_DAY = 3;
export const XP_CHECKINS_PER_DAY = 2;
export const FIRST_VISIT_XP = 40;
export const REWARD_LIFE_MS = 90 * DAY_MS;
/** Scans of more drinks than this are flagged for the Commotion team. */
export const FLAG_ABOVE_DRINKS = 10;
export const UNDO_WITHIN_MS = 10 * MINUTE_MS;
/** Results kept for repeats: a code is accepted for at most three windows. */
const KEEP_RESULTS_MS = DAY_MS;

/** A counter shift: who is working, and where. The server checks a shift token; this checks both. */
export type Shift = { cafeId: string; staffId: string };

/** The accounts and phones the loyalty server reads from auth. */
export type People = { accounts: readonly SimAccount[]; devices: readonly SimDevice[] };

export type Outcome<T = JsonObject> = { loyalty: LoyaltyPart; result: T };

/** A server error, with the code the server raises. */
export class LoyaltyError extends Error {
  constructor(
    readonly code: 'CF003' | '22023' | 'P0002',
    message: string,
  ) {
    super(message);
  }
}

const iso = (ms: number) => new Date(ms).toISOString();
const msOf = (at: string) => Date.parse(at);

export function brandOfCafe(cafeId: string): BrandTerms {
  const brand = BRANDS.find((b) => b.cafeIds.includes(cafeId));
  if (!brand) throw new LoyaltyError('22023', `no brand for café ${cafeId}`);
  return brand;
}

function cafeOf(cafeId: string) {
  const cafe = CITY_CAFES.find((c) => c.id === cafeId);
  if (!cafe) throw new LoyaltyError('22023', `no café ${cafeId}`);
  return cafe;
}

/** private.live_shift: the staff member must work at the shift's café. */
function liveShift(shift: Shift): { brand: BrandTerms; city: string } {
  const staff = STAFF.find((s) => s.id === shift.staffId);
  if (!staff || staff.left || staff.cafeId !== shift.cafeId) {
    throw new LoyaltyError('CF003', 'This shift has ended. Unlock the counter again.');
  }
  return { brand: brandOfCafe(shift.cafeId), city: cafeOf(shift.cafeId).city };
}

/** A new id, and the part with its counter moved on. */
function nextId(loyalty: LoyaltyPart, prefix: string): [string, LoyaltyPart] {
  const seq = loyalty.seq + 1;
  return [`${prefix}${seq}`, { ...loyalty, seq }];
}

// ---------------------------------------------------------------------------
// The check-in pass.
// ---------------------------------------------------------------------------

const PASS =
  /^caffe1:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}):([0-9]{6})$/;

export type PassCheck =
  | { problem: null; deviceId: string; userId: string; codeWindow: number }
  | { problem: 'format' | 'device' | 'code' };

/** The pass's text for one code window: `caffe1:<device id>:<6 digits>`. */
export function passPayload(device: Pick<SimDevice, 'id' | 'secret'>, window: number): string {
  return `caffe1:${device.id}:${passCode(device.secret, window)}`;
}

/** private.verify_pass: the current window first, then one either side (clock drift). */
export function verifyPass(
  payload: string | null | undefined,
  devices: readonly SimDevice[],
  now: number,
): PassCheck {
  const match = PASS.exec((payload ?? '').trim());
  if (!match) return { problem: 'format' };
  const id = match[1]!.toLowerCase();
  const device = devices.find((d) => d.id.toLowerCase() === id && d.revokedAt === null);
  if (!device) return { problem: 'device' };
  const current = windowOf(now);
  for (const step of [current, current - 1, current + 1]) {
    if (passCode(device.secret, step) === match[2]) {
      return { problem: null, deviceId: device.id, userId: device.userId, codeWindow: step };
    }
  }
  return { problem: 'code' };
}

// ---------------------------------------------------------------------------
// Reading the part.
// ---------------------------------------------------------------------------

export function customerName(people: People, userId: string): string {
  return people.accounts.find((a) => a.id === userId)?.name ?? 'Commotion member';
}

/** private.is_brand_staff: staff of any café of the brand, by their own account. */
export function isBrandStaff(userId: string, brand: BrandTerms): boolean {
  return STAFF.some((s) => s.userId === userId && !s.left && brand.cafeIds.includes(s.cafeId));
}

/** private.card_state: the card at a brand, as the counter shows it. */
export function cardState(
  loyalty: LoyaltyPart,
  userId: string,
  brand: BrandTerms,
  now: number,
): JsonObject {
  const ready = readyRewardsOf(loyalty, userId, brand.id, now);
  return {
    brand_id: brand.id,
    brand_name: brand.name,
    short_name: brand.shortName,
    slots: brand.slots,
    reward_text: rewardTextOf(brand),
    punches: cardOf(loyalty, userId, brand.id)?.punches ?? 0,
    rewards_ready: ready.length,
    rewards: ready.map((r) => ({
      id: r.id,
      reward_text: rewardTextOf(brand),
      expires_at: r.expiresAt,
    })),
  };
}

const liveVisitsAt = (loyalty: LoyaltyPart, userId: string, cafeId: string) =>
  loyalty.visits.filter((v) => v.userId === userId && v.cafeId === cafeId && v.undoneAt === null);

/** The live visits to a café on the day `now` falls in. */
function visitsToday(loyalty: LoyaltyPart, userId: string, cafeId: string, now: number) {
  const from = dayStart(now);
  return liveVisitsAt(loyalty, userId, cafeId).filter((v) => {
    const at = msOf(v.at);
    return at >= from && at < from + DAY_MS;
  });
}

/** Drinks already paid XP today at a café, across its live visits. */
function drinksCountedToday(loyalty: LoyaltyPart, today: readonly SimVisit[]): number {
  const ids = new Set(today.map((v) => v.id));
  const xp = loyalty.xp
    .filter((row) => row.source === 'visit' && row.visitId !== null && ids.has(row.visitId))
    .reduce((sum, row) => sum + row.delta, 0);
  return Math.floor(xp / XP_PER_DRINK);
}

/** private.xp_drinks_left (M4): how many more drinks would earn XP today at this café. */
export function xpDrinksLeft(
  loyalty: LoyaltyPart,
  userId: string,
  cafeId: string,
  now: number,
): number {
  const today = visitsToday(loyalty, userId, cafeId, now);
  if (today.length >= XP_CHECKINS_PER_DAY) return 0;
  return Math.max(0, XP_DRINKS_PER_DAY - drinksCountedToday(loyalty, today));
}

// ---------------------------------------------------------------------------
// Seasons.
// ---------------------------------------------------------------------------

export type SeasonTotal = { userId: string; xp: number; reachedAt: number };

/**
 * Every season total, best first: the most XP, then whoever reached it first. A season after the
 * world's first has the invented field as it stands at `asOf` (N8); without `asOf`, none.
 */
export function seasonBoard(loyalty: LoyaltyPart, season: string, asOf?: number): SeasonTotal[] {
  const totals = new Map<string, SeasonTotal>();
  const field =
    loyalty.field.season === season
      ? loyalty.field.entries
      : asOf !== undefined && season > loyalty.field.season
        ? laterField(loyalty.field.entries, season, asOf)
        : [];
  for (const [userId, xp, reachedAt] of field) {
    totals.set(userId, { userId, xp, reachedAt });
  }
  const reversed = new Set(loyalty.xp.flatMap((row) => (row.reverses ? [row.reverses] : [])));
  for (const row of loyalty.xp) {
    if (row.season !== season) continue;
    const total = totals.get(row.userId) ?? { userId: row.userId, xp: 0, reachedAt: 0 };
    total.xp += row.delta;
    if (row.source !== 'undo' && !reversed.has(row.id)) {
      total.reachedAt = Math.max(total.reachedAt, msOf(row.at));
    }
    totals.set(row.userId, total);
  }
  return [...totals.values()]
    .filter((t) => t.xp > 0)
    .sort((a, b) => b.xp - a.xp || a.reachedAt - b.reachedAt || a.userId.localeCompare(b.userId));
}

export type Standing = {
  rank: number;
  xp: number;
  /** The nearest place above with more XP, and how far ahead; null at the top. */
  ahead: { rank: number; xp: number } | null;
};

/** A person's place on their city's board this season; null with no XP yet. */
export function standingOf(
  loyalty: LoyaltyPart,
  userId: string,
  city: string,
  now: number,
): Standing | null {
  const board = seasonBoard(loyalty, seasonKey(city, now), now);
  const index = board.findIndex((t) => t.userId === userId);
  if (index < 0) return null;
  const mine = board[index]!;
  for (let i = index - 1; i >= 0; i--) {
    const above = board[i]!;
    if (above.xp > mine.xp) {
      return { rank: index + 1, xp: mine.xp, ahead: { rank: i + 1, xp: above.xp - mine.xp } };
    }
  }
  return { rank: index + 1, xp: mine.xp, ahead: null };
}

// ---------------------------------------------------------------------------
// The counter's functions.
// ---------------------------------------------------------------------------

type PassProblem = { status: 'invalid_pass'; reason: 'format' | 'device' | 'code' };

/** staff_scan: a scanned pass. Writes nothing. */
export function staffScan(
  loyalty: LoyaltyPart,
  people: People,
  shift: Shift,
  payload: string,
  now: number,
): JsonObject {
  const { brand } = liveShift(shift);
  const pass = verifyPass(payload, people.devices, now);
  if (pass.problem !== null) {
    return { status: 'invalid_pass', reason: pass.problem } satisfies PassProblem;
  }
  const done = loyalty.visits.find(
    (v) => v.userId === pass.userId && v.codeWindow === pass.codeWindow,
  );
  if (done && done.cafeId !== shift.cafeId) return { status: 'code_used' };
  if (done && done.undoneAt !== null) return { status: 'undone' };

  const card = cardOf(loyalty, pass.userId, brand.id);
  // The last hour at this café, for a counter phone whose try got no answer (20270128160000).
  const lately = (at: string | null) => at !== null && Date.parse(at) > now - HOUR_MS;
  const last = liveVisitsAt(loyalty, pass.userId, shift.cafeId)
    .filter((v) => v.drinks > 0 && lately(v.at))
    .reduce<SimVisit | null>((a, b) => (a && Date.parse(a.at) >= Date.parse(b.at) ? a : b), null);
  const redeemed = loyalty.rewards.filter(
    (r) => r.userId === pass.userId && r.redeemedCafeId === shift.cafeId && lately(r.redeemedAt),
  );
  const phone = people.accounts.find((a) => a.id === pass.userId)?.phone ?? null;
  return {
    status: 'ok',
    customer: { id: pass.userId, display_name: customerName(people, pass.userId) },
    card: cardState(loyalty, pass.userId, brand, now),
    is_staff_here: isBrandStaff(pass.userId, brand),
    already_recorded: done !== undefined,
    max_drinks: brand.maxDrinks,
    // What M4's scan result screen adds (staff_scan_preview).
    phone_masked: phone ? maskE164(phone) : null,
    member_since: card?.joinedAt ?? null,
    xp_drinks_left: xpDrinksLeft(loyalty, pass.userId, shift.cafeId, now),
    first_visit: liveVisitsAt(loyalty, pass.userId, shift.cafeId).length === 0,
    last_visit: last && { at: last.at, drinks: last.drinks },
    redeemed_rewards: redeemed.map((r) => r.id),
  };
}

export type VisitInput = {
  cafeId: string;
  /** Null for a visit from before the world began with no barista named. */
  staffId: string | null;
  userId: string;
  method: VisitMethod;
  deviceId: string | null;
  codeWindow: number | null;
  drinks: number;
  /** The event whose double punch counts for this customer now, with how many drinks it still has. */
  doublePunch?: DoublePunch | null;
};

/** At a café's event with a double punch: the customer's first drinks get 2 punches each (17.2). */
export type DoublePunch = { eventId: string; title: string; left: number };

/**
 * private.record_visit_core: the visit and everything it earns. Punches on the brand's card, each
 * full card a reward that expires in 90 days and the rest on a new card; XP with its daily caps
 * and the first-visit bonus; and the large-order flag. The caller has checked the customer and
 * the drinks.
 */
export function recordVisitCore(
  before: LoyaltyPart,
  people: People,
  input: VisitInput,
  now: number,
): Outcome {
  const cafe = cafeOf(input.cafeId);
  const brand = brandOfCafe(input.cafeId);
  const { userId, drinks } = input;
  const at = iso(now);
  let [visitId, loyalty] = nextId(before, 'v');

  // XP, from the visits before this one.
  const today = visitsToday(loyalty, userId, cafe.id, now);
  const xpDrinks =
    today.length < XP_CHECKINS_PER_DAY
      ? Math.max(0, Math.min(drinks, XP_DRINKS_PER_DAY - drinksCountedToday(loyalty, today)))
      : 0;
  const firstVisit = liveVisitsAt(loyalty, userId, cafe.id).length === 0;
  const season = seasonKey(cafe.city, now);
  const xpRows: XpRow[] = [];
  if (xpDrinks > 0) {
    let id: string;
    [id, loyalty] = nextId(loyalty, 'x');
    xpRows.push({
      id,
      userId,
      season,
      delta: xpDrinks * XP_PER_DRINK,
      source: 'visit',
      cafeId: cafe.id,
      visitId,
      at,
      reverses: null,
    });
  }
  if (firstVisit) {
    let id: string;
    [id, loyalty] = nextId(loyalty, 'x');
    xpRows.push({
      id,
      userId,
      season,
      delta: FIRST_VISIT_XP,
      source: 'first_visit',
      cafeId: cafe.id,
      visitId,
      at,
      reverses: null,
    });
  }

  // Punches: one per drink, two for a doubled one. Each full card becomes a reward; one big order can fill several.
  const card: SimCard = cardOf(loyalty, userId, brand.id) ?? {
    userId,
    brandId: brand.id,
    punches: 0,
    joinedAt: at,
  };
  const doubled = Math.min(drinks, input.doublePunch?.left ?? 0);
  let punches = card.punches + drinks + doubled;
  const made: SimReward[] = [];
  while (punches >= brand.slots) {
    let id: string;
    [id, loyalty] = nextId(loyalty, 'r');
    made.push({
      id,
      userId,
      brandId: brand.id,
      cafeId: cafe.id,
      visitId,
      item: brand.rewardItem,
      earnedAt: at,
      expiresAt: iso(now + REWARD_LIFE_MS),
      redeemedAt: null,
      redeemedCafeId: null,
      redeemedStaffId: null,
      voidedAt: null,
    });
    punches -= brand.slots;
  }

  const visit: SimVisit = {
    id: visitId,
    userId,
    cafeId: cafe.id,
    brandId: brand.id,
    staffId: input.staffId,
    drinks,
    method: input.method,
    deviceId: input.deviceId,
    codeWindow: input.codeWindow,
    at,
    undoneAt: null,
    undoneStaffId: null,
    ...(doubled && input.doublePunch
      ? { doubled: { eventId: input.doublePunch.eventId, drinks: doubled } }
      : {}),
    punchesNet: drinks + doubled - made.length * brand.slots,
    rewardIds: made.map((r) => r.id),
  };

  const flags = [...loyalty.flags];
  if (drinks > FLAG_ABOVE_DRINKS) {
    let id: string;
    [id, loyalty] = nextId(loyalty, 'f');
    flags.push({
      id,
      kind: 'large_order',
      cafeId: cafe.id,
      userId,
      staffId: input.staffId,
      visitId,
      drinks,
      at,
    });
  }

  loyalty = {
    ...loyalty,
    visits: [...loyalty.visits, visit],
    cards: [
      ...loyalty.cards.filter((c) => !(c.userId === userId && c.brandId === brand.id)),
      { ...card, punches },
    ],
    rewards: [...loyalty.rewards, ...made],
    xp: [...loyalty.xp, ...xpRows],
    flags,
  };
  // Challenges this visit completes pay once, in the same change (N8).
  const paid = payChallenges(
    loyalty,
    userId,
    { id: visitId, cafeId: cafe.id, city: cafe.city },
    now,
  );
  loyalty = paid.loyalty;

  const xpDrinksAdded = xpDrinks * XP_PER_DRINK;
  const xpFirst = firstVisit ? FIRST_VISIT_XP : 0;
  const result: JsonObject = {
    status: 'recorded',
    repeat: false,
    visit_id: visitId,
    customer: { display_name: customerName(people, userId) },
    drinks,
    punches_added: drinks + doubled,
    rewards_created: made.map((r) => ({ id: r.id, expires_at: r.expiresAt })),
    card: cardState(loyalty, userId, brand, now),
    xp_added: xpDrinksAdded + xpFirst + paid.xp,
    xp: { drinks: xpDrinksAdded, first_visit: xpFirst, ...(paid.xp ? { challenge: paid.xp } : {}) },
    event:
      doubled && input.doublePunch
        ? { title: input.doublePunch.title, doubled, bonus_punches: doubled }
        : null,
  };
  return { loyalty, result };
}

/** private.visit_results: the first result kept, for a repeat. Old ones go. */
function keepResult(loyalty: LoyaltyPart, visitId: string, result: JsonObject, now: number) {
  const recent = new Set(
    loyalty.visits.filter((v) => msOf(v.at) > now - KEEP_RESULTS_MS).map((v) => v.id),
  );
  const results: Record<string, JsonObject> = {};
  for (const [id, kept] of Object.entries(loyalty.results)) {
    if (recent.has(id)) results[id] = kept as JsonObject;
  }
  results[visitId] = result;
  return { ...loyalty, results };
}

const withRepeat = (result: Json | undefined): JsonObject => ({
  ...((result ?? {}) as JsonObject),
  repeat: true,
});

/** staff_record_visit: a scan's drinks. Refusals and repeats change nothing. */
export function staffRecordVisit(
  loyalty: LoyaltyPart,
  people: People,
  shift: Shift,
  payload: string,
  drinks: number,
  now: number,
  /** What a double punch at an event still gives this customer (./doublePunch). */
  doublePunchOf: (userId: string) => DoublePunch | null = () => null,
): Outcome {
  const { brand } = liveShift(shift);
  if (!Number.isInteger(drinks) || drinks < 1) {
    throw new LoyaltyError('22023', 'drinks must be at least 1');
  }
  const pass = verifyPass(payload, people.devices, now);
  if (pass.problem !== null) {
    return { loyalty, result: { status: 'invalid_pass', reason: pass.problem } };
  }
  const done = loyalty.visits.find(
    (v) => v.userId === pass.userId && v.codeWindow === pass.codeWindow,
  );
  if (done) {
    if (done.cafeId !== shift.cafeId) return { loyalty, result: { status: 'code_used' } };
    if (done.undoneAt !== null) return { loyalty, result: { status: 'undone' } };
    return { loyalty, result: withRepeat(loyalty.results[done.id]) };
  }
  if (isBrandStaff(pass.userId, brand)) return { loyalty, result: { status: 'staff_here' } };
  if (drinks > brand.maxDrinks) {
    return { loyalty, result: { status: 'too_many_drinks', max_drinks: brand.maxDrinks } };
  }
  const outcome = recordVisitCore(
    loyalty,
    people,
    {
      cafeId: shift.cafeId,
      staffId: shift.staffId,
      userId: pass.userId,
      method: 'pass',
      deviceId: pass.deviceId,
      codeWindow: pass.codeWindow,
      drinks,
      doublePunch: doublePunchOf(pass.userId),
    },
    now,
  );
  const visitId = outcome.result.visit_id as string;
  return {
    loyalty: keepResult(outcome.loyalty, visitId, outcome.result, now),
    result: outcome.result,
  };
}

/**
 * staff_redeem_reward: a reward used at any café of its brand (D48), from the customer's pass.
 * The code window is not used up, so the same scan can then record drinks on the new card. The
 * free drink adds no punch and no XP.
 */
export function staffRedeemReward(
  loyalty: LoyaltyPart,
  people: People,
  shift: Shift,
  payload: string,
  rewardId: string,
  now: number,
): Outcome {
  const { brand } = liveShift(shift);
  const pass = verifyPass(payload, people.devices, now);
  if (pass.problem !== null) {
    return { loyalty, result: { status: 'invalid_pass', reason: pass.problem } };
  }
  const reward = loyalty.rewards.find((r) => r.id === rewardId);
  if (!reward || reward.voidedAt !== null) return { loyalty, result: { status: 'not_found' } };
  if (reward.userId !== pass.userId) return { loyalty, result: { status: 'not_this_customer' } };
  if (reward.brandId !== brand.id) return { loyalty, result: { status: 'other_brand' } };
  if (reward.redeemedAt !== null) {
    return {
      loyalty,
      result: {
        status: 'already_redeemed',
        redeemed_at: reward.redeemedAt,
        cafe_id: reward.redeemedCafeId,
        cafe_name: CITY_CAFES.find((c) => c.id === reward.redeemedCafeId)?.name ?? null,
      },
    };
  }
  if (msOf(reward.expiresAt) <= now) {
    return { loyalty, result: { status: 'expired', expires_at: reward.expiresAt } };
  }
  const at = iso(now);
  const next: LoyaltyPart = {
    ...loyalty,
    rewards: loyalty.rewards.map((r) =>
      r.id === reward.id
        ? { ...r, redeemedAt: at, redeemedCafeId: shift.cafeId, redeemedStaffId: shift.staffId }
        : r,
    ),
  };
  return {
    loyalty: next,
    result: {
      status: 'redeemed',
      reward: { id: reward.id, reward_text: rewardTextOf(brand), redeemed_at: at },
      customer: { display_name: customerName(people, pass.userId) },
      card: cardState(next, pass.userId, brand, now),
    },
  };
}

/**
 * staff_undo_visit: a visit recorded at this café at most 10 minutes ago, not undone yet, still
 * the customer's latest at the brand, with none of its rewards redeemed. Its punches, rewards and
 * XP are all taken back, so the customer is as if it never happened, for the daily caps and a
 * later first-visit bonus too, and the friends it was shared with give their punches back. Its code window stays used, and any flag it raised stays.
 */
export function staffUndoVisit(
  loyalty: LoyaltyPart,
  people: People,
  shift: Shift,
  visitId: string,
  now: number,
): Outcome {
  liveShift(shift);
  const visit = loyalty.visits.find((v) => v.id === visitId);
  if (!visit) return { loyalty, result: { status: 'not_found' } };
  if (visit.cafeId !== shift.cafeId) return { loyalty, result: { status: 'other_cafe' } };
  if (visit.undoneAt !== null) {
    return { loyalty, result: { status: 'already_undone', undone_at: visit.undoneAt } };
  }
  if (msOf(visit.at) < now - UNDO_WITHIN_MS) return { loyalty, result: { status: 'too_late' } };

  // The latest live visit on the same brand card, in the order they were recorded.
  const latest = loyalty.visits
    .filter((v) => v.userId === visit.userId && v.brandId === visit.brandId && v.undoneAt === null)
    .at(-1);
  if (latest?.id !== visit.id) return { loyalty, result: { status: 'not_latest' } };
  // What the customer still has of its punches, without those they shared. When a reward they went
  // into was used, the visit stands.
  const brand = brandById(visit.brandId)!;
  const own = punchSources(loyalty, visit.userId, brand, now).find((s) => s.visitId === visit.id);
  if (own && own.collected > 0) return { loyalty, result: { status: 'reward_used' } };

  const at = iso(now);
  let next = loyalty;
  const undoRows: XpRow[] = [];
  for (const row of loyalty.xp.filter((x) => x.visitId === visit.id && x.source !== 'undo')) {
    let id: string;
    [id, next] = nextId(next, 'x');
    undoRows.push({ ...row, id, delta: -row.delta, source: 'undo', at, reverses: row.id });
  }
  const xpRemoved = undoRows.reduce((sum, row) => sum - row.delta, 0);
  // The punches that are left of it come off the card, which opens the cards they filled.
  const taken = takeFromCard(next, visit.userId, brand, own?.held ?? 0, now);
  const back = takeSharesBack(taken.loyalty, visit.id, now);
  next = back?.loyalty ?? taken.loyalty;

  next = {
    ...next,
    visits: next.visits.map((v) =>
      v.id === visit.id ? { ...v, undoneAt: at, undoneStaffId: shift.staffId } : v,
    ),
    xp: [...next.xp, ...undoRows],
  };
  return {
    loyalty: next,
    result: {
      status: 'undone',
      visit_id: visit.id,
      customer: { display_name: customerName(people, visit.userId) },
      punches_removed: punchesOf(visit),
      rewards_voided: [...taken.voided].sort(),
      xp_removed: xpRemoved,
      card: cardState(next, visit.userId, brand, now),
      ...(back ? { shared_back: back.back, shared_kept: back.kept } : {}),
    },
  };
}

// ---------------------------------------------------------------------------
// Add a customer by phone (the staff-add-customer edge function's three SQL steps).
// ---------------------------------------------------------------------------

/** private.pk_mobile: a Pakistani mobile number as E.164, or null. */
export function pkMobile(raw: string | null | undefined): string | null {
  const match = /^(?:\+92|0092|92)?0?(3[0-9]{9})$/.exec((raw ?? '').replace(/[\s().-]/g, ''));
  return match ? `+92${match[1]}` : null;
}

const accountByPhone = (people: People, phone: string) =>
  people.accounts.find((a) => a.phone === phone);

/** private.add_customer_refusal: staff first, then the app, then the drinks. */
function addRefusal(
  people: People,
  userId: string | null,
  brand: BrandTerms,
  drinks: number,
): JsonObject | null {
  if (userId && isBrandStaff(userId, brand)) return { status: 'staff_here' };
  if (userId && people.devices.some((d) => d.userId === userId && d.revokedAt === null)) {
    return { status: 'has_app' };
  }
  if (drinks > brand.maxDrinks) return { status: 'too_many_drinks', max_drinks: brand.maxDrinks };
  return null;
}

/** private.add_customer_repeat: the first result of a request id at a café, if there was one. */
function addRepeat(loyalty: LoyaltyPart, cafeId: string, requestId: string): JsonObject | null {
  const asked = loyalty.addRequests.find((q) => q.cafeId === cafeId && q.requestId === requestId);
  if (!asked) return null;
  const visit = loyalty.visits.find((v) => v.id === asked.visitId);
  if (visit?.undoneAt) return { status: 'undone' };
  return { ...asked.result, repeat: true };
}

function checkAddInput(drinks: number, requestId: string) {
  if (!Number.isInteger(drinks) || drinks < 1) {
    throw new LoyaltyError('22023', 'drinks must be at least 1');
  }
  if (!requestId) throw new LoyaltyError('22023', 'a request id is required');
}

/** staff_add_customer_check: before anything is created. Writes nothing. */
export function staffAddCustomerCheck(
  loyalty: LoyaltyPart,
  people: People,
  shift: Shift,
  rawPhone: string,
  drinks: number,
  requestId: string,
): JsonObject {
  const { brand } = liveShift(shift);
  checkAddInput(drinks, requestId);
  const repeat = addRepeat(loyalty, shift.cafeId, requestId);
  if (repeat) return repeat;
  const phone = pkMobile(rawPhone);
  if (!phone) return { status: 'invalid_phone' };
  const userId = accountByPhone(people, phone)?.id ?? null;
  return addRefusal(people, userId, brand, drinks) ?? { status: 'ok', user_id: userId, phone };
}

export type AddOutcome = {
  result: JsonObject;
  /** This add claimed the day's invite for the number and brand. */
  invite_due: boolean;
  brand_name?: string;
  phone?: string;
};

/**
 * staff_add_customer: records the visit for the number's account, which must exist by now (the
 * edge function creates it first). Claims the day's invite for the number and brand.
 */
export function staffAddCustomer(
  loyalty: LoyaltyPart,
  people: People,
  shift: Shift,
  rawPhone: string,
  drinks: number,
  requestId: string,
  now: number,
): Outcome<AddOutcome> {
  const { brand } = liveShift(shift);
  checkAddInput(drinks, requestId);
  const repeat = addRepeat(loyalty, shift.cafeId, requestId);
  if (repeat) return { loyalty, result: { result: repeat, invite_due: false } };
  const phone = pkMobile(rawPhone);
  if (!phone)
    return { loyalty, result: { result: { status: 'invalid_phone' }, invite_due: false } };
  const account = accountByPhone(people, phone);
  if (!account) throw new LoyaltyError('P0002', 'no account for this number yet');
  const refusal = addRefusal(people, account.id, brand, drinks);
  if (refusal) return { loyalty, result: { result: refusal, invite_due: false } };

  const core = recordVisitCore(
    loyalty,
    people,
    {
      cafeId: shift.cafeId,
      staffId: shift.staffId,
      userId: account.id,
      method: 'phone',
      deviceId: null,
      codeWindow: null,
      drinks,
    },
    now,
  );
  const visitId = core.result.visit_id as string;
  // The barista typed the number, so it is what the result shows, never the account's name.
  const result: JsonObject = {
    ...core.result,
    status: 'added',
    customer: { phone },
    invite_sent: false,
  };

  // The day's invite for this number and brand, unless one went out or is going out already.
  const day = dayKey(now);
  let next: LoyaltyPart = {
    ...core.loyalty,
    addRequests: [
      ...core.loyalty.addRequests,
      { cafeId: shift.cafeId, requestId, visitId, result },
    ],
  };
  const sameDay = next.invites.find(
    (i) => i.phone === phone && i.brandId === brand.id && i.day === day,
  );
  let due = false;
  if (!sameDay) {
    let id: string;
    [id, next] = nextId(next, 'i');
    next = {
      ...next,
      invites: [
        ...next.invites,
        { id, phone, brandId: brand.id, day, visitId, status: 'sending', channel: null },
      ],
    };
    due = true;
  } else if (sameDay.status === 'failed') {
    next = {
      ...next,
      invites: next.invites.map((i) =>
        i.id === sameDay.id ? { ...i, visitId, status: 'sending', channel: null } : i,
      ),
    };
    due = true;
  }
  return {
    loyalty: next,
    result: { result, invite_due: due, brand_name: brand.name, phone },
  };
}

/** staff_add_customer_invited: whether the invite for a visit went out, and by which channel. */
export function staffAddCustomerInvited(
  loyalty: LoyaltyPart,
  visitId: string,
  sent: boolean,
  channel: string | null,
): Outcome<JsonObject | null> {
  const invite = loyalty.invites.find((i) => i.visitId === visitId && i.status === 'sending');
  if (!invite) return { loyalty, result: null };
  let result: JsonObject | null = null;
  const next: LoyaltyPart = {
    ...loyalty,
    invites: loyalty.invites.map((i) =>
      i.id === invite.id
        ? { ...i, status: sent ? 'sent' : 'failed', channel: sent ? channel : null }
        : i,
    ),
    addRequests: loyalty.addRequests.map((q) => {
      if (q.visitId !== visitId) return q;
      result = { ...q.result, invite_sent: sent };
      return { ...q, result };
    }),
  };
  return { loyalty: next, result };
}
