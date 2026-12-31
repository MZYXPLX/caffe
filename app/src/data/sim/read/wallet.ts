// Check-in and the wallet (pages 9 and 10).
import { BRANDS, rewardTextOf, STAFF, type BrandTerms } from '../../invented';
import type {
  Brand,
  CardVisit,
  CheckInPass,
  CheckInVisit,
  KnownCard,
  WalletReward,
} from '../../types';
import { punchesOf, sharesOf } from '../rules/cards';
import {
  brandById,
  cardOf,
  customerName,
  readyRewardsOf,
  standingOf,
  XP_PER_DRINK,
} from '../rules/loyalty';
import { isOpen } from '../../../lib/map/cafes';
import { minutesOfDay } from '../time';
import type { SimCard, SimVisit, World } from '../types';
import {
  View,
  asCafe,
  brandCafes,
  cafeById,
  cardVisits,
  cityOf,
  heldCards,
  sessionAccount,
} from './view';

/** Who recorded a visit, as the customer sees it (canvas 7b and 8b): a first name, "Bilal". */
const staffName = (staffId: string | null) =>
  STAFF.find((s) => s.id === staffId)?.name.split(' ')[0] ?? null;

function walletCardOf(view: View, brand: BrandTerms, card: SimCard): KnownCard | null {
  const { world, now, position } = view;
  const cafes = brandCafes(brand, position);
  const nearest = cafes[0];
  if (!nearest) return null;
  const visits = cardVisits(world, card.userId, brand.id);
  const rewards: WalletReward[] = readyRewardsOf(world.loyalty, card.userId, brand.id, now).map(
    (r) => ({
      id: r.id,
      item: r.item,
      earnedAt: r.earnedAt,
      expiresAt: r.expiresAt,
      cafe: asCafe(cafeById(r.cafeId) ?? nearest),
    }),
  );
  // A friend's punches can start a card before the first visit.
  const given = sharesOf(world.loyalty).some(
    (s) => s.to === card.userId && s.brandId === brand.id && s.takenBack !== s.punches,
  );
  if (visits.length === 0 && rewards.length === 0 && !given) return null;
  const history: CardVisit[] = world.loyalty.visits
    .filter((v) => v.userId === card.userId && v.brandId === brand.id)
    .map((v) => ({
      id: v.id,
      at: v.at,
      punches: punchesOf(v),
      by: staffName(v.staffId),
      // Only a customer added by number at the counter; any other first punch is an ordinary one.
      joined: v.method === 'phone',
      cafe: asCafe(cafeById(v.cafeId) ?? nearest),
      ...(v.undoneAt
        ? { undone: { reason: `Taken back by ${staffName(v.undoneStaffId) ?? 'the barista'}` } }
        : {}),
    }))
    .reverse();
  const walk = position ? cityOf(view).cafes.find((c) => c.id === nearest.id)?.walkMinutes : null;
  const shown: Brand = {
    id: brand.id,
    name: brand.name,
    shortName: brand.shortName,
    cafes: cafes.map(asCafe),
  };
  return {
    brand: shown,
    slots: brand.slots,
    punches: card.punches,
    rewardText: rewardTextOf(brand),
    rewardItem: brand.rewardItem,
    rewardNote: brand.rewardNote,
    joinedAt: card.joinedAt,
    rewards,
    pastRewards: world.loyalty.rewards
      .filter((r) => r.userId === card.userId && r.brandId === brand.id && !r.voidedAt)
      .filter((r) => r.redeemedAt || Date.parse(r.expiresAt) <= now)
      .map((r) => ({
        id: r.id,
        item: r.item,
        expiresAt: r.expiresAt,
        usedAt: r.redeemedAt ?? null,
      })),
    history,
    walkMinutes: walk ?? null,
    place: { lat: nearest.lat, lon: nearest.lon },
    open: cafes.some((c) => isOpen(c, minutesOfDay(now))),
  };
}

/** Every punch card the customer holds (canvas 8a); null when nobody is signed in. */
export function walletOf(view: View): { cards: KnownCard[] } | null {
  const account = sessionAccount(view.world);
  if (!account) return null;
  const cards = heldCards(view.world, account.id).flatMap(
    ({ card, brand }) => walletCardOf(view, brand, card) ?? [],
  );
  return { cards };
}

/** The customer's card at the brand a café belongs to; null if they hold none there. */
export function walletCardAt(view: View, cafeId: string): KnownCard | null {
  return (
    walletOf(view)?.cards.find((c) => c.brand.cafes.some((cafe) => cafe.id === cafeId)) ?? null
  );
}

/** The check-in pass at a café, with the code from `codeFor`; null for no café or no customer. */
export function checkInPassOf(
  view: View,
  cafeId: string,
  codeFor: (window: number) => string,
): CheckInPass | null {
  const { world } = view;
  const account = sessionAccount(world);
  const cafe = cafeById(cafeId);
  const brand = BRANDS.find((b) => b.cafeIds.includes(cafeId));
  if (!account || !cafe || !brand) return null;
  const card = cardOf(world.loyalty, account.id, brand.id);
  const people = { accounts: world.auth.accounts, devices: world.auth.devices };
  return {
    cafe: asCafe(cafe),
    customerName: customerName(people, account.id),
    // The card a scan punches: the new one, while a reward waits.
    card: card
      ? {
          cafe: asCafe(cafe),
          slots: brand.slots,
          punches: card.punches,
          rewardText: rewardTextOf(brand),
          joinedAt: card.joinedAt,
        }
      : null,
    xpPerDrink: XP_PER_DRINK,
    codeFor,
  };
}

/** A visit just recorded from the pass, as the success screen shows it (canvas 7b). */
export function checkInVisitOf(world: World, visit: SimVisit, now: number): CheckInVisit | null {
  const brand = brandById(visit.brandId);
  const cafe = cafeById(visit.cafeId);
  if (!brand || !cafe) return null;
  const after = cardOf(world.loyalty, visit.userId, brand.id)?.punches ?? 0;
  const added = world.loyalty.xp
    .filter((row) => row.visitId === visit.id && row.source !== 'undo')
    .reduce((sum, row) => sum + row.delta, 0);
  const drinkXp = world.loyalty.xp
    .filter((row) => row.visitId === visit.id && row.source === 'visit')
    .reduce((sum, row) => sum + row.delta, 0);
  const standing = standingOf(world.loyalty, visit.userId, cafe.city, now);
  const hidden = world.auth.accounts.find((a) => a.id === visit.userId)?.hiddenFromBoards ?? false;
  return {
    visitId: visit.id,
    cafe: asCafe(cafe),
    confirmedBy: staffName(visit.staffId) ?? 'the barista',
    at: visit.at,
    punches: visit.drinks,
    ...(visit.doubled ? { perkPunches: visit.doubled.drinks } : {}),
    card: { slots: brand.slots, punchesBefore: after - visit.punchesNet },
    rewardItem: brand.rewardItem,
    xp: {
      added,
      drinksCounted: drinkXp / XP_PER_DRINK,
      fromDrinks: drinkXp,
      seasonTotal: standing?.xp ?? added,
      ahead: hidden ? null : (standing?.ahead ?? null),
    },
  };
}
