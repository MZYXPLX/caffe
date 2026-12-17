// Communities and events (page 12).
import type { MapEvent } from '../../types';
import { DAY_MS, dayStart, MINUTE_MS, minutesOfDay } from '../time';
import type { World } from '../types';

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
