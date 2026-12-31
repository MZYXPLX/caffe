// "Check in" and friends at a café, on the server (docs/contracts/check-in.md). Every rule is the
// server's: this file only words the question. Where the phone is, is not in any of them.
import { atMost } from '../../lib/atMost';
import type { TypedSupabaseClient } from '../../lib/supabase';
import type {
  CheckIn,
  CheckInRefusal,
  CheckInResult,
  CheckInSource,
  FriendAtCafe,
} from '../types/checkIn';
import { friendPhotos, tagOf } from './friendPhotos';

type DbError = { code?: string; details?: string | null; hint?: string | null };
/** As the server gives it: `answer` is the number of the last answer about friends, 0 before any. */
type CheckInJson = CheckIn & { answer?: number };

/** How long an answer about friends waits for the one before it. */
export const ANSWER_WAIT_MS = 2000;

/** By the code, and by `details` where a code has several. */
const REFUSALS: Record<string, CheckInRefusal> = {
  '42501': 'signed_out',
  CF071: 'suspended',
  P0002: 'not_found',
  '55000': 'over',
  CF187: 'hangout_on',
};
/** Null for an error that is not a refusal: it did not get there, and may be tried again. */
export function checkInRefusalOf({ code = '', details }: DbError): CheckInRefusal | null {
  if (code === 'CF220') return details === 'too_often' ? 'too_often' : 'day_limit';
  return REFUSALS[code] ?? null;
}

const checkInOf = ({ id, cafe, at, until, share, on, hangout }: CheckIn): CheckIn => ({
  id,
  cafe: { id: cafe.id, name: cafe.name, area: cafe.area },
  at,
  until,
  share,
  on,
  hangout: hangout ? { id: hangout.id, title: hangout.title, waiting: hangout.waiting } : null,
});

export function liveCheckIn({
  client,
  signedInUser,
  checkInChanged,
  nowChanged,
  cafesChanged,
}: {
  client: () => TypedSupabaseClient | null;
  signedInUser: (db: TypedSupabaseClient) => Promise<string | null>;
  /** The screens that show where the person is read again, and whether they may review the café. */
  checkInChanged: () => void;
  /** The same, and the hangouts: leaving a café ends the one that is on there. */
  nowChanged: () => void;
  /** The café is gone: the map and the page read again. */
  cafesChanged: () => void;
}): CheckInSource {
  const photosFor = friendPhotos();
  // The answers about friends are counted, for each check-in. The server leaves one alone that comes
  // after a newer one, so a "yes" that hung cannot undo the "no" tapped since.
  const answers = new Map<string, number>();
  let taps = 0;
  let before: Promise<unknown> = Promise.resolve();

  function heard(json: CheckInJson): CheckIn {
    answers.set(json.id, Math.max(answers.get(json.id) ?? 0, json.answer ?? 0));
    return checkInOf(json);
  }

  async function signedIn(): Promise<TypedSupabaseClient | null> {
    const db = client();
    return db && (await signedInUser(db)) ? db : null;
  }

  async function write(
    run: (db: TypedSupabaseClient) => PromiseLike<{ data: unknown; error: DbError | null }>,
    refused: (reason: CheckInRefusal) => void,
    written: () => void = checkInChanged,
  ): Promise<CheckInResult> {
    const db = await signedIn();
    if (!db) return { ok: false, reason: 'signed_out' };
    const { data, error } = await run(db);
    if (error) {
      const reason = checkInRefusalOf(error);
      if (!reason) throw error;
      refused(reason);
      const hangoutId = (reason === 'hangout_on' && error.hint) || null;
      return { ok: false, reason, ...(hangoutId ? { hangoutId } : {}) };
    }
    written();
    return { ok: true, checkIn: heard(data as CheckInJson) };
  }

  function answer(id: string, on: boolean): Promise<CheckInResult> {
    const number = (answers.get(id) ?? 0) + 1;
    answers.set(id, number);
    return write(
      (db) => db.rpc('share_check_in', { p_id: id, p_share: on, p_answer: number }),
      // It ended meanwhile, or another phone checked in elsewhere: what shows is old.
      (reason) => (reason === 'over' || reason === 'not_found') && checkInChanged(),
    );
  }

  /** One after the other. One that hangs holds the next up for a moment only: it may be the "no". */
  async function answerInTurn(id: string, on: boolean): Promise<CheckInResult> {
    const tap = ++taps;
    const last = before;
    const mine = (async () => {
      await atMost(last, ANSWER_WAIT_MS);
      const result = await answer(id, on);
      // Another phone had answered since this one looked, so this "no" counted as an old one: once more,
      // now with a number after that, unless the person has tapped something else here.
      const ignored = !on && result.ok && result.checkIn.share && tap === taps;
      return ignored ? answer(id, on) : result;
    })();
    before = mine;
    return mine;
  }

  return {
    async mine() {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('my_check_in');
      if (error) throw error;
      return data ? heard(data as CheckInJson) : null;
    },
    checkIn: (cafeId, id, how) =>
      write(
        (db) =>
          db.rpc('check_in', {
            p_cafe_id: cafeId,
            p_id: id,
            p_end_hangout: how?.endHangout ?? false,
          }),
        (reason) => {
          if (reason === 'not_found') cafesChanged();
          // Started on another phone: this one did not know of it.
          if (reason === 'hangout_on') nowChanged();
        },
        nowChanged,
      ),
    share: answerInTurn,
    async leave(id) {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('leave_cafe', { p_id: id });
      if (error) throw error;
      nowChanged();
      return data ? heard(data as CheckInJson) : null;
    },
    async friends() {
      const db = await signedIn();
      if (!db) return null;
      const { data, error } = await db.rpc('friends_at_cafes');
      if (error) throw error;
      const { friends } = data as { friends: FriendAtCafe[] };
      const photoOf = await photosFor(
        db,
        friends.map((f) => f.person),
      );
      return friends.map(({ person, cafe, until }) => ({
        person: tagOf(person, photoOf),
        cafe: { id: cafe.id, name: cafe.name, area: cafe.area },
        until,
      }));
    },
  };
}
