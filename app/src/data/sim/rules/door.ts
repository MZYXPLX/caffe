// The door of an event, simulated (docs/contracts/door.md): plain functions over the world.
import type { SimCommunityEvent, World } from '../types';
import { eventState, isOrganiser, rsvpOf } from './communities';
import { mayAttend } from './eventAccess';

/** There is a ticket to open: a place that is theirs, until the event is over. Never for a host. */
export function hasTicket(
  world: World,
  event: SimCommunityEvent,
  userId: string | null,
  now: number,
): boolean {
  return (
    userId !== null &&
    eventState(event, now) === 'confirmed' &&
    rsvpOf(world.communities, event.id, userId)?.status === 'going' &&
    !isOrganiser(world.communities, event.communityId, userId) &&
    mayAttend(world, event, userId)
  );
}
