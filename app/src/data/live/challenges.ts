// Challenges from the server (C5): the Challenges view (11.3), one challenge (11.4), Home's
// challenge (7.1, 7.2) and the cafés that count, by my_challenges, challenge_detail and
// my_challenge_cafes. Progress, "done" and the XP paid are the server's own; nothing is counted here.
import { distanceMetres } from '../../lib/cafe';
import { nearestAreas, nearestNeeded } from '../../lib/challengeCafes';
import type { Database } from '../../lib/database.types';
import { clock, dayMonth, longDay, monthName } from '../../lib/dates';
import { mapOrder } from '../../lib/map/cafes';
import type { TypedSupabaseClient } from '../../lib/supabase';
import type { DataSource } from '../source';
import type {
  ChallengeDetail,
  ChallengeStep,
  Explore,
  Home,
  MapCafe,
  SeasonChallenge,
  SeasonChallenges,
  SeasonSource,
} from '../types';
import { shortNameOf, type VisitRow } from './map';

type Functions = Database['public']['Functions'];
type CountingRow = Functions['my_challenge_cafes']['Returns'][number];
/** Every café of the city, and where the person is; null with location off. */
type City = Pick<Explore, 'cafes' | 'position'>;
/** The cafés that count toward the person's open challenges, and which of those are by neighbourhood. */
export type Counting = { rows: readonly CountingRow[]; byArea: ReadonlySet<string> };
const NONE: Counting = { rows: [], byArea: new Set() };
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
/** Lahore is five hours ahead of UTC all year. */
const LAHORE_MS = 5 * 60 * MINUTE_MS;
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
          // The board names two cafés within a 10 min walk; Home does not read which cafés count.
          note: `Ends ${dayMonth(new Date(challengeOf(start).endsAt))}`,
          xp: start.xp,
        }
      : null,
  };
}

/** Nearest first; with location off the best ranked first, as the map stands them (5.9). */
function nearestFirst({ cafes, position }: City): MapCafe[] {
  if (position) {
    return [...cafes].sort((a, b) => distanceMetres(position, a) - distanceMetres(position, b));
  }
  // By name first, the server's own order, so that two cafés with no rank fall the same everywhere.
  const named = [...cafes].sort((a, b) => a.name.localeCompare(b.name));
  return mapOrder({ cafes: named, position: null });
}

/**
 * The map's cyan (4.2, 5.12, D107): for each open challenge the nearest cafés still needed, each
 * with the short title of the first challenge that needs it, in 11.3's order (the server's order).
 */
export function neededCafesOf({ rows, byArea }: Counting, city: City): ReadonlyMap<string, string> {
  const needed = new Map<string, string>();
  const order = nearestFirst(city);
  for (const id of new Set(rows.map((row) => row.challenge_id))) {
    const own = rows.filter((row) => row.challenge_id === id);
    const counts = new Set(own.map((row) => row.cafe_id));
    const { short_title, steps_left } = own[0]!;
    const cafes = order.filter((cafe) => counts.has(cafe.id));
    for (const cafe of nearestNeeded(cafes, steps_left, byArea.has(id))) {
      if (!needed.has(cafe.id)) needed.set(cafe.id, short_title);
    }
  }
  return needed;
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
 * 11.4: the steps made and those still to make, and the nearest cafés still needed, which are cyan
 * on the map too. Null for one that ended unfinished, which closed with its season.
 */
export function challengeDetailOf(
  json: ChallengeDetailJson,
  city: City,
  now: Date,
): ChallengeDetail | null {
  if (!json.completed_at && Date.parse(json.ends_at) <= now.getTime()) return null;
  const challenge = challengeOf(json);
  const steps = stepsMade(json);
  if (json.completed_at) return { challenge, steps, cafes: [] };

  const counts = new Set(json.cafes.filter((c) => c.counts).map((c) => c.cafe_id));
  const cafes = nearestFirst(city).filter((c) => counts.has(c.id));
  const left = Math.max(0, json.goal - json.done);
  const byArea = json.kind === 'neighbourhoods';
  let todo: string[];
  if (byArea) {
    // Only the neighbourhoods listed as not yet, as many as the goal still needs.
    todo = nearestAreas(cafes, left);
  } else {
    const label = json.kind === 'new_cafes' ? 'A café you have not visited' : 'Another morning';
    todo = Array.from({ length: left }, () => label);
  }
  return {
    challenge,
    steps: [...steps, ...todo.map((label) => ({ label, earned: null }))],
    cafes: nearestNeeded(cafes, left, byArea)
      .slice(0, CAFES_SHOWN)
      .map((cafe) => ({
        cafe: { ...cafe, challenge: true, challengeTitle: json.short_title },
        walkMinutes: cafe.walkMinutes,
        // Explore holds every live café of the city.
        onMap: true,
      })),
  };
}

type CafeReads = Pick<DataSource, 'explore' | 'rankedCafes' | 'searchCafes' | 'cafePage'>;

/**
 * The café reads with the nearest cafés still needed marked, for the cyan cup sign, ring and diamond
 * (4.2, 5.12, D107). The challenges are asked for beside the cafés. A failed read leaves the cyan
 * out, and the cafés still show. Where the person holds a card pink wins, by the map's own rule
 * (`hutTone`).
 *
 * "Nearest" is of the whole city, so a read of some cafés uses the city as last read, and reads it
 * beside its own only when nothing has yet.
 */
export function withChallenges<T extends CafeReads>(
  source: T,
  counting: () => Promise<Counting>,
): T {
  let lastCity: City | null = null;
  async function wholeCity(): Promise<City> {
    lastCity ??= await source.explore().catch(() => null);
    return lastCity ?? { cafes: [], position: null };
  }
  const asked = () => counting().catch(() => NONE);

  function marker(counts: Counting, city: City): (cafe: MapCafe) => MapCafe {
    const titles = neededCafesOf(counts, city);
    return (cafe) => {
      const title = titles.get(cafe.id);
      return title === undefined ? cafe : { ...cafe, challenge: true, challengeTitle: title };
    };
  }

  const reads: CafeReads = {
    async explore() {
      const [found, counts] = await Promise.all([source.explore(), asked()]);
      if (!found) return null;
      lastCity = found;
      return { ...found, cafes: found.cafes.map(marker(counts, found)) };
    },
    async rankedCafes(scope) {
      const [found, counts, city] = await Promise.all([
        source.rankedCafes(scope),
        asked(),
        // The city's own list is the whole city already.
        scope.kind === 'city' ? null : wholeCity(),
      ]);
      if (!found) return null;
      const { cafes } = city ?? found;
      const mark = marker(counts, { cafes, position: found.position });
      return { ...found, cafes: found.cafes.map(mark) };
    },
    async searchCafes(query) {
      const [found, counts, city] = await Promise.all([
        source.searchCafes(query),
        asked(),
        wholeCity(),
      ]);
      if (!found) return null;
      const mark = marker(counts, city);
      return {
        ...found,
        inArea: found.inArea && { ...found.inArea, cafes: found.inArea.cafes.map(mark) },
        named: found.named.map(mark),
      };
    },
    async cafePage(id) {
      if (!UUID.test(id)) return source.cafePage(id);
      const [page, counts, city] = await Promise.all([source.cafePage(id), asked(), wholeCity()]);
      if (!page) return null;
      const mark = marker(counts, { cafes: city.cafes, position: page.position });
      return { ...page, cafe: mark(page.cafe) };
    },
  };
  return { ...source, ...reads };
}

/** What the live source already has, handed over so the two files do not import each other. */
export type ChallengeTools = {
  client: () => TypedSupabaseClient | null;
  signedInUser: (db: TypedSupabaseClient) => Promise<string | null>;
  rows: <T>(result: { data: T[] | null; error: unknown }) => T[];
  /** Every café of the city with its rank, and where the person is. */
  city: DataSource['explore'];
};

export function liveChallenges({ client, signedInUser, rows, city }: ChallengeTools): {
  season: Pick<SeasonSource, 'challenges' | 'challenge'>;
  /** This season's challenges for Home, or null when they could not be read. */
  forHome: (db: TypedSupabaseClient) => Promise<ChallengesJson | null>;
  /** The cafés that count toward the person's open challenges; none when signed out. */
  counting: () => Promise<Counting>;
} {
  /**
   * The kind of each challenge read so far, which never changes. The server's list of cafés leaves
   * it out; Home reads the challenges as the app opens, so it is known here without a request.
   */
  const kinds = new Map<string, ChallengeJson['kind']>();
  let reading: Promise<ChallengesJson> | null = null;

  async function signedIn(): Promise<TypedSupabaseClient | null> {
    const db = client();
    return db && (await signedInUser(db)) ? db : null;
  }

  async function read(db: TypedSupabaseClient): Promise<ChallengesJson> {
    const { data, error } = await db.rpc('my_challenges', { p_city: CITY });
    if (error) throw error;
    const json = data as unknown as ChallengesJson;
    for (const c of json.challenges) kinds.set(c.id, c.kind);
    return json;
  }

  function mine(db: TypedSupabaseClient): Promise<ChallengesJson> {
    const own = read(db).finally(() => {
      if (reading === own) reading = null;
    });
    reading = own;
    return own;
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
        kinds.set(json.id, json.kind);
        // Only one still under way lists cafés.
        const found = json.completed_at ? null : await city();
        return challengeDetailOf(json, found ?? { cafes: [], position: null }, new Date());
      },
    },

    // One section of Home: a failed read leaves it out, and the cards and check-in still show.
    forHome: (db) => mine(db).catch(() => null),

    async counting() {
      const db = await signedIn();
      if (!db) return NONE;
      const found = rows(await db.rpc('my_challenge_cafes', { p_city: CITY }));
      const ids = [...new Set(found.map((row) => row.challenge_id))];
      // Not known only when Home has not read them: then its read under way, or one of our own.
      // Should that fail, the nearest cafés are marked without their neighbours.
      if (ids.some((id) => !kinds.has(id))) await (reading ?? mine(db)).catch(() => null);
      return {
        rows: found,
        byArea: new Set(ids.filter((id) => kinds.get(id) === 'neighbourhoods')),
      };
    },
  };
}
