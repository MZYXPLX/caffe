// Printed one-time cards on the simulated world (docs/contracts/one-time-cards.md): the counter's
// four functions and the customer's one, with the server's statuses. Every café has six cards in its
// drawer from the start; the world keeps only what happened to a card.
import { CITY_CAFES, STAFF } from '../invented';
import { peopleOf } from './counter';
import { markNewPushes, visitPushes } from './rules/inbox';
import {
  brandOfCafe,
  cardOf,
  customerName,
  isBrandStaff,
  LoyaltyError,
  recordVisitCore,
  type Shift,
} from './rules/loyalty';
import { DAY_MS, dayStart, HOUR_MS, MINUTE_MS, minutesOfDay } from './time';
import type { JsonObject, PrintedCardLog, World } from './types';

const CARDS_PER_CAFE = 6;
const TRIES_PER_HOUR = 10;
const LISTED_FOR_MS = 12 * HOUR_MS;

type Printed = { code: string; id: string; cafeId: string; number: number };

/** 32 characters of 0 to 9 and a to f that are the same in every world. */
function codeOf(cafeId: string, number: number): string {
  return [1, 2, 3, 4]
    .map((part) => {
      let hash = 0x811c9dc5;
      for (const char of `${part}:${number}:${cafeId}`) {
        hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
      }
      return hash.toString(16).padStart(8, '0');
    })
    .join('');
}

const PRINTED: Printed[] = CITY_CAFES.flatMap(({ id: cafeId }) =>
  Array.from({ length: CARDS_PER_CAFE }, (_, i) => ({
    code: codeOf(cafeId, i + 1),
    id: `printed-${cafeId}-${i + 1}`,
    cafeId,
    number: i + 1,
  })),
);

/** The link in the QR code of one of a café's cards. */
export const printedLink = (cafeId: string, number: number) =>
  `https://thecommotion.app/c/${codeOf(cafeId, number)}`;

const byCode = (code: string) => PRINTED.find((card) => card.code === code);
const logOf = (world: World, code: string): PrintedCardLog | undefined =>
  world.loyalty.printed?.[code];

type State = 'new' | 'on' | 'off' | 'used' | 'over' | 'withdrawn';

function stateOf(world: World, code: string, now: number): State {
  const log = logOf(world, code);
  if (!log) return 'new';
  if (log.usedAt) return 'used';
  if (log.withdrawn) return 'withdrawn';
  if (!log.worksUntil) return 'new';
  if (Date.parse(log.worksUntil) <= now) return 'over';
  const barista = log.staffId ? world.counter.staff[log.staffId] : undefined;
  return log.off || (barista && barista.removedAt !== null) ? 'off' : 'on';
}

/** Midnight or closing time, whichever is later, and never less than an hour away. */
function endOfDay(cafeId: string, now: number): number {
  const closes = CITY_CAFES.find((c) => c.id === cafeId)?.closes ?? 0;
  const day = DAY_MS / MINUTE_MS;
  // Still last night's day, at a café that closes after midnight.
  const start = dayStart(now) - (minutesOfDay(now) < closes - day ? DAY_MS : 0);
  return Math.max(start + Math.max(day, closes) * MINUTE_MS, now + HOUR_MS);
}

function cardJson(world: World, printed: Printed, now: number): JsonObject {
  const log = logOf(world, printed.code);
  const visit = log?.visitId ? world.loyalty.visits.find((v) => v.id === log.visitId) : undefined;
  return {
    id: printed.id,
    number: printed.number,
    state: stateOf(world, printed.code, now),
    drinks: log?.drinks ?? null,
    switched_on_at: log?.switchedOnAt ?? null,
    switched_on_by: STAFF.find((s) => s.id === log?.staffId)?.name ?? null,
    works_until: log?.worksUntil ?? null,
    used_at: log?.usedAt ?? null,
    customer: log?.userId ? customerName(peopleOf(world), log.userId) : null,
    visit_id: log?.visitId ?? null,
    undone: visit ? visit.undoneAt !== null : false,
  };
}

type Done = { patch: Pick<World, 'loyalty'> | null; result: JsonObject };

function withLog(world: World, code: string, change: Partial<PrintedCardLog>): World {
  const before = logOf(world, code) ?? {};
  const printed = { ...world.loyalty.printed, [code]: { ...before, ...change } };
  return { ...world, loyalty: { ...world.loyalty, printed } };
}

/** The team withdraws a card's batch, for a card that shows it. */
export const withdrawPrinted = (world: World, code: string) =>
  withLog(world, code, { withdrawn: true });

/** One of this café's cards, or the answer for anything else. */
function ownCard(code: string, cafeId: string): Printed | JsonObject {
  const printed = byCode(code);
  if (!printed) return { status: 'not_a_card' };
  return printed.cafeId === cafeId ? printed : { status: 'other_cafe' };
}
const isPrinted = (card: Printed | JsonObject): card is Printed => 'cafeId' in card;

export function staffCard(world: World, shift: Shift, code: string, now: number): JsonObject {
  const card = ownCard(code, shift.cafeId);
  if (!isPrinted(card)) return card;
  const max_drinks = brandOfCafe(shift.cafeId).maxDrinks;
  return { status: 'ok', card: cardJson(world, card, now), max_drinks };
}

export function staffSwitchOnCard(
  world: World,
  shift: Shift,
  code: string,
  drinks: number,
  now: number,
): Done {
  if (!Number.isInteger(drinks) || drinks < 1) {
    throw new LoyaltyError('22023', 'drinks must be at least 1');
  }
  const card = ownCard(code, shift.cafeId);
  if (!isPrinted(card)) return { patch: null, result: card };
  const state = stateOf(world, code, now);
  if (state === 'used' || state === 'over' || state === 'withdrawn') {
    return { patch: null, result: { status: state, card: cardJson(world, card, now) } };
  }
  const { maxDrinks } = brandOfCafe(shift.cafeId);
  if (drinks > maxDrinks) {
    return { patch: null, result: { status: 'too_many_drinks', max_drinks: maxDrinks } };
  }
  const after = withLog(world, code, {
    drinks,
    staffId: shift.staffId,
    switchedOnAt: new Date(now).toISOString(),
    // The first time fixes its day.
    worksUntil:
      logOf(world, code)?.worksUntil ?? new Date(endOfDay(shift.cafeId, now)).toISOString(),
    off: false,
  });
  return {
    patch: { loyalty: after.loyalty },
    result: { status: 'on', card: cardJson(after, card, now) },
  };
}

export function staffSwitchOffCard(world: World, shift: Shift, cardId: string, now: number): Done {
  const card = PRINTED.find((p) => p.id === cardId && p.cafeId === shift.cafeId);
  if (!card) return { patch: null, result: { status: 'not_found' } };
  const state = stateOf(world, card.code, now);
  if (state !== 'on') {
    const status = state === 'new' ? 'not_on' : state;
    return { patch: null, result: { status, card: cardJson(world, card, now) } };
  }
  const after = withLog(world, card.code, { off: true });
  return {
    patch: { loyalty: after.loyalty },
    result: { status: 'off', card: cardJson(after, card, now) },
  };
}

export function staffCards(world: World, shift: Shift, now: number): JsonObject {
  const at = (card: Printed, key: 'switchedOnAt' | 'usedAt') =>
    Date.parse(logOf(world, card.code)?.[key] ?? '') || 0;
  const here = PRINTED.filter((p) => p.cafeId === shift.cafeId && logOf(world, p.code));
  const list = (state: State, key: 'switchedOnAt' | 'usedAt') =>
    here
      .filter((p) => stateOf(world, p.code, now) === state)
      .filter((p) => state !== 'used' || at(p, key) > now - LISTED_FOR_MS)
      .sort((a, b) => at(b, key) - at(a, key))
      .map((p) => cardJson(world, p, now));
  return { on: list('on', 'switchedOnAt'), used: list('used', 'usedAt') };
}

/** use_card: the visit is recorded for the person signed in, or why it is not. */
export function takeCard(
  world: World,
  userId: string,
  code: string,
  now: number,
): { patch: Partial<World> | null; result: JsonObject } {
  const tries = (world.loyalty.cardTries ?? []).filter((t) => t.at > now - HOUR_MS);
  const mine = tries.filter((t) => t.userId === userId);
  const printed = byCode(code);
  const log = logOf(world, code);

  // The person who used it gets the first answer again, however many tries they have made.
  if (printed && log?.usedAt && log.userId === userId) {
    const cafe = cafeJson(printed);
    const visit = world.loyalty.visits.find((v) => v.id === log.visitId);
    if (!visit || visit.undoneAt) return { patch: null, result: { status: 'undone', cafe } };
    const result = {
      status: 'recorded',
      repeat: true,
      visit_id: visit.id,
      punches_after: log.punchesAfter ?? 0,
      cafe,
    };
    return { patch: null, result };
  }
  if (mine.length >= TRIES_PER_HOUR) {
    const try_again_at = new Date(mine[mine.length - TRIES_PER_HOUR]!.at + HOUR_MS).toISOString();
    return { patch: null, result: { status: 'too_many_tries', try_again_at } };
  }
  const refused = (result: JsonObject) => ({
    patch: { loyalty: { ...world.loyalty, cardTries: [...tries, { userId, at: now }] } },
    result,
  });
  if (!printed) return refused({ status: 'not_a_card' });
  const cafe = cafeJson(printed);
  if (isBrandStaff(userId, brandOfCafe(printed.cafeId))) {
    return { patch: null, result: { status: 'staff_here', cafe } };
  }
  const state = stateOf(world, code, now);
  if (state !== 'on') {
    return refused({ status: state === 'new' || state === 'off' ? 'not_on' : state, cafe });
  }

  const recorded = recordVisitCore(
    world.loyalty,
    peopleOf(world),
    {
      cafeId: printed.cafeId,
      staffId: log!.staffId ?? null,
      userId,
      method: 'card',
      deviceId: null,
      codeWindow: null,
      drinks: log!.drinks ?? 1,
    },
    now,
  );
  const visit = recorded.loyalty.visits.find((v) => v.id === recorded.result.visit_id)!;
  const punchesAfter = cardOf(recorded.loyalty, userId, visit.brandId)?.punches ?? 0;
  const { loyalty } = withLog({ ...world, loyalty: recorded.loyalty }, code, {
    usedAt: new Date(now).toISOString(),
    userId,
    visitId: visit.id,
    punchesAfter,
  });
  // The screen shows the punches itself, so what they are sent is kept without a banner.
  const inbox = markNewPushes(world.inbox, visitPushes(world.inbox, visit, punchesAfter, now), {
    bannered: true,
  });
  return {
    patch: { loyalty, inbox },
    result: { ...recorded.result, punches_after: punchesAfter, cafe },
  };
}

const cafeJson = (card: Printed): JsonObject => ({
  id: card.cafeId,
  name: CITY_CAFES.find((c) => c.id === card.cafeId)?.name ?? '',
});
