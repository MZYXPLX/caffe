// Who may know of an event, and who may be at it, as the server has it
// (docs/contracts/events-access.md). Pure: it reads the world and changes nothing.
import { dayOf, namesPlace } from '../../eventDay';
import { CITY, CITY_CAFES } from '../../invented';
import type { TextWarning } from '../../communityTypes';
import type { SimCommunityEvent, World } from '../types';
import { communityOf, isOrganiser, worksAt } from './communities';
import { isVerified, verificationOf } from './verification';

/**
 * full: everything. locked: there is such an event, on a day, in a neighbourhood. none: as if there
 * were no such event.
 */
export type EventAccess = 'full' | 'locked' | 'none';

const verified = (world: World, userId: string | null) =>
  userId !== null && isVerified(world.verification, userId);

const verifiedWoman = (world: World, userId: string | null) =>
  verified(world, userId) && verificationOf(world.verification, userId!).saysWoman === true;

export function eventAccess(
  world: World,
  event: Pick<SimCommunityEvent, 'cafeId' | 'communityId' | 'audience'>,
  userId: string | null,
): EventAccess {
  if (userId !== null && worksAt(event.cafeId, userId)) return 'full';
  if (userId !== null && isOrganiser(world.communities, event.communityId, userId)) {
    return verified(world, userId) ? 'full' : 'locked';
  }
  if (event.audience === 'women') return verifiedWoman(world, userId) ? 'full' : 'none';
  return verified(world, userId) ? 'full' : 'locked';
}

/** To have a place and to be counted. No exception for the organisers or the café's staff. */
export const mayAttend = (
  world: World,
  event: Pick<SimCommunityEvent, 'audience'>,
  userId: string | null,
): boolean =>
  event.audience === 'women' ? verifiedWoman(world, userId) : verified(world, userId);

/** Why a place is refused, before the rules of the event itself; null when it is not. */
export function attendRefusal(
  world: World,
  event: SimCommunityEvent | undefined,
  userId: string,
): 'not_found' | 'verify' | null {
  if (!event || eventAccess(world, event, userId) === 'none') return 'not_found';
  if (mayAttend(world, event, userId)) return null;
  return verified(world, userId) ? 'not_found' : 'verify';
}

const cafeAt = (cafeId: string) => CITY_CAFES.find((c) => c.id === cafeId);

/** The neighbourhood, or the city where the neighbourhood has fewer than two partner cafés. */
export function shownArea(cafeId: string): string {
  const cafe = cafeAt(cafeId);
  if (!cafe) return CITY;
  const near = CITY_CAFES.filter((c) => c.area === cafe.area && c.city === cafe.city);
  return near.length > 1 ? cafe.area : cafe.city;
}

/** What in a text gives a café away. */
export function placeWarnings(text: string, cafeId: string): TextWarning[] {
  const cafe = cafeAt(cafeId);
  return cafe && namesPlace(text, [cafe.name, cafe.shortName]) ? ['cafe'] : [];
}

export const shownTitle = (world: World, event: SimCommunityEvent): string =>
  placeWarnings(event.title, event.cafeId).length > 0
    ? (communityOf(world.communities, event.communityId)?.name ?? event.title)
    : event.title;

export const shownDay = (event: SimCommunityEvent): string => dayOf(event.startsAt);

/** Whether an announcement names a café of one of the community's events. */
export function announcementSaysWhere(world: World, communityId: string, text: string): boolean {
  const { events } = world.communities;
  const cafes = new Set(events.filter((e) => e.communityId === communityId).map((e) => e.cafeId));
  return [...cafes].some((id) => placeWarnings(text, id).length > 0);
}
