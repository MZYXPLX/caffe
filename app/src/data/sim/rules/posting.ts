// Posting an event with its price as one change to the world, and what the community's people hear when
// an event of theirs is live (docs/contracts/posting-events.md). ./communities knows the event alone.
import type { CommunityResult, PostInput, Posted } from '../../communityTypes';
import { clock, shortDay } from '../../../lib/dates';
import { CITY_CAFES } from '../../invented';
import type { CommunitiesPart, InboxPart, World } from '../types';
import { communityOf, eventOf, isOrganiser, postEvent } from './communities';
import { eventAccess, shownArea, shownTitle } from './eventAccess';
import { sendPush } from './inbox';
import { setPrice } from './payments';
import { isVerified } from './verification';

/**
 * An event became live: its members and followers with event alerts hear of it, as far as each may know
 * of it. A run is one notice, about its first event. The hosts know already.
 */
export function tellNewEvent(world: World, eventId: string, now: number): InboxPart {
  const { communities: part } = world;
  const event = eventOf(part, eventId);
  const community = event && communityOf(part, event.communityId);
  if (!event || !community) return world.inbox;
  const starts = new Date(event.startsAt);
  const area = CITY_CAFES.find((c) => c.id === event.cafeId)?.area ?? '';
  return part.memberships
    .filter((m) => m.communityId === community.id && m.alerts.events)
    .filter((m) => !isOrganiser(part, community.id, m.userId))
    .reduce((inbox, { userId }) => {
      const access = eventAccess(world, event, userId);
      if (access === 'none') return inbox;
      const body =
        access === 'full'
          ? `${event.title}, ${shortDay(starts)}, ${clock(starts)}, in ${area}.`
          : `${shownTitle(world, event)}, ${shortDay(starts)}, in ${shownArea(event.cafeId)}.`;
      const link = `/communities/event/${event.id}`;
      const title = `${community.name} has a new event`;
      return sendPush(inbox, { userId, kind: 'community', title, body, link }, now);
    }, world.inbox);
}

type Change = {
  patch: Partial<World> | null;
  result: CommunityResult<Posted>;
};
const no = (reason: string): Change => ({ patch: null, result: { ok: false, reason } });

/** The whole form or nothing: a price that is refused leaves no event behind, and nobody is told. */
export function post(world: World, input: PostInput, userId: string, now: number): Change {
  if (!isOrganiser(world.communities, input.communityId, userId)) return no('not_organiser');
  if (!isVerified(world.verification, userId)) return no('verify');
  const { part, result } = postEvent(world.communities, input, userId, now);
  // Refused, or the same form again: it is there, and everybody was told the first time.
  if (!result.ok || part === world.communities) return { patch: null, result };
  const [first] = result.eventIds;
  let patch: { communities: CommunitiesPart } & Partial<World> = { communities: part };
  if (input.price) {
    const priced = setPrice({ ...world, ...patch }, first!, userId, input.price, true, now);
    if (!priced.result.ok) return { patch: null, result: priced.result };
    patch = { ...patch, ...priced.patch };
  }
  if (result.live) patch.inbox = tellNewEvent({ ...world, ...patch }, first!, now);
  return { patch, result };
}
