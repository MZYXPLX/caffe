// Who may know of an event, and who may be at it, as the server has it
// (docs/contracts/events-access.md). Pure: it reads the world and changes nothing.
import { areaGroup } from '../../../lib/areas';
import { dayOf, endOfDay, eventBy, hasWords, namesPlace, saysTime } from '../../eventDay';
import { CITY, CITY_CAFES } from '../../invented';
import type { TextWarning } from '../../communityTypes';
import type { SimCommunityEvent, World } from '../types';
import { communityOf, isOrganiser, worksAt } from './communities';
import { shownAreaOf } from './hangouts';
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
): boolean => (event.audience === 'women' ? verifiedWoman(world, userId) : verified(world, userId));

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

/** The neighbourhood where it has enough cafés to hide one, else its group, else the city: as for hangouts. */
export function shownArea(cafeId: string): string {
  const cafe = cafeAt(cafeId);
  return cafe ? (shownAreaOf(cafe.area) ?? cafe.city) : CITY;
}

/** What in a text gives a café away: its name, or more of where it is than the area that is shown. */
export function placeWarnings(text: string, cafeId: string): TextWarning[] {
  const cafe = cafeAt(cafeId);
  if (!cafe) return [];
  const { area } = cafe;
  const shown = shownAreaOf(area);
  const where = [shown === area ? null : area, shown === null ? areaGroup(area) : null];
  return namesPlace(text, [cafe.name, cafe.shortName]) || hasWords(text, where) ? ['cafe'] : [];
}

/** Every café that a title can give away: a run has one title, and a café can be asked to take an event over. */
function cafesOf(world: World, event: SimCommunityEvent): string[] {
  const run = event.seriesId
    ? world.communities.events.filter((e) => e.seriesId === event.seriesId)
    : [];
  return [
    ...new Set([event, ...run].flatMap((e) => [e.cafeId, ...(e.change ? [e.change.cafeId] : [])])),
  ];
}

/** The title, or "An event by Margin Notes" where the title gives a café away. */
export const shownTitle = (world: World, event: SimCommunityEvent): string =>
  cafesOf(world, event).some((id) => placeWarnings(event.title, id).length > 0)
    ? eventBy(communityOf(world.communities, event.communityId)?.name ?? 'a community')
    : event.title;

export const shownDay = (event: SimCommunityEvent): string => dayOf(event.startsAt);

/**
 * Whether an event is on or still to come for this person. For somebody who may not know where it is it
 * stays until the end of its day, over or not: that it went earlier would say when it was.
 */
export function stillComing(
  world: World,
  event: SimCommunityEvent,
  userId: string | null,
  now: number,
): boolean {
  if (event.status !== 'confirmed') return false;
  const access = eventAccess(world, event, userId);
  if (access === 'none') return false;
  return now < Date.parse(access === 'full' ? event.endsAt : endOfDay(event.startsAt));
}

/** Whether an announcement, where it is about an event, says its time, or a café of the community. */
export const announcementTells = (
  world: World,
  { communityId, eventId, text }: { communityId: string; eventId: string | null; text: string },
): boolean =>
  (eventId !== null && saysTime(text)) || announcementSaysWhere(world, communityId, text);

/** Whether a text of a community names a café of one of its events. */
export function announcementSaysWhere(world: World, communityId: string, text: string): boolean {
  const { events } = world.communities;
  const cafes = events
    .filter((e) => e.communityId === communityId)
    .flatMap((e) => cafesOf(world, e));
  return [...new Set(cafes)].some((id) => placeWarnings(text, id).length > 0);
}
