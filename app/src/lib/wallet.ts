// Punch cards and rewards as the wallet shows them (docs/LAUNCH-FLOWS.md, flow 19; 10.1 to 10.7). Pure,
// so the rules are tested without drawing. The server keeps the real cards and rewards and
// redeems them only from a barista's scan; nothing here uses a reward up.
import type {
  Brand,
  CardVisit,
  KnownCard,
  MapCafe,
  Place,
  WalletCard,
  WalletReward,
} from '../data/types';
import { distanceMetres, hoursStatus, isHere, walkMinutesTo } from './cafe';
import { landPunches } from './checkIn';
import { clock, dayMonth, daysBetween, monthName } from './dates';
import { homeRewards } from './homeFirst';
import { lahore } from './lahore';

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

/** Where a chain's reward is used (D48): "It works at any Lantern café." Null for a single café. */
export const worksAt = (brand: Brand): string | null =>
  isChain(brand) ? `It works at any ${brand.shortName} café.` : null;

/** The second of the café's rules (10.3): "Punches can only be redeemed at Grove." */
export const redeemedAt = (brand: Brand): string =>
  isChain(brand)
    ? `Punches can be redeemed at any ${brand.shortName} café.`
    : `Punches can only be redeemed at ${brand.shortName}.`;

/** What is waiting, and where: "1 free drink at Lantern". */
export const rewardTitle = (reward: Pick<WalletReward, 'item'>, brand: Brand): string =>
  `${reward.item} at ${brand.name}`;

/**
 * Until when a reward is kept (10.4, 10.7): "Keep it until 26 January", and at the end
 * "Keep it until tomorrow, 6:10 pm". From 7 days before, the screens say it in amber (`expiresSoon`).
 */
export function keepText(expiresAt: Date, now: Date): string {
  const until =
    daysBetween(now, expiresAt) > 1
      ? `${lahore(expiresAt).date} ${monthName(expiresAt)}`
      : dayAndClock(expiresAt, now);
  return `Keep it until ${until}`;
}

/** "today, 8:40 am", "tomorrow, 8:40 am", "yesterday, 8:40 am"; else "28 Oct, 8:40 am". */
export function dayAndClock(at: Date, now: Date): string {
  const days = daysBetween(now, at);
  const day = { [-1]: 'yesterday', 0: 'today', 1: 'tomorrow' }[days] ?? dayMonth(at);
  return `${day}, ${clock(at)}`;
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

/** The visit that punched a card last; when it was started, for a card nothing is on. */
const lastPunched = (card: WalletCard): number =>
  Date.parse(card.history.find((visit) => !visit.undone)?.at ?? card.joinedAt);

/**
 * The order of the cards (10.1): the fewest punches left to a reward first, then the one punched last. A card
 * at 0 comes after those with punches, whatever its number of cups.
 */
export function sortCards<C extends WalletCard>(cards: readonly C[]): C[] {
  return [...cards].sort(
    (a, b) =>
      Number(b.punches > 0) - Number(a.punches > 0) ||
      a.slots - a.punches - (b.slots - b.punches) ||
      lastPunched(b) - lastPunched(a) ||
      a.brand.name.localeCompare(b.brand.name),
  );
}

/** Where the person is, as this phone knows it: the server is never told. */
export type Whereabouts = {
  /** Null with location off. */
  position: Place | null;
  /** The position is of now, not from a kept copy: only then can it say "You're here". */
  fresh: boolean;
  /** The café they are checked in at. */
  checkedInAt: string | null;
  /** The cafés the phone knows, from the map's own read. */
  cafes: readonly MapCafe[];
  /** Minutes after midnight, now. */
  clock: number;
};

export const NOWHERE: Whereabouts = {
  position: null,
  fresh: false,
  checkedInAt: null,
  cafes: [],
  clock: 0,
};

/** A card with its brand's cafés nearest first. */
export type PlacedCard = WalletCard & {
  /** At one of its cafés: checked in there, or the phone within 150 m of it. */
  here: boolean;
};

/**
 * How far a card's brand is, worked out on the phone: its nearest café first, the one they are checked in at
 * before that. A café the map does not know keeps its place behind the others, and what the card said of it.
 */
export function placeCard(card: WalletCard, where: Whereabouts): PlacedCard {
  const { position, checkedInAt } = where;
  const known = card.brand.cafes.map((cafe) => {
    const place = where.cafes.find((one) => one.id === cafe.id) ?? null;
    return {
      cafe,
      place,
      metres: position && place ? distanceMetres(position, place) : Infinity,
      checkedIn: cafe.id === checkedInAt,
    };
  });
  known.sort(
    (a, b) =>
      Number(b.checkedIn) - Number(a.checkedIn) ||
      (a.metres === b.metres ? 0 : a.metres - b.metres),
  );
  const nearest = known[0];
  const seen = known.flatMap((one) => one.place ?? []);
  const place = nearest?.place ?? null;
  return {
    ...card,
    brand: { ...card.brand, cafes: known.map((one) => one.cafe) },
    here:
      known.some((one) => one.checkedIn) ||
      Boolean(position && where.fresh && seen.some((one) => isHere(position, one))),
    walkMinutes: position && place ? walkMinutesTo(position, place) : card.walkMinutes,
    place: place ? { lat: place.lat, lon: place.lon } : card.place,
    open: seen.some((one) => hoursStatus(one, where.clock) !== 'closed')
      ? true
      : // One the map does not know may be open.
        seen.length === known.length && seen.length > 0
        ? false
        : card.open,
  };
}

/**
 * A card once the server cannot be reached: what it said before is a kept copy too, so its rewards are saved ones.
 * `old`: the screen says how old it is (../data/useData, `asOf`).
 */
export const asSaved = (card: WalletCard, old: boolean): WalletCard =>
  old && !card.savedRewards ? { ...card, savedRewards: card.rewards ?? [] } : card;

/** A reward that waits, as the wallet's rows and pages show it. */
export type WaitingReward = {
  card: PlacedCard;
  reward: WalletReward;
  /** From a kept copy: whether it still waits is not known. */
  saved: boolean;
};

/** A card's rewards, the one that ends first at the front; those of a kept copy while it is all there is. */
export function waitingOn(card: PlacedCard, now: Date): WaitingReward[] {
  const saved = card.savedRewards !== undefined;
  return readyRewards(card.savedRewards ?? card.rewards ?? [], now).map((reward) => ({
    card,
    reward,
    saved,
  }));
}

/**
 * The order of the rewards: the one at the café they are at, then the nearest, then those with no known walk
 * in the order they end. Home orders its own the same way (lib/homeFirst), so that is what does it here.
 */
export function waitingRewards(
  cards: readonly PlacedCard[],
  where: Whereabouts,
  now: Date,
): WaitingReward[] {
  const { checkedInAt, position } = where;
  const byEnd = cards
    .flatMap((card) => waitingOn(card, now))
    .sort((a, b) => Date.parse(a.reward.expiresAt) - Date.parse(b.reward.expiresAt));
  const byId = new Map(byEnd.map((one) => [one.reward.id, one]));
  const ordered = homeRewards(
    byEnd.map(({ card, reward }) => ({
      id: reward.id,
      cafe: card.brand.cafes[0]!,
      place: card.place,
      item: reward.item,
      walkMinutes: null,
    })),
    position,
    checkedInAt,
  );
  return ordered.map(({ id }) => byId.get(id)!);
}

/**
 * The reward a code is for: of the same thing at the same café, the one that ends first is used first,
 * whichever of them was tapped.
 */
export function usedFirst(rewards: readonly WalletReward[], tapped: WalletReward): WalletReward {
  const same = rewards.filter((one) => one.item === tapped.item);
  return same.reduce(
    (first, one) => (Date.parse(one.expiresAt) < Date.parse(first.expiresAt) ? one : first),
    tapped,
  );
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

/** The reward without its count: "free drink" from "1 free drink"; else "reward". */
export function rewardName(item: string): string {
  return /^1\s+(.+)$/.exec(item.trim())?.[1] ?? 'reward';
}

/** The button that opens the reward's code, in the café's own words: "Get my free drink", "Get my reward". */
export const getLabel = (item: string): string => `Get my ${rewardName(item)}`;

/** The same with an article, in a sentence: "a free drink", "an iced tea", "a reward". */
export function aReward(item: string): string {
  const name = rewardName(item);
  return `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
}

/** What a full card gives, on its row (10.1): "6 = 1 free drink". */
export const cardRule = (card: Pick<WalletCard, 'slots' | 'rewardItem'>): string =>
  `${card.slots} = ${card.rewardItem}`;

/** What a full card gives, from the card in the café's own words: "1 free drink" of "6 punches = 1 free drink". */
export const itemOf = (rewardText: string | null | undefined): string =>
  /=\s*(.+?)\.?\s*$/.exec(rewardText ?? '')?.[1] ?? '';

/** "since 3 Sep" (10.3). */
export const sinceText = (joinedAt: Date) => `since ${dayMonth(joinedAt)}`;

const punchWord = (n: number) => (n === 1 ? 'punch' : 'punches');

/** A history row's title: "2 punches", "1 punch · joined at the counter" (10.3). */
export function visitTitle(visit: CardVisit): string {
  const punches = `${visit.punches} ${punchWord(visit.punches)}`;
  return visit.joined ? `${punches} · joined at the counter` : punches;
}

/**
 * A history row's detail: "24 Oct, 8:40 am · by Bilal" (10.3). On a chain's card it names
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

/** A café's punch card, at its brand (10.3): "/wallet/grove-coffee". */
export function cardHref(cafeId: string): string {
  return `/wallet/${encodeURIComponent(cafeId)}`;
}

/** A reward that waits at a café (10.4), the one tapped: "/wallet/grove-coffee/reward?reward=r1". */
export function rewardHref(cafeId: string, rewardId?: string): string {
  const which = rewardId ? `?reward=${encodeURIComponent(rewardId)}` : '';
  return `${cardHref(cafeId)}/reward${which}`;
}

/** The code to redeem one reward (canvas 8d). */
export function redeemHref(cafeId: string, rewardId: string): string {
  return `/redeem?cafe=${encodeURIComponent(cafeId)}&reward=${encodeURIComponent(rewardId)}`;
}
