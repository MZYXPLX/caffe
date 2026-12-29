// What every page's reading shares: the view, the customer, the moment and the cards held.
import { distanceMetres } from '../../../lib/cafe';
import {
  awaySpot,
  CITY_CAFES,
  cityAt,
  POSITION,
  rewardTextOf,
  spotAt,
  type BrandTerms,
  type InventedCity,
  type Moment,
} from '../../invented';
import type { Cafe, KnownPunchCard, MapCafe, Place } from '../../types';
import { brandById, readyRewardsOf } from '../rules/loyalty';
import { withReviews } from '../reviews';
import { minutesOfDay } from '../time';
import { challengeCafesOf } from './challenges';
import type { Location, SimAccount, SimCard, SimVisit, World } from '../types';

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

export const asCafe = ({ id, name, area, city, shortName, look }: Cafe): Cafe => ({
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
export function brandCafes(brand: BrandTerms, position: Place | null): MapCafe[] {
  const cafes = brand.cafeIds.flatMap((id) => cafeById(id) ?? []);
  if (!position) return cafes;
  return [...cafes].sort((a, b) => distanceMetres(position, a) - distanceMetres(position, b));
}

/** What a card's cups show: the full card while a reward waits and nothing is on the new one. */
function facePunches(slots: number, punches: number, ready: number): number {
  return ready > 0 && punches === 0 ? slots : punches;
}

/** The customer's cards, with the brand each belongs to. */
export function heldCards(world: World, userId: string): { card: SimCard; brand: BrandTerms }[] {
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
  const moment: Moment = {
    position,
    clock: minutesOfDay(now),
    punches,
    challenges: new Map(),
    newCafes: world.catalogue.newCafes,
    only: world.catalogue.only,
    wholeCity: world.catalogue.wholeCity,
  };
  // The nearest or best ranked of the whole city, so the cafés come first and the marks after.
  const city = withReviews(cityAt(moment), world.reviews);
  return { ...moment, challenges: challengeCafesOf(world, userId, now, city) };
}

export const cityOf = (view: View): InventedCity =>
  withReviews(cityAt(momentOf(view)), view.world.reviews);

export function punchCardAt(
  cafe: MapCafe,
  brand: BrandTerms,
  card: SimCard,
  ready: number,
): KnownPunchCard {
  return {
    cafe: asCafe(cafe),
    slots: brand.slots,
    punches: facePunches(brand.slots, card.punches, ready),
    rewardText: rewardTextOf(brand),
    joinedAt: card.joinedAt,
  };
}

/** Live visits on a person's card at a brand, in the order they were recorded. */
export function cardVisits(world: World, userId: string, brandId: string): SimVisit[] {
  return world.loyalty.visits.filter(
    (v) => v.userId === userId && v.brandId === brandId && v.undoneAt === null,
  );
}
