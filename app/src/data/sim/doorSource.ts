// Tickets and the door in the simulated world, for the data source (./rules/door). While a guest is played,
// the simulated host scans a ticket that shows, where the preview page says so.
import { newRequestId } from '../../lib/friends';
import type { DoorSource, TicketAnswer } from '../types/door';
import { COUNTER_DELAY_MS, worldNow } from './counter';
import { settledWorld } from './paymentSource';
import { knownEventOf, mostVisitedView } from './read';
import { newUuid } from './rules/auth';
import { eventOf, personName } from './rules/communities';
import {
  doorCountOf,
  doorGuestsOf,
  FRESH_FOR,
  hostedBy,
  markGuest,
  marksUntil,
  openTicket,
  opensAt,
  recordOf,
  scanTicket,
} from './rules/door';
import { doorCodes } from './scans';
import { actOnWorld, currentWorld, loadWorld, watchWorld } from './store';
import type { World } from './types';

const iso = (ms: number) => new Date(ms).toISOString();
const meIn = (world: World) => world.auth.session?.userId ?? null;

/** The event and its count, for its hosts only. */
async function atDoor(eventId: string) {
  const world = await settledWorld();
  const host = meIn(world);
  const event = hostedBy(world, eventId, host);
  return event && host ? { world, host, event, now: worldNow(world) } : null;
}

/** A host scans the ticket on this phone, as their own phone would. */
export const hostScansTicket = (eventId: string): Promise<void> =>
  actOnWorld((world) => {
    const now = worldNow(world);
    const me = meIn(world);
    const event = eventOf(world.communities, eventId);
    const ticket = world.door.tickets.find(
      (t) => t.eventId === eventId && t.userId === me && t.until > now,
    );
    const host = world.communities.roles.find(
      (r) => r.communityId === event?.communityId && hostedBy(world, eventId, r.userId),
    );
    if (!ticket || !host) return { patch: null, result: undefined };
    const reading = { code: ticket.code, tryId: newRequestId() };
    const { patch } = scanTicket(world, eventId, host.userId, reading, now);
    return { patch, result: undefined };
  });

/** For a film of the ticket (e2e/motion.mjs), while that one is open: a new code, then the host's scan. */
let film: { codeAt: number; scanAt: number } | null = null;
export const filmTicket = (codeInMs: number, scanInMs: number) => {
  film = { codeAt: Date.now() + codeInMs, scanAt: Date.now() + scanInMs };
};
const freshFor = () => {
  const left = film ? Math.ceil((film.codeAt - Date.now()) / 1000) : 0;
  return left > 0 ? left : FRESH_FOR;
};

export const simDoor: DoorSource = {
  me: async () => meIn(await loadWorld()),

  async openTicket(eventId) {
    await settledWorld();
    return actOnWorld<TicketAnswer>((world) => {
      const now = worldNow(world);
      const me = meIn(world);
      const event = eventOf(world.communities, eventId);
      const known = event && knownEventOf(world, event, now);
      if (!me) return { patch: null, result: { ok: false, why: 'signedOut' } };
      const { patch, result } = openTicket(world, eventId, me, now, newUuid());
      if (!event || !known || !result.ok) {
        return { patch: null, result: result.ok ? { ok: false, why: 'noTicket' } : result };
      }
      const ticket =
        result.state === 'in'
          ? { state: 'in' as const, at: result.at, event: known }
          : {
              state: 'ready' as const,
              code: result.code,
              freshFor: freshFor(),
              name: personName(world, me),
              event: known,
              opensAt: iso(opensAt(event)),
            };
      return { patch, result: { ok: true, ticket } };
    });
  },

  async ticketState(eventId) {
    const world = await loadWorld();
    const me = meIn(world);
    const event = eventOf(world.communities, eventId);
    const record = me && event ? recordOf(world, event, me) : null;
    return { in: record !== null, at: record?.at ?? null };
  },

  watchTicket(eventId, onChange) {
    const stop = watchWorld(['communities'], onChange);
    const host = setInterval(() => {
      const settings = currentWorld()?.settings;
      if (film && Date.now() >= film.scanAt) {
        film = null;
        void hostScansTicket(eventId);
      }
      if (settings?.side === 'customer' && settings.counter.scanTicket)
        void hostScansTicket(eventId);
    }, COUNTER_DELAY_MS);
    return () => {
      stop();
      clearInterval(host);
      film = null;
    };
  },

  async door(eventId) {
    const at = await atDoor(eventId);
    const known = at && knownEventOf(at.world, at.event, at.now);
    if (!at || !known) return null;
    return {
      event: known,
      opensAt: iso(opensAt(at.event)),
      marksUntil: iso(marksUntil(at.event)),
      ...doorCountOf(at.world, at.event),
      people: doorGuestsOf(at.world, at.event, at.host, at.now),
    };
  },

  async doorCount(eventId) {
    const at = await atDoor(eventId);
    return at && doorCountOf(at.world, at.event);
  },

  async scan(eventId, reading) {
    await settledWorld();
    return actOnWorld((world) => scanTicket(world, eventId, meIn(world), reading, worldNow(world)));
  },

  mark: (eventId, key, came) =>
    actOnWorld((world) => markGuest(world, eventId, meIn(world), key, came, worldNow(world))),

  async mostVisited() {
    const world = await loadWorld();
    return mostVisitedView(world, worldNow(world));
  },

  simulatedCodes: doorCodes,
};
