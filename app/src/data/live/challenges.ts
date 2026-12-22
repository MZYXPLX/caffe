// Challenges from the server (C5): the Challenges view (11.3), one challenge (11.4), Home's
// challenge (7.1, 7.2) and the cafés that count, by my_challenges, challenge_detail and
// my_challenge_cafes. Progress, "done" and the XP paid are the server's own; nothing is counted here.
import { distanceMetres } from '../../lib/cafe';
import type { Database } from '../../lib/database.types';
import { clock, dayMonth, longDay, monthName } from '../../lib/dates';
import type { TypedSupabaseClient } from '../../lib/supabase';
import type {
  ChallengeDetail,
  ChallengeStep,
  Home,
  MapCafe,
  Place,
  SeasonChallenge,
  SeasonChallenges,
  SeasonSource,
} from '../types';
import { shortNameOf, type VisitRow } from './map';

type Functions = Database['public']['Functions'];
type CountingRow = Functions['my_challenge_cafes']['Returns'][number];
type Returned = Functions['explore_cafes']['Returns'][number];
type Unset = 'punches' | 'rating' | 'rank_in_area' | 'rank_in_city';
/** One row of explore_cafes. The generated types leave out that these columns can be null. */
export type CafeDetailRow = Omit<Returned, Unset> & { [K in Unset]: Returned[K] | null };

/** private.challenge_card: one challenge with this person's progress. */
export type ChallengeJson = {
  id: string;
  kind: 'neighbourhoods' | 'new_cafes' | 'early';
  title: string;
  short_title: string;
  xp: number;
  done: number;
  goal: number;
  unit: string;
  unit_one: string;
  completed_at: string | null;
  xp_paid: number;
  starts_at: string;
  ends_at: string;
};
export type ChallengesJson = {
  season: string;
  city: string;
  starts_at: string;
  ends_at: string;
  xp_earned: number;
  challenges: ChallengeJson[];
};
export type ChallengeDetailJson = ChallengeJson & {
  steps: {
    n: number;
    key: string;
    cafe_id: string;
    cafe_name: string;
    area: string;
    at: string;
  }[];
  cafes: { cafe_id: string; name: string; area: string; done: boolean; counts: boolean }[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CITY = 'Lahore';
const MINUTE_MS = 60_000;
const DAY = 24 * 60;
/** Lahore is five hours ahead of UTC all year. */
const LAHORE_MS = 5 * 60 * MINUTE_MS;
/** By getUTCDay, as cafes.hours names them. */
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
/** 11.4 lists the nearest three. */
const CAFES_SHOWN = 3;

const inLahore = (at: Date | string) => new Date(new Date(at).getTime() + LAHORE_MS);

export function challengeOf(c: ChallengeJson): SeasonChallenge {
  return {
    id: c.id,
    title: c.title,
    shortTitle: c.short_title,
    // Once complete, what was really paid.
    xp: c.completed_at ? c.xp_paid : c.xp,
    done: c.done,
    goal: c.goal,
    unit: c.unit,
    unitOne: c.unit_one,
    completedAt: c.completed_at,
    // The server gives the first moment after the end; the boards say "Ends 31 Dec".
    endsAt: new Date(Date.parse(c.ends_at) - MINUTE_MS).toISOString(),
  };
}

export function seasonChallengesOf(json: ChallengesJson): SeasonChallenges {
  const [year, month] = json.season.split('-').map(Number);
  return {
    id: json.season,
    month: monthName(new Date(year!, month! - 1, 1)),
    // In 11.3's order already.
    challenges: json.challenges.map(challengeOf),
    xpEarned: json.xp_earned,
  };
}

/**
 * Home's challenge: the one under way that is furthest along, and how many the season has. With
 * none under way, and on a person's first day, one to start instead (7.2).
 */
export function homeChallengeOf(
  json: ChallengesJson,
  visits: readonly Pick<VisitRow, 'created_at' | 'undone_at'>[],
): Pick<Home, 'challenge' | 'challengeCount' | 'suggestion'> {
  const days = new Set(
    visits
      .filter((v) => !v.undone_at)
      .map((v) => inLahore(v.created_at).toISOString().slice(0, 10)),
  );
  const open = json.challenges.filter((c) => !c.completed_at);
  const first = days.size > 1 ? open.find((c) => c.done > 0) : undefined;
  if (first) {
    const { id, title, xp, done, goal, unit, endsAt } = challengeOf(first);
    return {
      challenge: { id, title, xp, done, goal, unit, endsAt },
      challengeCount: json.challenges.length,
      suggestion: null,
    };
  }
  // Board 7.2 offers the one about trying cafés.
  const start = open.find((c) => c.kind === 'new_cafes') ?? open[0];
  return {
    challenge: null,
    challengeCount: 0,
    suggestion: start
      ? {
          id: start.id,
          title: start.title,
          // The board names cafés within a 10 min walk; walking times are not read here yet.
          note: `Ends ${dayMonth(new Date(challengeOf(start).endsAt))}`,
          xp: start.xp,
        }
      : null,
  };
}

/**
 * Which cafés count toward the person's active challenges, each with the short title of the first
 * challenge it counts for, in 11.3's order (the server's order). For the map's cyan (4.2, 5.12).
 */
export function challengeCafesOf(rows: readonly CountingRow[]): ReadonlyMap<string, string> {
  const cafes = new Map<string, string>();
  for (const row of rows) if (!cafes.has(row.cafe_id)) cafes.set(row.cafe_id, row.short_title);
  return cafes;
}

/** The hours a café is open on now, else its next ones, in the app's one pair of minutes. */
function hoursNow(hours: unknown, now: Date): { opens: number; closes: number } {
  const there = inLahore(now);
  const minute = there.getUTCHours() * 60 + there.getUTCMinutes();
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  // From last night, which may still be going, to the same day next week.
  for (let ahead = -1; ahead <= 7; ahead++) {
    const key = DAY_KEYS[(there.getUTCDay() + ahead + 7) % 7]!;
    const next = ((hours as Record<string, [string, string][]> | null)?.[key] ?? [])
      .map(([from, to]) => {
        const [opens, closes] = [minutes(from), minutes(to)];
        return { opens, closes: closes <= opens ? closes + DAY : closes };
      })
      .sort((a, b) => a.opens - b.opens)
      .find((r) => ahead * DAY + r.closes > minute);
    if (!next) continue;
    if (ahead * DAY + next.opens <= minute) return next;
    // Not open yet: the pair must not read as open now, by the app's rule (lib/map/cafes isOpen).
    if (ahead > 0) return { opens: next.opens, closes: next.opens };
    return minute < next.closes - DAY ? { opens: next.opens, closes: DAY } : next;
  }
  return { opens: 0, closes: 0 };
}

/** A café that counts, for its row on 11.4. */
function countingCafeOf(row: CafeDetailRow, shortTitle: string, now: Date): MapCafe {
  return {
    id: row.id,
    name: row.name,
    shortName: row.short_name,
    look: { building: row.building, paint: row.paint },
    area: row.area,
    city: row.city,
    lat: row.lat,
    lon: row.lon,
    ...hoursNow(row.hours, now),
    slots: row.slots,
    punches: row.punches,
    challenge: true,
    challengeTitle: shortTitle,
    walkMinutes: null,
    rating: row.rating,
    reviews: row.reviews,
    rank:
      row.rank_in_area !== null && row.rank_in_city !== null
        ? { area: row.area, inArea: row.rank_in_area, inCity: row.rank_in_city }
        : null,
  };
}

function stepsMade(json: ChallengeDetailJson): ChallengeStep[] {
  return json.steps.map((s) => {
    const at = new Date(s.at);
    const cafe = shortNameOf(s.cafe_name);
    switch (json.kind) {
      case 'neighbourhoods':
        return { label: s.area, earned: `${cafe} · ${dayMonth(at)}` };
      case 'new_cafes':
        return { label: s.cafe_name, earned: `${s.area} · ${dayMonth(at)}` };
      case 'early':
        return { label: longDay(at), earned: `${cafe} · ${clock(at)}` };
    }
  });
}

/**
 * 11.4: the steps made and those still to make, and the nearest cafés that count. Null for one
 * that ended unfinished, which closed with its season. `details` are the city's cafés.
 */
export function challengeDetailOf(
  json: ChallengeDetailJson,
  details: readonly CafeDetailRow[],
  position: Place | null,
  now: Date,
): ChallengeDetail | null {
  if (!json.completed_at && Date.parse(json.ends_at) <= now.getTime()) return null;
  const challenge = challengeOf(json);
  const steps = stepsMade(json);
  if (json.completed_at) return { challenge, steps, cafes: [] };

  const counts = new Set(json.cafes.filter((c) => c.counts).map((c) => c.cafe_id));
  let cafes = details.filter((c) => counts.has(c.id));
  // Nearest first; by name, as the server lists them, with location off.
  cafes.sort((a, b) =>
    position
      ? distanceMetres(position, a) - distanceMetres(position, b)
      : a.name.localeCompare(b.name),
  );
  const left = Math.max(0, json.goal - json.done);
  let todo: string[];
  if (json.kind === 'neighbourhoods') {
    // Only the neighbourhoods listed as not yet, as many as the goal still needs.
    todo = [...new Set(cafes.map((c) => c.area))].slice(0, left);
    cafes = cafes.filter((c) => todo.includes(c.area));
  } else {
    const label = json.kind === 'new_cafes' ? 'A café you have not visited' : 'Another morning';
    todo = Array.from({ length: left }, () => label);
  }
  return {
    challenge,
    steps: [...steps, ...todo.map((label) => ({ label, earned: null }))],
    cafes: cafes.slice(0, CAFES_SHOWN).map((row) => ({
      cafe: countingCafeOf(row, json.short_title, now),
      walkMinutes: null,
      // Explore holds every live café of the city.
      onMap: true,
    })),
  };
}

/** What the live source already has, handed over so the two files do not import each other. */
export type ChallengeTools = {
  client: () => TypedSupabaseClient | null;
  signedInUser: (db: TypedSupabaseClient) => Promise<string | null>;
  rows: <T>(result: { data: T[] | null; error: unknown }) => T[];
  position: () => Promise<Place | null>;
};

export function liveChallenges({ client, signedInUser, rows, position }: ChallengeTools): {
  season: Pick<SeasonSource, 'challenges' | 'challenge'>;
  /** This season's challenges for Home, or null when they could not be read. */
  forHome: (db: TypedSupabaseClient) => Promise<ChallengesJson | null>;
  /** Which café ids count toward the person's active challenges; none when signed out. */
  cafes: () => Promise<ReadonlyMap<string, string>>;
} {
  async function signedIn(): Promise<TypedSupabaseClient | null> {
    const db = client();
    return db && (await signedInUser(db)) ? db : null;
  }

  async function mine(db: TypedSupabaseClient): Promise<ChallengesJson> {
    const { data, error } = await db.rpc('my_challenges', { p_city: CITY });
    if (error) throw error;
    return data as unknown as ChallengesJson;
  }

  return {
    season: {
      async challenges() {
        const db = await signedIn();
        return db && seasonChallengesOf(await mine(db));
      },

      async challenge(id) {
        const db = await signedIn();
        if (!db || !UUID.test(id)) return null;
        const { data, error } = await db.rpc('challenge_detail', { p_challenge_id: id });
        if (error) throw error;
        const json = data as unknown as ChallengeDetailJson | null;
        if (!json) return null;
        const now = new Date();
        // Only one still under way lists cafés.
        if (json.completed_at) return challengeDetailOf(json, [], null, now);
        const [details, place] = await Promise.all([
          db.rpc('explore_cafes', { p_city: CITY }),
          position(),
        ]);
        return challengeDetailOf(json, rows<CafeDetailRow>(details), place, now);
      },
    },

    // One section of Home: a failed read leaves it out, and the cards and check-in still show.
    forHome: (db) => mine(db).catch(() => null),

    async cafes() {
      const db = await signedIn();
      return challengeCafesOf(db ? rows(await db.rpc('my_challenge_cafes', { p_city: CITY })) : []);
    },
  };
}
