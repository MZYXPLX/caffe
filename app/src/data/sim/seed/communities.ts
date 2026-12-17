// Community events at the start of the world (page 12).
import { EVENT_PLANS, type EventSet } from '../../invented';
import type { SimEvent } from '../types';
import { daysBefore } from './world';

/** The week's events from a board's plan, from the world's today. */
export function eventsFrom(set: EventSet, start: number): SimEvent[] {
  return EVENT_PLANS[set].map((plan) => {
    const startsAt = daysBefore(start, -plan.day, Math.floor(plan.starts / 60), plan.starts % 60);
    const endsAt = daysBefore(start, -plan.day, Math.floor(plan.ends / 60), plan.ends % 60);
    return {
      id: plan.id,
      cafeId: plan.cafeId,
      community: plan.community,
      title: typeof plan.title === 'function' ? plan.title(new Date(startsAt)) : plan.title,
      startsAt: new Date(startsAt).toISOString(),
      endsAt: new Date(endsAt).toISOString(),
      going: plan.going,
      capacity: plan.capacity,
    };
  });
}
