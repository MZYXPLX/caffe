// Tickets and the door in the simulated world, for the data source.
import type { DoorSource } from '../types/door';
import { emptyDoor, TICKET_PREFIX } from '../types/door';
import { worldNow } from './counter';
import { knownEventOf } from './read/communities';
import { eventOf, personName, SCAN_FROM_MS } from './rules/communities';
import { hasTicket } from './rules/door';
import { settledWorld } from './paymentSource';
import { loadWorld } from './store';

export const simDoor: DoorSource = {
  ...emptyDoor,
  me: async () => (await loadWorld()).auth.session?.userId ?? null,
  async openTicket(eventId) {
    const world = await settledWorld();
    const now = worldNow(world);
    const me = world.auth.session?.userId;
    const event = eventOf(world.communities, eventId);
    const known = event && knownEventOf(world, event, now);
    if (!me) return { ok: false, why: 'signedOut' };
    if (!event || !known || !hasTicket(world, event, me, now))
      return { ok: false, why: 'noTicket' };
    const opensAt = new Date(Date.parse(event.startsAt) - SCAN_FROM_MS).toISOString();
    const code = `${TICKET_PREFIX}${Math.random().toString(36).slice(2)}`;
    const name = personName(world, me);
    return {
      ok: true,
      ticket: { state: 'ready', code, freshFor: 120, name, event: known, opensAt },
    };
  },
};
