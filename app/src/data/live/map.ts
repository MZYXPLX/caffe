// The server's rows as the screens' types (A1). Pure, so the mapping is tested without a server.
// Punches and XP stay apart: punches come from punch_ledger and cards, XP from xp_ledger.
import type { Database } from '../../lib/database.types';
import { readyRewards } from '../../lib/wallet';
import type {
  Brand,
  Cafe,
  CardVisit,
  CheckInPass,
  CheckInVisit,
  PunchCard,
  Wallet,
  WalletCard,
  WalletReward,
} from '../types';

type Tables = Database['public']['Tables'];
type Row<T extends keyof Tables> = Tables[T]['Row'];

export type BrandRow = Pick<Row<'brands'>, 'id' | 'name' | 'card_slots' | 'reward_text'>;
export type CafeRow = Pick<Row<'cafes'>, 'id' | 'name' | 'area' | 'city' | 'brand_id'>;
export type CardRow = Pick<Row<'cards'>, 'brand_id' | 'punches' | 'created_at'>;
export type RewardRow = Pick<
  Row<'rewards'>,
  'id' | 'brand_id' | 'cafe_id' | 'created_at' | 'expires_at' | 'reward_text'
>;
export type VisitRow = Pick<
  Row<'visits'>,
  'id' | 'cafe_id' | 'created_at' | 'drinks' | 'method' | 'undone_at'
>;
export type LedgerRow = Pick<Row<'punch_ledger'>, 'visit_id' | 'delta' | 'reason'>;
export type XpRow = Pick<Row<'xp_ledger'>, 'season_id' | 'delta' | 'source'>;

/** XP one drink adds to the season (CLAUDE.md, XP). */
export const XP_PER_DRINK = 10;

/** Customers cannot read cafe_staff, so a visit names no barista. */
export const UNNAMED_BARISTA = 'the barista';

/**
 * A café's short name, as in "Check in at Grove": its first word, after a leading "The". The
 * server has no short name yet.
 */
export function shortNameOf(name: string): string {
  const words = name.trim().split(/\s+/);
  const first = words[0]?.toLowerCase() === 'the' && words.length > 1 ? words[1] : words[0];
  return first || name;
}

/**
 * What a full card gives, from the brand's reward text: "6 punches = 1 free drink" gives
 * "1 free drink". Text in any other shape is used whole.
 */
export function rewardItemOf(rewardText: string): string {
  const match = /^\s*\d+\s+punch(?:es)?\s*=\s*(.+?)\s*$/i.exec(rewardText);
  return match?.[1] ?? rewardText.trim();
}

export function cafeOf(row: CafeRow): Cafe {
  return {
    id: row.id,
    name: row.name,
    area: row.area,
    city: row.city,
    shortName: shortNameOf(row.name),
  };
}

export function brandOf(row: BrandRow, cafes: readonly CafeRow[]): Brand {
  const own = cafes.filter((c) => c.brand_id === row.id).map(cafeOf);
  return { id: row.id, name: row.name, shortName: shortNameOf(row.name), cafes: own };
}

export function punchCardOf(
  cafe: CafeRow,
  brand: BrandRow,
  card: CardRow | null,
): PunchCard | null {
  if (!card) return null;
  return {
    cafe: cafeOf(cafe),
    slots: brand.card_slots,
    punches: card.punches,
    rewardText: brand.reward_text,
    joinedAt: card.created_at,
  };
}

/** The check-in pass: the code comes from the phone's own secret, `caffe1:<device_id>:<code>`. */
export function checkInPassOf(input: {
  cafe: CafeRow;
  brand: BrandRow;
  card: CardRow | null;
  customerName: string | null;
  codeFor: (window: number) => string;
}): CheckInPass {
  return {
    cafe: cafeOf(input.cafe),
    customerName: input.customerName?.trim() || 'Commotion member',
    card: punchCardOf(input.cafe, input.brand, input.card),
    xpPerDrink: XP_PER_DRINK,
    codeFor: input.codeFor,
  };
}

/** The punches a visit added: its 'visit' rows in the ledger, not the rewards it made. */
export function visitPunches(visitId: string, ledger: readonly LedgerRow[]): number {
  return ledger
    .filter((l) => l.visit_id === visitId && l.reason === 'visit')
    .reduce((sum, l) => sum + l.delta, 0);
}

export type WalletRows = {
  brands: BrandRow[];
  cafes: CafeRow[];
  cards: CardRow[];
  /** Rewards not redeemed and not voided; expired ones are dropped here. */
  rewards: RewardRow[];
  visits: VisitRow[];
  ledger: LedgerRow[];
};

/** Every visit that punched the brand's card, newest first. */
export function historyOf(brand: Brand, rows: Pick<WalletRows, 'visits' | 'ledger'>): CardVisit[] {
  const cafes = new Map(brand.cafes.map((c) => [c.id, c]));
  return rows.visits
    .flatMap((v): CardVisit[] => {
      const cafe = cafes.get(v.cafe_id);
      const punches = visitPunches(v.id, rows.ledger);
      if (!cafe || punches <= 0) return [];
      return [
        {
          id: v.id,
          at: v.created_at,
          punches,
          by: null,
          joined: v.method === 'phone',
          cafe,
          ...(v.undone_at ? { undone: { reason: `Taken back by ${UNNAMED_BARISTA}` } } : {}),
        },
      ];
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

function rewardOf(row: RewardRow, cafes: ReadonlyMap<string, Cafe>): WalletReward | null {
  const cafe = cafes.get(row.cafe_id);
  if (!cafe) return null;
  return {
    id: row.id,
    item: rewardItemOf(row.reward_text),
    earnedAt: row.created_at,
    expiresAt: row.expires_at,
    cafe,
  };
}

/**
 * One brand's card in Wallet. Walk time, Route and opening hours are not read yet, so they are
 * left off: `walkMinutes` and `place` are null and `open` is not set.
 */
export function walletCardOf(brandId: string, rows: WalletRows, now: Date): WalletCard | null {
  const brandRow = rows.brands.find((b) => b.id === brandId);
  if (!brandRow) return null;
  const brand = brandOf(brandRow, rows.cafes);
  if (brand.cafes.length === 0) return null;
  const card = rows.cards.find((c) => c.brand_id === brandId);
  const cafes = new Map(brand.cafes.map((c) => [c.id, c]));
  const rewards = readyRewards(
    rows.rewards.filter((r) => r.brand_id === brandId).flatMap((r) => rewardOf(r, cafes) ?? []),
    now,
  );
  const earliest = rows.rewards
    .filter((r) => r.brand_id === brandId)
    .map((r) => r.created_at)
    .sort()[0];
  return {
    brand,
    slots: brandRow.card_slots,
    punches: card?.punches ?? 0,
    rewardText: brandRow.reward_text,
    rewardItem: rewardItemOf(brandRow.reward_text),
    rewardNote: null,
    joinedAt: card?.created_at ?? earliest ?? now.toISOString(),
    rewards,
    history: historyOf(brand, rows),
    walkMinutes: null,
    place: null,
  };
}

/** Every brand the person holds a card or a reward at. */
export function walletOf(rows: WalletRows, now: Date): Wallet {
  return { cards: brandIdsOf(rows).flatMap((id) => walletCardOf(id, rows, now) ?? []) };
}

/** The brands a wallet read needs: those of the person's cards and rewards. */
export function brandIdsOf(rows: Pick<WalletRows, 'cards' | 'rewards'>): string[] {
  return [...new Set([...rows.cards, ...rows.rewards].map((r) => r.brand_id))];
}

/**
 * A visit the barista recorded from this phone's pass, for the punch landing (canvas 7b). The
 * card before it is the card now less everything the visit moved (its punches, less a full card
 * for each reward it made). The place above on the board cannot be read by a customer, so
 * `ahead` is null.
 */
export function checkInVisitOf(input: {
  visit: VisitRow;
  cafe: CafeRow;
  brand: BrandRow;
  card: CardRow | null;
  /** Every ledger row of this visit. */
  ledger: readonly LedgerRow[];
  /** Every XP row of this visit. */
  xp: readonly XpRow[];
  /** The season total the visit's XP went to; 0 when none. */
  seasonTotal: number;
}): CheckInVisit {
  const { visit, brand } = input;
  const mine = input.ledger.filter((l) => l.visit_id === visit.id && l.reason !== 'undo');
  const punches = visitPunches(visit.id, mine);
  const moved = mine.reduce((sum, l) => sum + l.delta, 0);
  const after = input.card?.punches ?? 0;
  const fromDrinks = input.xp
    .filter((x) => x.source === 'visit')
    .reduce((sum, x) => sum + x.delta, 0);
  // Set only when the daily limit held drinks back, so the screen says so; staff earn no XP at
  // all and get no such line.
  const counted = Math.round(fromDrinks / XP_PER_DRINK);
  const limited = input.xp.length > 0 && counted < visit.drinks;
  return {
    visitId: visit.id,
    cafe: cafeOf(input.cafe),
    confirmedBy: UNNAMED_BARISTA,
    at: visit.created_at,
    punches,
    card: { slots: brand.card_slots, punchesBefore: Math.max(0, after - moved) },
    rewardItem: rewardItemOf(brand.reward_text),
    xp: {
      added: input.xp.reduce((sum, x) => sum + x.delta, 0),
      ...(limited ? { drinksCounted: counted } : {}),
      fromDrinks,
      seasonTotal: input.seasonTotal,
      ahead: null,
    },
  };
}
