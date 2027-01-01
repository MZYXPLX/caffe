// "Most visited this month" (12.24), simulated: communities by the guests who came to their events.
// A guest counts from the first 6 am in Lahore after the event ended and they were recorded, in the month of
// that morning; at a women-only event from the first Monday 6 am, so that no day shows. The number of
// events moves with them. Nothing shows until three communities have had guests this month.
import { lahore, lahoreMidnight } from '../../../lib/lahore';
import type { SimCommunityEvent, World } from '../types';
import { HOUR_MS, monthKey } from '../time';
import { isOrganiser } from './communities';

const FROM_COMMUNITIES = 3;
const msOf = (at: string) => Date.parse(at);

/** When a guest who was recorded at `at` counts. */
export function countsFrom(event: SimCommunityEvent, at: number): number {
  const both = Math.max(msOf(event.endsAt), at);
  const today = lahoreMidnight(both) + 6 * HOUR_MS;
  const morning = today > both ? 0 : 1;
  if (event.audience !== 'women') return lahoreMidnight(both, morning) + 6 * HOUR_MS;
  const day = lahore(lahoreMidnight(both, morning)).day;
  return lahoreMidnight(both, morning + ((8 - day) % 7)) + 6 * HOUR_MS;
}

/** When a guest got there, for a tie: at a women-only event the Monday, so that a tie tells no day either. */
const gotThere = (event: SimCommunityEvent, at: number) =>
  event.audience === 'women' ? countsFrom(event, at) : Math.max(msOf(event.endsAt), at);

export type Visited = { communityId: string; events: number; guests: number };

export function mostVisitedOf(world: World, now: number): Visited[] {
  const part = world.communities;
  const month = monthKey(now);
  const rows = new Map(
    (part.guestsBefore[month] ?? []).map(
      (r) => [r.communityId, { ...r, gotAt: r.reachedAt }] as const,
    ),
  );
  for (const event of part.events) {
    if (event.status !== 'confirmed' || msOf(event.startsAt) < msOf(part.startedAt)) continue;
    const came = [
      ...part.attendance
        .filter((a) => a.eventId === event.id)
        .filter((a) => !isOrganiser(part, event.communityId, a.userId))
        .map((a) => msOf(a.at)),
      ...Array.from({ length: event.others.checkedIn }, () => msOf(event.startsAt)),
    ];
    const counted = came.filter((at) => {
      const from = countsFrom(event, at);
      return from <= now && monthKey(from) === month;
    });
    if (counted.length === 0) continue;
    const row = rows.get(event.communityId) ?? { events: 0, guests: 0, reachedAt: 0, gotAt: 0 };
    rows.set(event.communityId, {
      communityId: event.communityId,
      events: row.events + 1,
      guests: row.guests + counted.length,
      reachedAt: Math.max(row.reachedAt, ...counted.map((at) => countsFrom(event, at))),
      gotAt: Math.max(row.gotAt, ...counted.map((at) => gotThere(event, at))),
    });
  }
  const list = [...rows.values()].sort(
    (a, b) =>
      b.guests - a.guests ||
      a.reachedAt - b.reachedAt ||
      a.gotAt - b.gotAt ||
      a.communityId.localeCompare(b.communityId),
  );
  return list.length < FROM_COMMUNITIES
    ? []
    : list.map(({ communityId, events, guests }) => ({ communityId, events, guests }));
}
