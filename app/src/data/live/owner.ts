// The café owner's area from the server (C7): which cafés the signed-in person owns, Manage café
// (14.1, 14.2), its icon and colour (14.8, 14.9) and the perk of an event (14.3). The owner's
// reviews are in ./reviews, which puts the two together, and the event requests themselves (14.3) in
// ./eventLife. The server decides who owns a café, counts
// the week and keeps the 30 days between two looks; nothing is worked out here.
import type { CafeLook } from '../../lib/cafeIcon';
import type { TypedSupabaseClient } from '../../lib/supabase';
import type { ManageCafe, OwnedCafe, OwnerSource, WeekFigure } from '../ownerTypes';
import type { ReviewTools } from './reviews';

type WeekJson = {
  from: string;
  to: string;
  visits: WeekFigure;
  punches: WeekFigure;
  rewards: WeekFigure;
  new_cards: WeekFigure;
  days: { day: string; visits: number }[];
};
type ManageJson = {
  staff_id: string;
  first_week: boolean;
  /** Null in the first week: nobody has been scanned. */
  week: WeekJson | null;
  reviews: {
    rating: number | null;
    count: number;
    rank: { area: string; in_area: number; in_city: number } | null;
    no_reply: number;
  };
  look: CafeLook;
  punch_card: { slots: number; reward_text: string };
  staff: string[];
};
type LookJson = CafeLook & { next_change_at: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Answer = { data: unknown; error: { code?: string } | null };

/** Throws on a read error, so the screen shows it; null where the caller does not own the café. */
function readAsOwner<T>({ data, error }: Answer): T | null {
  if (error?.code === '42501') return null;
  if (error) throw error;
  return data as T | null;
}

/** The server's refusals by SQLSTATE, as the screens know them from the simulated world. */
const REFUSALS: Record<string, string> = {
  '42501': 'not_owner',
  P0002: 'not_found',
  '22023': 'no_such_look',
  '22P02': 'no_such_look',
  CF031: 'too_soon',
  CF032: 'same_look',
  CF033: 'closed',
};
/** No code from the server: the network failed, and nothing is known to have changed. */
const refused = (error: { code?: string } | null) => ({
  ok: false as const,
  reason: (error?.code && REFUSALS[error.code]) || 'not_saved',
});

/** The first week has no numbers, and its screen (14.2) shows none of these. */
const NONE: WeekFigure = { now: 0, before: 0 };
const NO_WEEK: WeekJson = {
  from: '',
  to: '',
  visits: NONE,
  punches: NONE,
  rewards: NONE,
  new_cards: NONE,
  days: [],
};

/** The event requests waiting at a café, for the Events row of 14.1; a run of events is one. */
async function waitingRequests(
  db: TypedSupabaseClient,
  cafeId: string,
): Promise<ManageCafe['requests']> {
  const waiting = readAsOwner<{ event_id: string; answer_by: string }[]>(
    await db.rpc('owner_event_requests', { p_cafe_id: cafeId }),
  );
  if (!waiting) return null;
  const [first] = [...waiting].sort((a, b) => Date.parse(a.answer_by) - Date.parse(b.answer_by));
  return {
    count: waiting.length,
    firstId: first?.event_id ?? null,
    answerBy: first?.answer_by ?? null,
  };
}

/** The accepted events of the run this one belongs to, itself included. */
async function runOf(db: TypedSupabaseClient, eventId: string): Promise<string[]> {
  const { data, error } = await db.rpc('owner_event_run', { p_event_id: eventId });
  if (error) throw error;
  return data ?? [eventId];
}

export function liveOwner({
  client,
  signedInUser,
  changed,
  cafePage,
}: ReviewTools): Omit<OwnerSource, 'reviews' | 'review' | 'reply' | 'deleteReply' | 'report'> {
  /** The client while someone is signed in, or null. */
  async function signedIn() {
    const db = client();
    return db && (await signedInUser(db)) ? db : null;
  }

  return {
    async cafes() {
      const db = await signedIn();
      return db && readAsOwner<OwnedCafe[]>(await db.rpc('owner_cafes'));
    },

    async manage(cafeId) {
      const db = await signedIn();
      if (!db || !UUID.test(cafeId)) return null;
      const [page, found, cafes, requests] = await Promise.all([
        cafePage(cafeId),
        db.rpc('owner_cafe', { p_cafe_id: cafeId }).then((r) => readAsOwner<ManageJson>(r)),
        db.rpc('owner_cafes').then((r) => readAsOwner<OwnedCafe[]>(r)),
        waitingRequests(db, cafeId),
      ]);
      if (!page || !found) return null;
      const { new_cards: newCards, ...week } = found.week ?? NO_WEEK;
      const { rating, count, rank, no_reply: noReply } = found.reviews;
      const ranked = rank && { area: rank.area, inArea: rank.in_area, inCity: rank.in_city };
      return {
        cafe: { ...page.cafe, look: found.look, rating, reviews: count, rank: ranked },
        staffId: found.staff_id,
        cafes: cafes ?? [],
        firstWeek: found.first_week,
        ...week,
        newCards,
        requests,
        reviews: { rating, count, rank: ranked, noReply },
        look: found.look,
        punchCard: found.punch_card.reward_text,
        staff: found.staff,
      };
    },

    async look(cafeId) {
      const db = await signedIn();
      if (!db || !UUID.test(cafeId)) return null;
      const [page, found] = await Promise.all([
        cafePage(cafeId),
        db.rpc('owner_look', { p_cafe_id: cafeId }).then((r) => readAsOwner<LookJson>(r)),
      ]);
      if (!page || !found) return null;
      const look: CafeLook = { building: found.building, paint: found.paint };
      return { cafe: { ...page.cafe, look }, look, nextChangeAt: found.next_change_at };
    },

    async saveLook(cafeId, { building, paint }) {
      try {
        const db = await signedIn();
        if (!db) return { ok: false, reason: 'signed_out' };
        if (!UUID.test(cafeId)) return { ok: false, reason: 'not_found' };
        const { data, error } = await db.rpc('owner_save_look', {
          p_cafe_id: cafeId,
          p_building: building,
          p_paint: paint,
        });
        // After an answer, a refusal too, every screen that is open reads again: the new look, or
        // the day it may change when another owner was first.
        if (!error || error.code) changed();
        if (error) return refused(error);
        return { ok: true, nextChangeAt: (data as LookJson).next_change_at! };
      } catch {
        return refused(null);
      }
    },

    async setEventPerk(eventId, perk, wholeRun) {
      try {
        const db = await signedIn();
        if (!db) return { ok: false, reason: 'signed_out' };
        if (!UUID.test(eventId)) return { ok: false, reason: 'not_found' };
        const events = wholeRun ? await runOf(db, eventId) : [eventId];
        const saved = await Promise.all(
          events.map((id) => db.rpc('owner_set_event_perk', { p_event_id: id, p_perk: perk })),
        );
        const failed = saved.find(({ error }) => error);
        return failed ? refused(failed.error) : { ok: true };
      } catch {
        return refused(null);
      }
    },

    async counterCafes() {
      const db = client();
      const me = db && (await signedInUser(db));
      if (!db || !me) return null;
      const { data, error } = await db
        .from('cafe_staff')
        .select('cafe_id, cafes(name)')
        .eq('user_id', me)
        .eq('role', 'owner')
        .is('removed_at', null);
      if (error) throw error;
      return data
        .map((row) => ({ id: row.cafe_id, name: row.cafes?.name ?? '' }))
        .filter((cafe) => cafe.name !== '')
        .sort((a, b) => a.name.localeCompare(b.name));
    },

    async counter(cafeId) {
      const db = client();
      const me = db && (await signedInUser(db));
      if (!db || !me || !UUID.test(cafeId)) return null;
      const [mine, phones, myPinIsSet] = await Promise.all([
        // Not owner_cafe: a café sets its counter up before it is open to customers.
        db
          .from('cafe_staff')
          .select('cafes(name)')
          .eq('user_id', me)
          .eq('cafe_id', cafeId)
          .eq('role', 'owner')
          .is('removed_at', null)
          .maybeSingle(),
        db
          .from('counter_devices')
          .select('id, created_at, last_used_at')
          .eq('cafe_id', cafeId)
          .is('revoked_at', null)
          .order('created_at', { ascending: false }),
        // Not worth losing the page for.
        db.rpc('my_owner_pin_is_set', { p_cafe_id: cafeId }).then(
          ({ data, error }) => (error || typeof data !== 'boolean' ? null : data),
          () => null,
        ),
      ]);
      if (mine.error) throw mine.error;
      if (phones.error) throw phones.error;
      const cafeName = mine.data?.cafes?.name;
      if (!cafeName) return null;
      return {
        cafeName,
        phones: phones.data.map((p) => ({
          id: p.id,
          since: p.created_at,
          lastUsedAt: p.last_used_at,
        })),
        myPinIsSet,
      };
    },

    async makeCounterCode(cafeId) {
      try {
        const db = await signedIn();
        if (!db) return { ok: false, reason: 'signed_out' };
        const { data, error } = await db.rpc('make_counter_code', { p_cafe_id: cafeId });
        if (error) return refused(error);
        const { code, expires_at: expiresAt } = data as { code: string; expires_at: string };
        return { ok: true, code, expiresAt };
      } catch {
        return refused(null);
      }
    },

    async turnOffCounter(phoneId) {
      try {
        const db = await signedIn();
        if (!db) return { ok: false, reason: 'signed_out' };
        const { error } = await db.rpc('revoke_counter_device', { p_counter_device_id: phoneId });
        // Already gone is as good as turned off.
        return error && error.code !== 'P0002' ? refused(error) : { ok: true };
      } catch {
        return refused(null);
      }
    },
  };
}
