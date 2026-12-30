// The community and event reads and writes of the simulated world (pages 12, 13 and 17, 9.4 and
// 11.2), for the data source. Every write is one change to the world: the communities part and the
// pushes it sends together, or nothing.
import type { CommunitiesSource } from '../communityTypes';
import { worldNow } from './counter';
import {
  communitiesTabOf,
  communityBoardOf,
  communityPageOf,
  communitySettingsOf,
  eventCheckInOf,
  eventPageOf,
  eventRequestOf,
  eventRequestsAt,
  joinRequestsOf,
  managedNeedsOf,
  marksOf,
  organiserViewOf,
  placeOf,
  inviteMarkOf,
  reportTargetOf,
  type View,
} from './read';
import {
  announce,
  answerEvent,
  answerNameAsk,
  answerRequest,
  cancelEvent,
  cancelRsvp,
  changeEvent,
  deleteAnnouncement,
  editPage,
  eventOf,
  follow,
  join,
  joinFromInvite,
  leave,
  personName,
  reportCommunity,
  rsvp,
  setAlerts,
  setShowName,
  rsvpOf,
  walkIn,
  welcomeShown,
  type Act,
} from './rules/communities';
import { requestFor, sendRequest, withdrawRequest } from './rules/communityRequests';
import { settledWorld } from './paymentSource';
import { attendRefusal, placeWarnings } from './rules/eventAccess';
import { holdRefusal, withPayments } from './rules/payments';
import { post, tellNewEvent } from './rules/posting';
import { isVerified } from './rules/verification';
import { actOnWorld, loadWorld } from './store';
import type { World } from './types';

async function view(): Promise<View> {
  const world = await settledWorld();
  return { world, now: worldNow(world), position: placeOf(world.place.location) };
}

const signedOut = { ok: false as const, reason: 'signed_out' };

/** Runs a rule as the signed-in person, and keeps what it changed. */
function act<T>(rule: (world: World, userId: string, now: number) => Act<T>) {
  return actOnWorld((world) => {
    const userId = world.auth.session?.userId;
    if (!userId) return { patch: null, result: signedOut };
    const now = worldNow(world);
    const { part, inbox, result } = rule(world, userId, now);
    return { patch: result.ok ? withNews(world, part, inbox, now) : null, result };
  });
}

/** What a change means for payments, and who hears of an event that is live only now. */
function withNews(
  world: World,
  part: World['communities'],
  inbox: World['inbox'] | undefined,
  now: number,
): Partial<World> {
  const patch = withPayments(world, { communities: part, inbox }, now);
  const live = patch.communities.events.find(
    (e) => e.status === 'confirmed' && eventOf(world.communities, e.id)?.status === 'requested',
  );
  return live ? { ...patch, inbox: tellNewEvent({ ...world, ...patch }, live.id, now) } : patch;
}

/** The answer of a rule that did not run. */
const refused = (world: World, reason: string): Act<never> => ({
  part: world.communities,
  result: { ok: false, reason },
});

/** An organiser's tools that say where an event is need a verified organiser. */
const asVerified = <T>(rule: (world: World, userId: string, now: number) => Act<T>) =>
  act<T>((world, userId, now) =>
    isVerified(world.verification, userId) ? rule(world, userId, now) : refused(world, 'verify'),
  );

/** A place at an event: only for a person who may be there (./rules/eventAccess). */
const atEvent = <T>(eventId: string, rule: (world: World, userId: string, now: number) => Act<T>) =>
  act<T>((world, userId, now) => {
    const event = eventOf(world.communities, eventId);
    const no = attendRefusal(world, event, userId) ?? holdRefusal(world, event, userId);
    return no ? refused(world, no) : rule(world, userId, now);
  });

/** At an event with a price the place just taken is held (./rules/payments). */
async function heldNow(eventId: string): Promise<boolean> {
  const { auth, communities } = await loadWorld();
  const me = auth.session?.userId;
  return me !== undefined && rsvpOf(communities, eventId, me)?.status === 'held';
}

export const simCommunities: CommunitiesSource = {
  invented: true,
  eventLife: true,
  tab: async () => {
    const v = await view();
    return communitiesTabOf(v);
  },
  community: async (id) => communityPageOf(await view(), id),
  event: async (id) => eventPageOf(await view(), id),
  settings: async (id) => communitySettingsOf(await view(), id),
  reportTarget: async (kind, id) => reportTargetOf(await loadWorld(), kind, id),
  marks: async () => marksOf(await loadWorld()),
  invite: async (code) => inviteMarkOf(await loadWorld(), code),
  board: async () => communityBoardOf(await view()),
  eventCheckIn: async (visitId) => {
    const world = await loadWorld();
    return eventCheckInOf(world, visitId, worldNow(world));
  },

  join: (id) => act((w, u, now) => join(w.communities, id, u, now)),
  follow: (id) => act((w, u, now) => follow(w.communities, id, u, now)),
  leave: (id) => act((w, u) => leave(w.communities, id, u)),
  setAlerts: (id, alerts) => act((w, u) => setAlerts(w.communities, id, u, alerts)),
  setShowName: (show) =>
    act((w, u) => ({ part: setShowName(w.communities, u, show), result: { ok: true } })),
  answerNameAsk: (show) =>
    act((w, u) => ({ part: answerNameAsk(w.communities, u, show), result: { ok: true } })),
  rsvp: async (eventId) => {
    const done = await atEvent(eventId, (w, u, now) => rsvp(w.communities, eventId, u, now));
    return done.ok && (await heldNow(eventId)) ? { ...done, status: 'held' } : done;
  },
  walkIn: async (eventId) => {
    const done = await atEvent(eventId, (w, u, now) =>
      walkIn(w.communities, w.inbox, eventId, u, personName(w, u).split(' ')[0]!, now),
    );
    return done.ok ? { ok: true, held: await heldNow(eventId) } : done;
  },
  cancelRsvp: (eventId) => act((w, u, now) => cancelRsvp(w.communities, w.inbox, eventId, u, now)),
  report: (target, reason, note) =>
    act((w, u, now) =>
      reportTargetOf(w, target.kind, target.id)
        ? reportCommunity(w.communities, u, target, reason, note, now)
        : refused(w, 'not_found'),
    ),
  welcomeShown: async (id) => {
    await act((w, u) => ({ part: welcomeShown(w.communities, id, u), result: { ok: true } }));
  },
  joinFromInvite: (code) => act((w, u, now) => joinFromInvite(w.communities, code, u, now)),

  communityRequest: async () => {
    const { auth, communities } = await loadWorld();
    return auth.session ? requestFor(communities, auth.session.userId) : null;
  },
  sendCommunityRequest: (input) => act((w, u, now) => sendRequest(w.communities, input, u, now)),
  withdrawCommunityRequest: () => act((w, u) => withdrawRequest(w.communities, u)),

  managedNeeds: async (ids) => managedNeedsOf(await view(), ids),
  organiser: async (id) => organiserViewOf(await view(), id),
  joinRequests: async (eventId) => {
    const world = await loadWorld();
    return joinRequestsOf(world, eventId, worldNow(world));
  },
  textWarnings: async (communityId, text, { cafeId, eventId } = {}) => {
    const { communities } = await loadWorld();
    const about = eventId ? eventOf(communities, eventId) : undefined;
    const cafes = [cafeId, about?.cafeId, about?.change?.cafeId];
    // An announcement about no event in particular is read against all of the community's.
    if (!cafeId && !about) {
      cafes.push(
        ...communities.events.filter((e) => e.communityId === communityId).map((e) => e.cafeId),
      );
    }
    return [...new Set(cafes.flatMap((id) => (id ? placeWarnings(text, id) : [])))];
  },
  post: (input) =>
    actOnWorld((world) => {
      const userId = world.auth.session?.userId;
      return userId
        ? post(world, input, userId, worldNow(world))
        : { patch: null, result: signedOut };
    }),
  // Places and walk-ins say nothing of where it is.
  change: (eventId, input) =>
    (input.description ?? input.cafeId ?? input.startsAt ?? input.endsAt) === undefined
      ? act((w, u, now) => changeEvent(w.communities, w.inbox, eventId, input, u, now))
      : asVerified((w, u, now) => changeEvent(w.communities, w.inbox, eventId, input, u, now)),
  cancelEvent: (eventId, reason, scope) =>
    act((w, u, now) => cancelEvent(w.communities, w.inbox, eventId, u, reason, scope, now)),
  answerJoin: (eventId, userId, answer) =>
    act((w, u, now) => answerRequest(w.communities, w.inbox, eventId, userId, answer, u, now)),
  announce: (id, text, eventId) =>
    act((w, u, now) => announce(w.communities, w.inbox, id, text, eventId, u, now)),
  deleteAnnouncement: (id) => act((w, u, now) => deleteAnnouncement(w.communities, id, u, now)),
  editPage: (id, input) => act((w, u) => editPage(w.communities, id, input, u)),

  requests: async (cafeId) => {
    const world = await loadWorld();
    return eventRequestsAt(world, cafeId, worldNow(world));
  },
  request: async (eventId) => {
    const world = await loadWorld();
    return eventRequestOf(world, eventId, worldNow(world));
  },
  // Answered with an owner's PIN on the counter phone or from their own phone: no customer
  // session is needed, the staff id says who.
  answerEvent: (eventId, answer, staffId) =>
    actOnWorld((world) => {
      const now = worldNow(world);
      const { part, inbox, result } = answerEvent(
        world.communities,
        world.inbox,
        eventId,
        answer,
        staffId,
        now,
      );
      return { patch: result.ok ? withNews(world, part, inbox, now) : null, result };
    }),
};
