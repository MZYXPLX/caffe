// What is on a card, and taking punches off it: shared by the counter's rules (loyalty.ts) and by
// sharing with friends (shares.ts). Pure, and as the server does it (docs/contracts/friends.md).
import { BRANDS, type BrandTerms } from '../../invented';
import type { LoyaltyPart, SimCard, SimReward, SimShare, SimVisit } from '../types';

const iso = (ms: number) => new Date(ms).toISOString();
const msOf = (at: string) => Date.parse(at);

export const sharesOf = (loyalty: LoyaltyPart): SimShare[] => loyalty.shares ?? [];

export function brandById(brandId: string): BrandTerms | undefined {
  return BRANDS.find((b) => b.id === brandId);
}

export function cardOf(loyalty: LoyaltyPart, userId: string, brandId: string): SimCard | undefined {
  return loyalty.cards.find((c) => c.userId === userId && c.brandId === brandId);
}

/** Rewards ready to use: not redeemed, not voided, not expired. The first to expire first. */
export function readyRewardsOf(
  loyalty: LoyaltyPart,
  userId: string,
  brandId: string,
  now: number,
): SimReward[] {
  return loyalty.rewards
    .filter(
      (r) =>
        r.userId === userId &&
        r.brandId === brandId &&
        r.redeemedAt === null &&
        r.voidedAt === null &&
        msOf(r.expiresAt) > now,
    )
    .sort((a, b) => msOf(a.expiresAt) - msOf(b.expiresAt) || a.id.localeCompare(b.id));
}

/** The punches a visit gave: one for each drink, and a second one for the doubled ones. */
export const punchesOf = (visit: Pick<SimVisit, 'drinks' | 'doubled'>): number =>
  visit.drinks + (visit.doubled?.drinks ?? 0);

/** Where the punches somebody still has at a brand came from: a visit, or a friend's share. */
type Source = { visitId: string | null; shareId: string | null; held: number; collected: number };

/**
 * `collected` is how many of them went with a reward that was used or ran out. The cards fill in the
 * order the punches came, so each source lies on a stretch of the cards; it is counted from the end,
 * where the running card is.
 */
export function punchSources(
  loyalty: LoyaltyPart,
  userId: string,
  brand: BrandTerms,
  now: number,
): Source[] {
  const shares = sharesOf(loyalty).filter((s) => s.brandId === brand.id);
  const sources = [
    ...loyalty.visits
      .filter((v) => v.userId === userId && v.brandId === brand.id && v.undoneAt === null)
      .map((v) => ({
        at: msOf(v.at),
        visitId: v.id,
        shareId: null,
        held:
          v.punchesNet +
          v.rewardIds.length * brand.slots -
          shares.filter((s) => s.visitId === v.id).reduce((sum, s) => sum + s.punches, 0),
      })),
    ...shares
      .filter((s) => s.to === userId)
      .map((s) => ({
        at: msOf(s.at),
        visitId: null,
        shareId: s.id,
        held: s.punches - (s.takenBack ?? 0),
      })),
  ]
    .filter((s) => s.held > 0)
    .sort((a, b) => a.at - b.at);
  const full = loyalty.rewards.filter(
    (r) => r.userId === userId && r.brandId === brand.id && r.voidedAt === null,
  );
  let end = full.length * brand.slots + (cardOf(loyalty, userId, brand.id)?.punches ?? 0);
  const placed = [...sources].reverse().map(({ visitId, shareId, held }) => {
    const [from, to] = [end - held, end];
    end = from;
    const collected = full.reduce((sum, r, i) => {
      const gone = r.redeemedAt !== null || msOf(r.expiresAt) <= now;
      const overlap = Math.min(to, (i + 1) * brand.slots) - Math.max(from, i * brand.slots);
      return gone ? sum + Math.max(0, overlap) : sum;
    }, 0);
    return { visitId, shareId, held, collected };
  });
  return placed.reverse();
}

/** The card after so many punches leave it, and the rewards whose cards open for it, newest first. */
export function planTake(
  loyalty: LoyaltyPart,
  userId: string,
  brand: BrandTerms,
  take: number,
  now: number,
): { punches: number; opens: SimReward[] } {
  let punches = cardOf(loyalty, userId, brand.id)?.punches ?? 0;
  const opens: SimReward[] = [];
  const ready = readyRewardsOf(loyalty, userId, brand.id, now)
    .map((reward) => ({ reward, i: loyalty.rewards.indexOf(reward) }))
    .sort((a, b) => b.i - a.i);
  for (const { reward } of ready) {
    if (punches >= take) break;
    punches += brand.slots;
    opens.push(reward);
  }
  return { punches: Math.max(0, punches - take), opens };
}

export function takeFromCard(
  loyalty: LoyaltyPart,
  userId: string,
  brand: BrandTerms,
  take: number,
  now: number,
): { loyalty: LoyaltyPart; voided: string[] } {
  const { punches, opens } = planTake(loyalty, userId, brand, take, now);
  const voided = opens.map((r) => r.id);
  return {
    voided,
    loyalty: {
      ...loyalty,
      cards: loyalty.cards.map((c) =>
        c.userId === userId && c.brandId === brand.id ? { ...c, punches } : c,
      ),
      rewards: loyalty.rewards.map((r) =>
        voided.includes(r.id) ? { ...r, voidedAt: iso(now) } : r,
      ),
    },
  };
}

/**
 * Takes a visit's shared punches back from the friends, but for those in a reward the friend has
 * used: that reward stays theirs. A card that only the share started goes with it.
 */
export function takeSharesBack(
  before: LoyaltyPart,
  visitId: string,
  now: number,
): { loyalty: LoyaltyPart; back: number; kept: number } | null {
  let loyalty = before;
  let back = 0;
  let kept = 0;
  // The newest first, so that taking one back moves none of the others into another card.
  const made = sharesOf(before)
    .filter((s) => s.visitId === visitId && s.takenBack === null)
    .reverse();
  if (made.length === 0) return null;
  for (const share of made) {
    const brand = brandById(share.brandId)!;
    const own = punchSources(loyalty, share.to, brand, now).find((s) => s.shareId === share.id);
    const n = own ? own.held - own.collected : 0;
    if (n > 0) ({ loyalty } = takeFromCard(loyalty, share.to, brand, n, now));
    back += n;
    kept += share.punches - n;
    loyalty = {
      ...loyalty,
      shares: sharesOf(loyalty).map((s) => (s.id === share.id ? { ...s, takenBack: n } : s)),
    };
    const started =
      n === share.punches &&
      cardOf(loyalty, share.to, brand.id)?.punches === 0 &&
      !loyalty.visits.some((v) => v.userId === share.to && v.brandId === brand.id) &&
      !sharesOf(loyalty).some(
        (s) => s.to === share.to && s.brandId === brand.id && s.id !== share.id,
      );
    if (started) {
      loyalty = {
        ...loyalty,
        cards: loyalty.cards.filter((c) => !(c.userId === share.to && c.brandId === brand.id)),
      };
    }
  }
  return { loyalty, back, kept };
}
