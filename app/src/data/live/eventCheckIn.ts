// What the barista's scan at an event gave the person (9.4): the event, its XP and the punches of the
// café's perk. One request, made only when a visit has just landed on the check-in screen.
import type { TypedSupabaseClient } from '../../lib/supabase';
import type { CommunitiesSource } from '../communityTypes';
import type { eventCardOf } from './communities';
import { CAFE_COLUMNS } from './map';

type Me = { db: TypedSupabaseClient; userId: string };

/** `cardOf` is handed over so that ./communities and this file do not import each other. */
export function liveEventCheckIn(
  signedIn: () => Promise<Me | null>,
  cardOf: typeof eventCardOf,
): CommunitiesSource['eventCheckIn'] {
  return async (visitId) => {
    const me = await signedIn();
    if (!me) return null;
    const { data, error } = await me.db
      .from('event_attendance')
      .select(
        `events!inner(id, community_id, cafe_id, title, description, starts_at, ends_at, capacity, status, going_count, places_left, perk, audience, event_rsvps(user_id, status), communities!inner(id, name, kind, community_roles(user_id)), cafes!inner(${CAFE_COLUMNS})), visits!inner(punch_ledger(delta, reason), xp_ledger(delta, source))`,
      )
      .eq('visit_id', visitId)
      .maybeSingle();
    if (error) throw error;
    // An ordinary visit.
    if (!data) return null;
    const { events: event, visits: visit } = data;
    const sum = (rows: { delta: number }[]) => rows.reduce((total, row) => total + row.delta, 0);
    const going = event.event_rsvps.some((r) => r.user_id === me.userId && r.status === 'going');
    const xp = sum(visit.xp_ledger.filter((x) => x.source === 'event'));
    const organiser = event.communities.community_roles.some((r) => r.user_id === me.userId);
    const card = cardOf(
      event,
      event.communities,
      event.cafes,
      { status: going ? 'going' : 'none' },
      new Date(),
    );
    return {
      event: card,
      xp,
      // The host café's staff are never checked in, so no XP is an organiser's or the day's third.
      noXp: xp > 0 ? null : organiser ? 'organiser' : 'daily_limit',
      walkIn: !going,
      bonusPunches: sum(visit.punch_ledger.filter((p) => p.reason === 'event_perk')),
      perk: card.perk,
    };
  };
}
