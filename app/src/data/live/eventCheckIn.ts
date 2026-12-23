// What the barista's scan at an event gave the person (9.4): the event, its XP and the punches of the
// café's perk. One request, made only when a visit has just landed on the check-in screen.
import type { TypedSupabaseClient } from '../../lib/supabase';
import type { CommunitiesSource } from '../communityTypes';
import { eventCardOf, type EventJson } from './eventLife';

type Me = { db: TypedSupabaseClient; userId: string };
/** event_check_in. */
type CheckInJson = {
  event: EventJson;
  xp: number;
  organiser: boolean;
  walk_in: boolean;
  bonus_punches: number;
};

export function liveEventCheckIn(
  signedIn: () => Promise<Me | null>,
): CommunitiesSource['eventCheckIn'] {
  return async (visitId) => {
    const me = await signedIn();
    if (!me) return null;
    const { data, error } = await me.db.rpc('event_check_in', { p_visit_id: visitId });
    if (error) throw error;
    // An ordinary visit.
    const found = data as CheckInJson | null;
    if (!found) return null;
    const card = eventCardOf(found.event, new Date());
    return {
      event: card,
      xp: found.xp,
      // The host café's staff are never checked in, so no XP is an organiser's or the day's third.
      noXp: found.xp > 0 ? null : found.organiser ? 'organiser' : 'daily_limit',
      walkIn: found.walk_in,
      bonusPunches: found.bonus_punches,
      perk: card.perk,
    };
  };
}
