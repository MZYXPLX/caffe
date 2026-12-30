// The server's rows as the screens' types (A1). Pure, so the mapping is tested without a server.
// Punches and XP stay apart: punches come from punch_ledger and cards, XP from xp_ledger.
import { cardCheckInAt, distanceMetres, isHere } from '../../lib/cafe';
import { parseCafeLook } from '../../lib/cafeIcon';
import type { Database } from '../../lib/database.types';
import { cardFace, readyRewards } from '../../lib/wallet';
import type {
  Brand,
  Cafe,
  CardVisit,
  CheckInPass,
  CheckInVisit,
  Home,
  KnownCard,
  KnownPunchCard,
  PastReward,
  Place,
  PunchCard,
  WalletReward,
} from '../types';

type Tables = Database['public']['Tables'];
type Row<T extends keyof Tables> = Tables[T]['Row'];

export type BrandRow = Pick<Row<'brands'>, 'id' | 'name' | 'card_slots' | 'reward_text'>;
export type CafeRow = Pick<
  Row<'cafes'>,
  'id' | 'name' | 'area' | 'city' | 'brand_id' | 'building' | 'paint'
>;
/** What every read of the cafés table asks for: a `CafeRow`, its look included (D65). */
export const CAFE_COLUMNS = 'id, name, area, city, brand_id, building, paint';
export type CardRow = Pick<Row<'cards'>, 'brand_id' | 'punches' | 'slots' | 'created_at'>;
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

/** For a visit whose barista has no name to show, and where none is asked for. */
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

/** A café with its own look. One whose row has none keeps the fallback of `cafeLook`. */
export function cafeOf(row: CafeRow): Cafe {
  const look = parseCafeLook(row);
  return {
    id: row.id,
    name: row.name,
    area: row.area,
    city: row.city,
    shortName: shortNameOf(row.name),
    ...(look ? { look } : {}),
  };
}

export function brandOf(row: BrandRow, cafes: readonly CafeRow[]): Brand {
  const own = cafes.filter((c) => c.brand_id === row.id).map(cafeOf);
  return { id: row.id, name: row.name, shortName: shortNameOf(row.name), cafes: own };
}

/**
 * The slots on the person's card: a started card keeps its own number when the café changes them.
 * An empty card has none and takes the brand's.
 */
function cardSlotsOf(card: CardRow | null | undefined, brand: BrandRow): number {
  return card?.slots ?? brand.card_slots;
}

/** The brand's reward text, with the card's own number where that differs from the brand's. */
function rewardTextOf(slots: number, brand: BrandRow): string {
  if (slots === brand.card_slots) return brand.reward_text;
  return brand.reward_text.replace(/^\s*\d+(?=\s+punch(?:es)?\s*=)/i, String(slots));
}

export function punchCardOf(
  cafe: CafeRow,
  brand: BrandRow,
  card: CardRow | null,
): KnownPunchCard | null {
  if (!card) return null;
  const slots = cardSlotsOf(card, brand);
  return {
    cafe: cafeOf(cafe),
    slots,
    punches: card.punches,
    rewardText: rewardTextOf(slots, brand),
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
  return checkInPassWith({
    cafe: cafeOf(input.cafe),
    card: punchCardOf(input.cafe, input.brand, input.card),
    customerName: input.customerName,
    codeFor: input.codeFor,
  });
}

/** The same from what the phone knows; the server is not needed for it. */
export function checkInPassWith({
  customerName,
  ...pass
}: Pick<CheckInPass, 'cafe' | 'card' | 'codeFor'> & {
  customerName: string | null;
}): CheckInPass {
  return {
    ...pass,
    customerName: customerName?.trim() || 'Commotion member',
    xpPerDrink: XP_PER_DRINK,
  };
}

/** The ledger's rows that add punches: one per drink, and those of an event's perk. */
export const PUNCH_REASONS = ['visit', 'event_perk'];

/** The punches a visit added, not the rewards it made. */
export function visitPunches(
  visitId: string,
  ledger: readonly LedgerRow[],
  reasons: readonly string[] = PUNCH_REASONS,
): number {
  return ledger
    .filter((l) => l.visit_id === visitId && reasons.includes(l.reason))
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
  /** Redeemed ones. */
  used?: (RewardRow & { redeemed_at: string | null })[];
  /** Who gave the punches of a visit and who took them back (`my_visit_baristas`). */
  baristas?: { visit_id: string; given_by: string | null; undone_by: string | null }[];
};

/** Every visit that punched the brand's card, newest first. */
export function historyOf(
  brand: Brand,
  rows: Pick<WalletRows, 'visits' | 'ledger' | 'baristas'>,
): CardVisit[] {
  const cafes = new Map(brand.cafes.map((c) => [c.id, c]));
  const names = new Map(rows.baristas?.map((b) => [b.visit_id, b]));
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
          by: names.get(v.id)?.given_by ?? null,
          joined: v.method === 'phone',
          cafe,
          ...(v.undone_at
            ? {
                undone: {
                  reason: `Taken back by ${names.get(v.id)?.undone_by ?? UNNAMED_BARISTA}`,
                },
              }
            : {}),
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

/** Those that were used, and those that ended before they were. */
function pastRewardsOf(brandId: string, rows: WalletRows, now: Date): PastReward[] {
  return [
    ...(rows.used ?? []),
    ...rows.rewards.filter((r) => Date.parse(r.expires_at) <= now.getTime()),
  ]
    .filter((r) => r.brand_id === brandId)
    .map((r) => ({
      id: r.id,
      item: rewardItemOf(r.reward_text),
      expiresAt: r.expires_at,
      usedAt: ('redeemed_at' in r ? (r.redeemed_at as string | null) : null) ?? null,
    }));
}

/**
 * One brand's card in Wallet. Walk time, Route and opening hours are not read yet, so they are
 * left off: `walkMinutes` and `place` are null and `open` is not set.
 */
export function walletCardOf(brandId: string, rows: WalletRows, now: Date): KnownCard | null {
  const brandRow = rows.brands.find((b) => b.id === brandId);
  if (!brandRow) return null;
  const brand = brandOf(brandRow, rows.cafes);
  if (brand.cafes.length === 0) return null;
  const card = rows.cards.find((c) => c.brand_id === brandId);
  const slots = cardSlotsOf(card, brandRow);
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
    slots,
    punches: card?.punches ?? 0,
    rewardText: rewardTextOf(slots, brandRow),
    rewardItem: rewardItemOf(brandRow.reward_text),
    rewardNote: null,
    joinedAt: card?.created_at ?? earliest ?? now.toISOString(),
    rewards,
    pastRewards: pastRewardsOf(brandId, rows, now),
    history: historyOf(brand, rows),
    walkMinutes: null,
    place: null,
  };
}

/** Every brand the person holds a card or a reward at. */
export function walletOf(rows: WalletRows, now: Date): { cards: KnownCard[] } {
  return { cards: brandIdsOf(rows).flatMap((id) => walletCardOf(id, rows, now) ?? []) };
}

/** The brands a wallet read needs: those of the person's cards and rewards. */
export function brandIdsOf(rows: Pick<WalletRows, 'cards' | 'rewards'>): string[] {
  return [...new Set([...rows.cards, ...rows.rewards].map((r) => r.brand_id))];
}

/**
 * A visit the barista recorded from this phone's pass, for the punch landing (canvas 7b). The
 * card before it is the card now less everything the visit moved (its punches, less a full card
 * for each reward it made). A full card's row has that card's own slots; the new card after it can
 * have another number.
 */
export function checkInVisitOf(input: {
  visit: VisitRow;
  cafe: CafeRow;
  brand: BrandRow;
  card: CardRow | null;
  /** The first name of the barista (`my_visit_baristas`); null when it is not known (yet). */
  by?: string | null;
  /** Every ledger row of this visit, in the order written. */
  ledger: readonly LedgerRow[];
  /** Every XP row of this visit. */
  xp: readonly XpRow[];
  /** The season total the visit's XP went to; 0 when none. */
  seasonTotal: number;
  /** The nearest place above on the season's board; null when there is none or it is not known. */
  ahead?: CheckInVisit['xp']['ahead'];
}): CheckInVisit {
  const { visit, brand } = input;
  const mine = input.ledger.filter((l) => l.visit_id === visit.id && l.reason !== 'undo');
  const perkPunches = visitPunches(visit.id, mine, ['event_perk']);
  const moved = mine.reduce((sum, l) => sum + l.delta, 0);
  const after = input.card?.punches ?? 0;
  const filled = mine.find((l) => l.reason === 'card_full');
  const slotsNow = cardSlotsOf(input.card, brand);
  const slots = filled ? -filled.delta : slotsNow;
  const fromDrinks = input.xp
    .filter((x) => x.source === 'visit')
    .reduce((sum, x) => sum + x.delta, 0);
  // Set only when the daily limit held drinks back, so the screen says so; staff earn no XP at
  // all and get no such line.
  const counted = Math.round(fromDrinks / XP_PER_DRINK);
  const fromChallenges = input.xp
    .filter((x) => x.source === 'challenge')
    .reduce((sum, x) => sum + x.delta, 0);
  const limited = input.xp.length > 0 && counted < visit.drinks;
  return {
    visitId: visit.id,
    cafe: cafeOf(input.cafe),
    confirmedBy: input.by ?? UNNAMED_BARISTA,
    at: visit.created_at,
    punches: visitPunches(visit.id, mine, ['visit']),
    ...(perkPunches > 0 ? { perkPunches } : {}),
    card: {
      slots,
      punchesBefore: Math.max(0, after - moved),
      ...(slotsNow === slots ? {} : { nextSlots: slotsNow }),
    },
    rewardItem: rewardItemOf(brand.reward_text),
    xp: {
      added: input.xp.reduce((sum, x) => sum + x.delta, 0),
      ...(limited ? { drinksCounted: counted } : {}),
      fromDrinks,
      ...(fromChallenges > 0 ? { fromChallenges } : {}),
      seasonTotal: input.seasonTotal,
      ahead: input.ahead ?? null,
    },
  };
}

/**
 * A PostGIS point as PostgREST sends it: the hex of its bytes (EWKB) for a geography column, or
 * GeoJSON. Longitude comes first in both. Null for anything else.
 */
export function placeOf(value: unknown): Place | null {
  let lon: unknown;
  let lat: unknown;
  if (typeof value === 'string' && /^([0-9a-f]{2}){21,}$/i.test(value)) {
    const bytes = Uint8Array.from(value.match(/../g)!, (pair) => parseInt(pair, 16));
    const view = new DataView(bytes.buffer);
    const little = bytes[0] === 1;
    const type = view.getUint32(1, little);
    // Bit 0x20000000: the four bytes of the SRID come before the numbers.
    const start = type & 0x20000000 ? 9 : 5;
    if ((type & 0xff) !== 1 || bytes.length < start + 16) return null;
    lon = view.getFloat64(start, little);
    lat = view.getFloat64(start + 8, little);
  } else if (value && typeof value === 'object' && 'coordinates' in value) {
    const { coordinates } = value;
    if (Array.isArray(coordinates)) [lon, lat] = coordinates as unknown[];
  }
  return Number.isFinite(lon) && Number.isFinite(lat)
    ? { lat: lat as number, lon: lon as number }
    : null;
}

/** A live café with where it stands. */
export type PlacedCafeRow = CafeRow & { location: unknown };

/** First name and initials; both empty until the person has given a name. */
function nameParts(name: string | null): { firstName: string; initials: string } {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return {
    firstName: words[0] ?? '',
    initials: words
      .slice(0, 2)
      .map((word) => word[0]!.toUpperCase())
      .join(''),
  };
}

/**
 * Home from the person's own rows (7.1, 7.2). The server has no next event or
 * leaderboard place for the app yet, no home neighbourhood and no walking times: those stay empty,
 * and Home leaves them out. The challenge is added by the source (./challenges).
 */
export function homeOf(input: {
  displayName: string | null;
  rows: WalletRows;
  /** Every live café. */
  cafes: readonly PlacedCafeRow[];
  position: Place | null;
  now: Date;
}): Home {
  const { rows, position } = input;
  const placed = input.cafes.flatMap((row) => {
    const place = placeOf(row.location);
    if (!place) return [];
    return [{ row, place, metres: position ? distanceMetres(position, place) : 0 }];
  });
  if (position) placed.sort((a, b) => a.metres - b.metres);

  const held = walletOf(rows, input.now).cards.map((card) => {
    // The brand's nearest café; the first of them with location off.
    const nearest = position ? placed.find((p) => p.row.brand_id === card.brand.id) : undefined;
    const cafe = nearest ? cafeOf(nearest.row) : card.brand.cafes[0]!;
    const face: PunchCard = {
      cafe,
      slots: card.slots,
      punches: cardFace(card).punches,
      rewardText: card.rewardText,
      joinedAt: card.joinedAt,
    };
    const last = Date.parse(card.history.find((v) => !v.undone)?.at ?? card.joinedAt);
    const place = placed.find((p) => p.row.id === cafe.id)?.place ?? null;
    return { card, cafe, place, face, last, metres: nearest?.metres ?? Infinity };
  });
  // Nearest first where the person is known; otherwise the card punched last first.
  held.sort((a, b) => (position && a.metres !== b.metres ? a.metres - b.metres : b.last - a.last));

  // Two cafés within 150 m: the one where the person holds a card, then the nearest.
  const cardAt = (brandId: string | null) => held.find((h) => h.card.brand.id === brandId);
  const here = placed.filter((p) => isHere(position, p.place));
  const closest = position
    ? (here.find((p) => cardAt(p.row.brand_id)) ?? here[0] ?? placed[0])
    : undefined;
  const there = closest && cardAt(closest.row.brand_id);

  return {
    customer: { ...nameParts(input.displayName), area: '', newNotifications: 0 },
    nearby: closest
      ? {
          cafe: cafeOf(closest.row),
          distanceMetres: Math.round(closest.metres),
          card: there ? { ...there.face, cafe: cafeOf(closest.row) } : null,
          place: closest.place,
          walkMinutes: null,
        }
      : null,
    rewards: held.flatMap(({ card, cafe, place }) =>
      card.rewards.map((reward) => ({
        id: reward.id,
        cafe,
        place,
        item: reward.item,
        walkMinutes: null,
      })),
    ),
    event: null,
    cards: held.map((h) => h.face),
    newOnes: false,
    challenge: null,
    challengeCount: 0,
    suggestion: null,
    season: null,
  };
}

/** The café a card's Check in is for, from the brand's live cafés. */
export function cardCheckInOf(cafes: readonly PlacedCafeRow[], position: Place | null) {
  const at = cardCheckInAt(
    cafes.map((row) => ({ row, place: placeOf(row.location) })),
    position,
  );
  return at ? cafeOf(at.row) : null;
}
