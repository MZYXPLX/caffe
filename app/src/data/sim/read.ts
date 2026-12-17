// The simulated world as the screens read it (D63): each function takes the world, the moment and
// where the customer stands, and returns a screen's shape. Pure, so it is tested without drawing.
// The customer is whoever is signed in on the phone (auth.session).
import { distanceMetres } from '../../lib/cafe';
import {
  awaySpot,
  BRANDS,
  cafePageIn,
  challengeCafesFor,
  challengeCountFor,
  challengeFor,
  CITY,
  CITY_CAFES,
  cityAt,
  endOfMonth,
  exploreAt,
  POSITION,
  rankedIn,
  rewardTextOf,
  searchIn,
  spotAt,
  STAFF,
  SUGGESTION,
  type BrandTerms,
  type InventedCity,
  type Moment,
} from '../invented';
import type {
  Brand,
  Cafe,
  CafePage,
  CafeSearch,
  CardVisit,
  CheckInPass,
  CheckInVisit,
  CounterInvite,
  Explore,
  Home,
  ListScope,
  MapCafe,
  MapEvent,
  Place,
  PunchCard,
  RankedCafes,
  ReadyReward,
  Wallet,
  WalletCard,
  WalletReward,
} from '../types';
import {
  brandById,
  cardOf,
  customerName,
  readyRewardsOf,
  standingOf,
  XP_PER_DRINK,
} from './rules/loyalty';
import { isOpen } from '../../lib/map/cafes';
import { pageWithReviews, withReviews } from './reviews';
import { DAY_MS, dayStart, MINUTE_MS, minutesOfDay } from './time';
import type { Location, Side, SimAccount, SimCard, SimVisit, World } from './types';

/** The world at one moment, and where the customer stands (null with location off). */
export type View = { world: World; now: number; position: Place | null };

/**
 * Where a location on the preview page puts the customer. The phone's own location is asked of
 * the phone by the source, so it reads null here.
 */
export function placeOf(location: Location): Place | null {
  switch (location.kind) {
    case 'spot':
      return POSITION;
    case 'cafe':
      return spotAt(location.cafeId);
    case 'away':
      return awaySpot();
    case 'off':
    case 'phone':
      return null;
  }
}

export function sessionAccount(world: World): SimAccount | null {
  const session = world.auth.session;
  return (session && world.auth.accounts.find((a) => a.id === session.userId)) || null;
}

const asCafe = ({ id, name, area, city, shortName, look }: Cafe): Cafe => ({
  id,
  name,
  area,
  city,
  shortName,
  look,
});

export function cafeById(cafeId: string): MapCafe | undefined {
  return CITY_CAFES.find((c) => c.id === cafeId);
}

/** A brand's cafés, the nearest first when the customer's place is known. */
function brandCafes(brand: BrandTerms, position: Place | null): MapCafe[] {
  const cafes = brand.cafeIds.flatMap((id) => cafeById(id) ?? []);
  if (!position) return cafes;
  return [...cafes].sort((a, b) => distanceMetres(position, a) - distanceMetres(position, b));
}

/** What a card's cups show: the full card while a reward waits and nothing is on the new one. */
function facePunches(slots: number, punches: number, ready: number): number {
  return ready > 0 && punches === 0 ? slots : punches;
}

/** The customer's cards, with the brand each belongs to. */
function heldCards(world: World, userId: string): { card: SimCard; brand: BrandTerms }[] {
  return world.loyalty.cards.flatMap((card) => {
    if (card.userId !== userId) return [];
    const brand = brandById(card.brandId);
    return brand ? [{ card, brand }] : [];
  });
}

/** What the world says about the customer at this moment, for the cafés to show. */
export function momentOf({ world, now, position }: View): Moment {
  const userId = world.auth.session?.userId ?? null;
  const punches = new Map<string, number>();
  if (userId) {
    for (const { card, brand } of heldCards(world, userId)) {
      const ready = readyRewardsOf(world.loyalty, userId, brand.id, now).length;
      const face = facePunches(brand.slots, card.punches, ready);
      for (const cafeId of brand.cafeIds) punches.set(cafeId, face);
    }
  }
  return {
    position,
    clock: minutesOfDay(now),
    punches,
    challenges: challengeCafesFor(userId),
    newCafes: world.catalogue.newCafes,
  };
}

export const cityOf = (view: View): InventedCity =>
  withReviews(cityAt(momentOf(view)), view.world.reviews);

/** The events the map shows: on now or still to come, from today to six days on. */
export function mapEventsOf(world: World, now: number): MapEvent[] {
  const today = dayStart(now);
  return world.catalogue.events.flatMap((event) => {
    const start = Date.parse(event.startsAt);
    const end = Date.parse(event.endsAt);
    if (end <= now) return [];
    const day = Math.round((dayStart(start) - today) / DAY_MS);
    if (day < 0 || day > 6) return [];
    const starts = minutesOfDay(start);
    return [
      {
        id: event.id,
        cafeId: event.cafeId,
        community: event.community,
        day,
        starts,
        ends: starts + Math.round((end - start) / MINUTE_MS),
        going: event.going,
        capacity: event.capacity,
      },
    ];
  });
}

export function exploreOf(view: View): Explore {
  return exploreAt(momentOf(view), mapEventsOf(view.world, view.now));
}

export const rankedOf = (view: View, scope: ListScope): RankedCafes | null =>
  rankedIn(cityOf(view), scope);

export const searchOf = (view: View, query: string): CafeSearch => searchIn(cityOf(view), query);

export function cafePageOf(view: View, id: string): CafePage | null {
  const page = cafePageIn(cityOf(view), id, new Date(view.now));
  return page && pageWithReviews(page, view.world, view.world.auth.session?.userId ?? null);
}

/** First name and initials; a new account has no name yet. */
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

function punchCardAt(cafe: MapCafe, brand: BrandTerms, card: SimCard, ready: number): PunchCard {
  return {
    cafe: asCafe(cafe),
    slots: brand.slots,
    punches: facePunches(brand.slots, card.punches, ready),
    rewardText: rewardTextOf(brand),
    joinedAt: card.joinedAt,
  };
}

/** Live visits on a person's card at a brand, in the order they were recorded. */
function cardVisits(world: World, userId: string, brandId: string): SimVisit[] {
  return world.loyalty.visits.filter(
    (v) => v.userId === userId && v.brandId === brandId && v.undoneAt === null,
  );
}

/** Everything Home shows (canvas 2 and 2b); null when nobody is signed in. */
export function homeOf(view: View): Home | null {
  const { world, now, position } = view;
  const account = sessionAccount(world);
  if (!account) return null;
  const userId = account.id;
  const city = cityOf(view);
  const walkTo = (cafeId: string) => city.cafes.find((c) => c.id === cafeId)?.walkMinutes ?? null;

  const held = heldCards(world, userId).flatMap(({ card, brand }) => {
    const ready = readyRewardsOf(world.loyalty, userId, brand.id, now);
    const visits = cardVisits(world, userId, brand.id);
    if (visits.length === 0 && ready.length === 0) return [];
    const nearest = brandCafes(brand, position)[0];
    if (!nearest) return [];
    const last = Date.parse(visits.at(-1)?.at ?? card.joinedAt);
    return [
      { card, brand, ready, nearest, last, face: punchCardAt(nearest, brand, card, ready.length) },
    ];
  });
  // Nearest first where the customer is known; otherwise the card punched last first.
  held.sort((a, b) =>
    position
      ? distanceMetres(position, a.nearest) - distanceMetres(position, b.nearest)
      : b.last - a.last,
  );

  let nearby: Home['nearby'] = null;
  if (position) {
    const closest = [...CITY_CAFES].sort(
      (a, b) => distanceMetres(position, a) - distanceMetres(position, b),
    )[0];
    if (closest) {
      const there = held.find((h) => h.brand.cafeIds.includes(closest.id));
      nearby = {
        cafe: asCafe(closest),
        distanceMetres: Math.round(distanceMetres(position, closest)),
        card: there ? punchCardAt(closest, there.brand, there.card, there.ready.length) : null,
      };
    }
  }

  const rewards: ReadyReward[] = held.flatMap(({ brand, ready, nearest }) =>
    ready.map((reward) => ({
      id: reward.id,
      cafe: asCafe(nearest),
      item: reward.item,
      walkMinutes: walkTo(nearest.id),
    })),
  );

  const going = new Set(world.catalogue.going[userId] ?? []);
  const next = world.catalogue.events
    .filter((e) => going.has(e.id) && Date.parse(e.endsAt) > now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
  const host = next ? cafeById(next.cafeId) : undefined;

  // How far off the very first reward is, until one has been earned.
  const everRewarded = world.loyalty.rewards.some(
    (r) => r.userId === userId && r.voidedAt === null,
  );
  const closestToReward = [...held].sort(
    (a, b) => a.brand.slots - a.card.punches - (b.brand.slots - b.card.punches),
  )[0];

  const today = new Date(now);
  const challenge = challengeFor(userId, today);
  return {
    customer: {
      ...nameParts(account.name),
      area: account.area,
      newNotifications: world.inbox.pushes.filter((p) => p.userId === userId && !p.readAt).length,
    },
    nearby,
    rewards,
    nextEvent:
      next && host
        ? {
            id: next.id,
            title: next.title,
            community: next.community.name,
            cafe: asCafe(host),
            startsAt: next.startsAt,
          }
        : null,
    cards: held.map((h) => h.face),
    firstReward:
      !everRewarded && closestToReward
        ? {
            cafeName: closestToReward.nearest.name,
            punchesAway: closestToReward.brand.slots - closestToReward.card.punches,
          }
        : null,
    challenge,
    challengeCount: challengeCountFor(userId),
    suggestion: challenge ? null : SUGGESTION,
    season: {
      city: CITY,
      endsAt: endOfMonth(today),
      checkedIn: world.loyalty.visits.some((v) => v.userId === userId && v.undoneAt === null),
      standing: standingOf(world.loyalty, userId, CITY, now),
    },
  };
}

/** Who recorded a visit, as the customer sees it (canvas 7b and 8b): a first name, "Bilal". */
const staffName = (staffId: string | null) =>
  STAFF.find((s) => s.id === staffId)?.name.split(' ')[0] ?? null;

function walletCardOf(view: View, brand: BrandTerms, card: SimCard): WalletCard | null {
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
  if (visits.length === 0 && rewards.length === 0) return null;
  const firstLive = visits[0]?.id;
  const history: CardVisit[] = world.loyalty.visits
    .filter((v) => v.userId === card.userId && v.brandId === brand.id)
    .map((v) => ({
      id: v.id,
      at: v.at,
      punches: v.drinks,
      by: staffName(v.staffId),
      joined: v.id === firstLive,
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
    history,
    walkMinutes: walk ?? null,
    place: { lat: nearest.lat, lon: nearest.lon },
    open: cafes.some((c) => isOpen(c, minutesOfDay(now))),
  };
}

/** Every punch card the customer holds (canvas 8a); null when nobody is signed in. */
export function walletOf(view: View): Wallet | null {
  const account = sessionAccount(view.world);
  if (!account) return null;
  const cards = heldCards(view.world, account.id).flatMap(
    ({ card, brand }) => walletCardOf(view, brand, card) ?? [],
  );
  return { cards };
}

/** The customer's card at the brand a café belongs to; null if they hold none there. */
export function walletCardAt(view: View, cafeId: string): WalletCard | null {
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
    cafe: asCafe(cafe),
    confirmedBy: staffName(visit.staffId) ?? 'the barista',
    at: visit.at,
    punches: visit.drinks,
    card: { slots: brand.slots, punchesBefore: after - visit.punchesNet },
    rewardItem: brand.rewardItem,
    xp: {
      added,
      drinksCounted: drinkXp / XP_PER_DRINK,
      seasonTotal: standing?.xp ?? added,
      ahead: hidden ? null : (standing?.ahead ?? null),
    },
  };
}

/** What a customer added at the counter sees from the invite link (canvas 1a, 1b and 1d). */
export function counterInviteOf(world: World, inviteId: string): CounterInvite | null {
  const invite = world.loyalty.invites.find((i) => i.id === inviteId);
  const visit = invite && world.loyalty.visits.find((v) => v.id === invite.visitId);
  if (!visit || visit.undoneAt) return null;
  const brand = brandById(visit.brandId);
  const cafe = cafeById(visit.cafeId);
  const card = cardOf(world.loyalty, visit.userId, visit.brandId);
  if (!brand || !cafe || !card) return null;
  return {
    id: inviteId,
    card: {
      cafe: asCafe(cafe),
      slots: brand.slots,
      punches: card.punches,
      rewardText: rewardTextOf(brand),
      joinedAt: card.joinedAt,
    },
    xpEarned: world.loyalty.xp
      .filter((row) => row.visitId === visit.id && row.source !== 'undo')
      .reduce((sum, row) => sum + row.delta, 0),
  };
}

/** What the in-app banner shows next: a message to any number, or a push or note for the phone. */
export type BannerItem = {
  kind: 'message' | 'push' | 'note';
  id: string;
  /** Who it is from or to: a WhatsApp number, "Commotion", or "Counter". */
  from: { channel: 'whatsapp' | 'sms'; to: string } | 'caffe' | 'counter';
  title: string | null;
  text: string;
  link: string | null;
};

/**
 * The oldest item not yet on the banner of the phone that is showing. The counter phone shows only
 * a sign-in code it asked for (D44): everything for a customer waits until their side is back. The
 * customer's side shows every other simulated message, since the owner holds every customer's
 * phone, and pushes only to the person signed in, as a phone shows its own.
 */
export function nextBanner(world: World, side: Side = world.settings.side): BannerItem | null {
  const userId = world.auth.session?.userId ?? null;
  const customers = side === 'customer';
  const items: (BannerItem & { at: string })[] = [
    ...world.inbox.messages
      .filter((m) => !m.bannered && m.side === side)
      .map((m) => ({
        kind: 'message' as const,
        id: m.id,
        from: { channel: m.channel, to: m.to },
        title: null,
        text: m.text,
        link: m.link,
        at: m.at,
      })),
    ...world.inbox.pushes
      .filter((p) => customers && !p.bannered && p.userId === userId)
      .map((p) => ({
        kind: 'push' as const,
        id: p.id,
        from: 'caffe' as const,
        title: p.title,
        text: p.body,
        link: p.link,
        at: p.at,
      })),
    ...world.inbox.counter
      .filter((n) => customers && !n.bannered)
      .map((n) => ({
        kind: 'note' as const,
        id: n.id,
        from: 'counter' as const,
        title: null,
        text: n.text,
        link: null,
        at: n.at,
      })),
  ];
  items.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const first = items[0];
  return first
    ? {
        kind: first.kind,
        id: first.id,
        from: first.from,
        title: first.title,
        text: first.text,
        link: first.link,
      }
    : null;
}
