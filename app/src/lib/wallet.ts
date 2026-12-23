// Punch cards and rewards as Wallet shows them (CLAUDE.md "Rewards", D48, canvas 8a to 8d). Pure,
// so the rules are tested without drawing. The server keeps the real cards and rewards (M3) and
// redeems them only from a barista's scan; nothing here uses a reward up.
import type { Brand, CardVisit, KnownCard, WalletCard, WalletReward } from '../data/types';
import { landPunches } from './checkIn';
import { clock, dayMonth, daysBetween } from './dates';

/** An unused reward expires this many days after it was earned. */
export const REWARD_LIFETIME_DAYS = 90;
/** From this many days before it expires, a reward shows when, in the caution colour. */
export const EXPIRY_NOTICE_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/** When a reward earned at this moment expires: 90 days on. */
export function rewardExpiresAt(earnedAt: Date): Date {
  return new Date(earnedAt.getTime() + REWARD_LIFETIME_DAYS * DAY_MS);
}

/** A reward stops working the moment it expires. */
export function isExpired(reward: Pick<WalletReward, 'expiresAt'>, now: Date): boolean {
  return now.getTime() >= Date.parse(reward.expiresAt);
}

/** The rewards still usable, the one that expires first at the front. */
export function readyRewards(rewards: readonly WalletReward[], now: Date): WalletReward[] {
  return rewards
    .filter((reward) => !isExpired(reward, now))
    .sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));
}

/** The card with only its usable rewards, as a screen shows it at `now`. */
export function withReadyRewards(card: WalletCard, now: Date): WalletCard {
  return { ...card, rewards: card.rewards && readyRewards(card.rewards, now) };
}

/** Whether a reward shows when it expires: from 7 days before, until it has. */
export function expiresSoon(expiresAt: Date, now: Date): boolean {
  const left = expiresAt.getTime() - now.getTime();
  return left > 0 && left <= EXPIRY_NOTICE_DAYS * DAY_MS;
}

/**
 * When a reward expires, once it is 7 days away or less: "Expires in 5 days, on 20 Dec",
 * "Expires tomorrow at 6:10 pm", "Expires today at 6:10 pm". Null before then. `lead` starts the
 * sentence, as in "Reward expires in 5 days".
 */
export function expiryNotice(expiresAt: Date, now: Date, lead = 'Expires'): string | null {
  if (!expiresSoon(expiresAt, now)) return null;
  const days = daysBetween(now, expiresAt);
  if (days === 0) return `${lead} today at ${clock(expiresAt)}`;
  if (days === 1) return `${lead} tomorrow at ${clock(expiresAt)}`;
  return `${lead} in ${days} days, on ${dayMonth(expiresAt)}`;
}

/** A chain's cafés share one card, and its rewards work at any of them (D48). */
export const isChain = (brand: Brand) => brand.cafes.length > 1;

/**
 * Where a reward is used, from the brand (D48): "Your reward is used at Grove Coffee." for a
 * single café, "Your reward works at any Lantern café." for a chain. Boards 8b and 8c say "only"
 * at one café, which a chain's card is not.
 */
export function rewardPlace(brand: Brand): string {
  return isChain(brand)
    ? `Your reward works at any ${brand.shortName} café.`
    : `Your reward is used at ${brand.cafes[0]?.name ?? brand.name}.`;
}

/** Where the brand's cafés are: "Gulberg III", "Gulberg III and Model Town", "3 cafés". */
export function brandAreas(brand: Brand): string {
  const areas = [...new Set(brand.cafes.map((cafe) => cafe.area))];
  if (areas.length <= 1) return areas[0] ?? '';
  if (areas.length === 2) return `${areas[0]} and ${areas[1]}`;
  return `${brand.cafes.length} cafés`;
}

type Faced<R> = Pick<WalletCard, 'slots' | 'punches'> & { rewards: R };
/**
 * What a card's cups show. While a reward waits and nothing is on the new card yet, the full
 * card that made it (canvas 8a, 8c); otherwise the card as it is now. In a copy whose reward may be
 * gone by now, which of the two is not known: null.
 */
export function cardFace(card: Faced<WalletReward[]>): { punches: number; full: boolean };
export function cardFace(card: Faced<WalletReward[] | null>): {
  punches: number | null;
  full: boolean;
};
export function cardFace(card: Faced<WalletReward[] | null>) {
  if (!card.rewards) return { punches: card.punches || null, full: false };
  const full = card.rewards.length > 0 && card.punches === 0;
  return { punches: full ? card.slots : card.punches, full };
}

/**
 * Wallet's order (canvas 8a): cards with a reward ready first, the one that expires first at the
 * front; then the fullest card, by its share of the slots; then the one punched most recently.
 */
export function sortCards(cards: readonly WalletCard[], now: Date): WalletCard[] {
  const keyed = cards.map((card) => {
    const ready = readyRewards(card.rewards ?? [], now);
    const last = card.history[0]?.at ?? card.joinedAt;
    return {
      card,
      // Not known yet only where one waited: the card keeps its place meanwhile.
      ready: ready.length > 0 || !card.rewards ? 1 : 0,
      expires: ready[0] ? Date.parse(ready[0].expiresAt) : Number.MAX_SAFE_INTEGER,
      share: card.punches / card.slots,
      last: Date.parse(last),
    };
  });
  keyed.sort(
    (a, b) =>
      b.ready - a.ready ||
      a.expires - b.expires ||
      b.share - a.share ||
      b.last - a.last ||
      a.card.brand.name.localeCompare(b.card.brand.name),
  );
  return keyed.map(({ card }) => card);
}

/** A visit to put on a card. */
export type Visit = {
  id: string;
  at: Date;
  drinks: number;
  by: string | null;
  cafe: CardVisit['cafe'];
  /** The visit at the counter that started the card. */
  joined?: boolean;
};

/**
 * A visit's drinks on a card (CLAUDE.md "Rewards"): one drink is one punch, each full card turns
 * into a reward that expires 90 days on, and the rest go on the new card. Rewards already waiting
 * are kept: when a customer saves a reward for later, the same order's drinks punch a new card.
 * Nothing here uses a reward up. The server does this (M3); the invented data uses it so that its
 * cards add up.
 */
export function punchCard(card: KnownCard, visit: Visit): KnownCard {
  const land = landPunches(card.punches, card.slots, visit.drinks);
  const made: WalletReward[] = Array.from({ length: land.rewards }, (_, i) => ({
    id: `${visit.id}-reward-${i + 1}`,
    item: card.rewardItem,
    earnedAt: visit.at.toISOString(),
    expiresAt: rewardExpiresAt(visit.at).toISOString(),
    cafe: visit.cafe,
  }));
  const entry: CardVisit = {
    id: visit.id,
    at: visit.at.toISOString(),
    punches: Math.max(0, Math.round(visit.drinks)),
    by: visit.by,
    joined: visit.joined ?? false,
    cafe: visit.cafe,
  };
  return {
    ...card,
    punches: land.rewards > 0 ? land.rest : land.after,
    rewards: [...card.rewards, ...made],
    history: [entry, ...card.history],
  };
}

/** The reward without its count: "standard drink" from "1 standard drink"; else "reward". */
export function rewardName(item: string): string {
  return /^1\s+(.+)$/.exec(item.trim())?.[1] ?? 'reward';
}

/** The redeem button (canvas 8c): "Redeem standard drink". */
export function redeemLabel(item: string): string {
  return `Redeem ${rewardName(item)}`;
}

/** What a card gives, on its Wallet row (canvas 8a): "6 = 1 standard drink", or the reward. */
export function cardRule(card: WalletCard): string {
  const ready = card.rewards?.length ?? 0;
  if (ready === 1) return card.rewards![0]!.item;
  if (ready > 1) return `${ready} rewards`;
  return `${card.slots} = ${card.rewardItem}`;
}

/** "4 cards · 1 reward ready." (canvas 8a). */
export function walletSummary(cards: readonly WalletCard[]): string {
  const count = cards.length;
  const ready = cards.reduce((sum, card) => sum + (card.rewards?.length ?? 0), 0);
  const held = `${count} ${count === 1 ? 'card' : 'cards'}`;
  return ready ? `${held} · ${ready} ${ready === 1 ? 'reward' : 'rewards'} ready.` : `${held}.`;
}

/** "since 3 Sep" (canvas 8b). */
export const sinceText = (joinedAt: Date) => `since ${dayMonth(joinedAt)}`;

/** "Card full today", "Card full yesterday", "Card full on 24 Oct" (canvas 8c). */
export function filledText(earnedAt: Date, now: Date): string {
  const days = daysBetween(earnedAt, now);
  if (days <= 0) return 'Card full today';
  if (days === 1) return 'Card full yesterday';
  return `Card full on ${dayMonth(earnedAt)}`;
}

const punchWord = (n: number) => (n === 1 ? 'punch' : 'punches');

/** A history row's title: "2 punches", "1 punch · joined at the counter" (canvas 8b), "3 punches · from a printed card". */
export function visitTitle(visit: CardVisit): string {
  const punches = `${visit.punches} ${punchWord(visit.punches)}`;
  if (visit.printed) return `${punches} · from a printed card`;
  return visit.joined ? `${punches} · joined at the counter` : punches;
}

/**
 * A history row's detail: "24 Oct, 8:40 am · by Bilal" (canvas 8b). On a chain's card it names
 * the café too: "12 Oct, 8:05 am · Lantern Model Town · by Usman".
 */
export function visitDetail(visit: CardVisit, brand: Brand): string {
  const at = new Date(visit.at);
  return [
    `${dayMonth(at)}, ${clock(at)}`,
    isChain(brand) ? visit.cafe.name : null,
    visit.by ? `by ${visit.by}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Under "Show this to the barista" (canvas 8d): what the scan gives and what becomes of the card.
 * "They scan it to give you your drink. Your card starts again at 0 of 6."
 */
export function redeemNote(card: KnownCard, reward: WalletReward): string {
  const gives = `They scan it to give you your ${/drink/i.test(reward.item) ? 'drink' : 'reward'}.`;
  const others = card.rewards.filter((r) => r.id !== reward.id).length;
  if (others > 0) {
    return `${gives} You keep your other ${others === 1 ? 'reward' : `${others} rewards`}.`;
  }
  if (card.punches === 0) return `${gives} Your card starts again at 0 of ${card.slots}.`;
  return `${gives} Your new card stays at ${card.punches} of ${card.slots}.`;
}

const celebrated = new Set<string>();

/**
 * True the first time in this run that a reward is shown as ready, so its success haptic plays
 * once (canvas Motion, "Reward ready"), not each time the page opens.
 */
export function firstSight(rewardId: string): boolean {
  if (celebrated.has(rewardId)) return false;
  celebrated.add(rewardId);
  return true;
}

/** A café's punch card, at its brand (canvas 8b): "/wallet/grove-coffee". */
export function cardHref(cafeId: string): string {
  return `/wallet/${encodeURIComponent(cafeId)}`;
}

/** The reward ready on a café's card (canvas 8c): "/wallet/grove-coffee/reward". */
export function rewardHref(cafeId: string): string {
  return `${cardHref(cafeId)}/reward`;
}

/** The code to redeem one reward (canvas 8d). */
export function redeemHref(cafeId: string, rewardId: string): string {
  return `/redeem?cafe=${encodeURIComponent(cafeId)}&reward=${encodeURIComponent(rewardId)}`;
}

/**
 * The line under a reward on its page (canvas 8c): "For a full card · card starts again after"
 * while the card it came from is the one showing; otherwise when its card filled.
 */
export function rewardDetail(card: KnownCard, reward: WalletReward, now: Date): string {
  if (card.rewards.length === 1 && cardFace(card).full) {
    return 'For a full card · card starts again after';
  }
  const days = daysBetween(new Date(reward.earnedAt), now);
  const when =
    days <= 0 ? 'today' : days === 1 ? 'yesterday' : `on ${dayMonth(new Date(reward.earnedAt))}`;
  return `For the card you filled ${when}`;
}
