// The people leaderboard, past seasons and the season result from the server (C4; boards 11.1, 11.5
// and 11.6), and the person's own place for Home and the punch landing. The server decides who is on
// a board and at which place; people are shown exactly as it returns them. It has no community board
// (11.2) yet.
import { daysBetween, monthName } from '../../lib/dates';
import type { TypedSupabaseClient } from '../../lib/supabase';
import type {
  BoardPlace,
  PastSeasons,
  Season,
  SeasonId,
  SeasonPeople,
  SeasonResult,
  SeasonSource,
} from '../types';

type PlaceJson = {
  rank: number;
  name: string;
  xp: number;
  you: boolean;
  /** Not sent today: hidden people are left off. With it a row says "A Commotion member". */
  hidden?: boolean;
};
type AheadJson = { rank: number; xp: number } | null;
/** `season_board`. A season is named by its month, "2026-12"; `ends_at` is the next one's start. */
export type BoardJson = {
  season: SeasonId;
  city: string;
  ends_at: string;
  people: number;
  top: PlaceJson[];
  you: { name: string; rank: number | null; xp: number; ahead: AheadJson };
  /** Up to 49 places above the person and 50 below, without the top three. */
  list: PlaceJson[];
};
/** `my_past_seasons`. */
export type PastJson = {
  best_rank: number | null;
  joined_on: string | null;
  current: { season: SeasonId; ends_at: string };
  seasons: {
    season: SeasonId;
    city: string;
    starts_at: string;
    ends_at: string;
    rank: number;
    xp: number;
    people: number;
    top_xp: number;
    top: PlaceJson[];
    cafes: number;
    events: number;
    before: { season: SeasonId; rank: number } | null;
    best: boolean;
  }[];
};
/** The person's own ledger rows for challenges, and the undo rows that may take one back. */
export type ChallengeXpRow = {
  id: number;
  source: string;
  source_id: string;
  seasons: { city: string; starts_at: string } | null;
};

/** Phase 1 is Lahore only. */
const CITY = 'Lahore';
const MINUTE_MS = 60_000;

/** "December" for "2026-12"; `after` months on. */
function monthOf(season: SeasonId, after = 0): string {
  const [year, month] = season.split('-').map(Number);
  return monthName(new Date(year!, month! - 1 + after, 1));
}

/** The season's last minute, as the screens have it: "ends 31 Dec". */
const lastMinute = (endsAt: string) => new Date(Date.parse(endsAt) - MINUTE_MS).toISOString();

const placeOf = ({ rank, name, xp, you, hidden }: PlaceJson): BoardPlace => ({
  rank,
  name,
  hidden: !you && hidden === true,
  you,
  xp,
});

/** 11.1. As the screen is built, it shows the person with the place above and the place below. */
export function seasonPeopleOf(json: BoardJson, now: Date): SeasonPeople {
  const { rank, xp, name, ahead } = json.you;
  const endsAt = lastMinute(json.ends_at);
  const around =
    rank === null || rank <= 3
      ? []
      : json.list.filter((p) => Math.abs(p.rank - rank) <= 1).map(placeOf);
  return {
    id: json.season,
    city: json.city,
    month: monthOf(json.season),
    endsAt,
    daysLeft: Math.max(0, daysBetween(now, new Date(endsAt))),
    top: json.top.map(placeOf),
    gap: around.length
      ? Math.max(0, around[0]!.rank - 4)
      : rank === null
        ? Math.max(0, json.people - 3)
        : 0,
    around,
    you:
      rank === null
        ? { kind: 'notYet', name }
        : { kind: 'ranked', place: { rank, name, hidden: false, you: true, xp }, ahead },
    people: json.people,
  };
}

/** The server has no season for the city: this month with nobody on it. */
export function noSeasonYet(now: Date): SeasonPeople {
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59);
  return {
    id: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
    city: CITY,
    month: monthName(now),
    endsAt: end.toISOString(),
    daysLeft: daysBetween(now, end),
    top: [],
    gap: 0,
    around: [],
    you: null,
    people: 0,
  };
}

/** Home's leaderboard part (7.1), or null when the board could not be read. */
export function homeSeasonOf(
  json: BoardJson | null,
  visits: readonly { undone_at: string | null }[],
): Season | null {
  if (!json) return null;
  const { rank, xp, ahead } = json.you;
  return {
    city: json.city,
    endsAt: lastMinute(json.ends_at),
    checkedIn: visits.some((v) => !v.undone_at),
    standing: rank === null ? null : { rank, xp, ahead },
  };
}

/** 11.5 and 11.6. The server's past seasons do not count challenges; the person's own XP does. */
export function pastSeasonsOf(json: PastJson, xp: readonly ChallengeXpRow[]): PastSeasons {
  const undone = new Set(xp.filter((x) => x.source === 'undo').map((x) => x.source_id));
  /** When the season of each finished challenge began. */
  const finished = xp.flatMap((x) =>
    x.source === 'challenge' && !undone.has(String(x.id)) && x.seasons?.city === CITY
      ? [Date.parse(x.seasons.starts_at)]
      : [],
  );
  return {
    seasons: json.seasons.map((s): SeasonResult => ({
      id: s.season,
      city: s.city,
      month: monthOf(s.season),
      startsAt: s.starts_at,
      endsAt: lastMinute(s.ends_at),
      rank: s.rank,
      xp: s.xp,
      people: s.people,
      topXp: s.top_xp,
      top: s.top.map(placeOf),
      cafes: s.cafes,
      challenges: finished.filter((at) => at === Date.parse(s.starts_at)).length,
      events: s.events,
      before: s.before && { month: monthOf(s.before.season), rank: s.before.rank },
      best: s.best,
      nextMonth: monthOf(s.season, 1),
    })),
    bestRank: json.best_rank,
    challengesDone: finished.length,
    joinedOn: json.joined_on,
    current: {
      month: monthOf(json.current.season),
      endsAt: lastMinute(json.current.ends_at),
    },
  };
}

/** Throws on a read error, so a screen shows its error state. */
function read<T>({ data, error }: { data: unknown; error: unknown }): T | null {
  if (error) throw error;
  return data as T | null;
}

const boardNow = async (db: TypedSupabaseClient) =>
  read<BoardJson>(await db.rpc('season_board', { p_city: CITY }));

/** What the live source already has, handed over so the two files do not import each other. */
export type LeaderboardTools = {
  client: () => TypedSupabaseClient | null;
  signedInUser: (db: TypedSupabaseClient) => Promise<string | null>;
};

export function liveLeaderboard({ client, signedInUser }: LeaderboardTools): {
  season: Pick<
    SeasonSource,
    'people' | 'pastSeasons' | 'result' | 'resultToOpen' | 'markResultShown'
  >;
  /** This season's board beside other reads: null when it could not be read, never an error. */
  forOthers: (db: TypedSupabaseClient) => Promise<BoardJson | null>;
} {
  async function signedIn(): Promise<{ db: TypedSupabaseClient; userId: string } | null> {
    const db = client();
    const userId = db && (await signedInUser(db));
    return db && userId ? { db, userId } : null;
  }

  async function pastSeasons(): Promise<PastSeasons | null> {
    const me = await signedIn();
    if (!me) return null;
    const [past, xp] = await Promise.all([
      me.db.rpc('my_past_seasons', { p_city: CITY }).then((r) => read<PastJson>(r)),
      me.db
        .from('xp_ledger')
        .select('id, source, source_id, seasons(city, starts_at)')
        .eq('user_id', me.userId)
        .in('source', ['challenge', 'undo'])
        .then((r) => read<ChallengeXpRow[]>(r)),
    ]);
    return past && pastSeasonsOf(past, xp ?? []);
  }

  return {
    season: {
      async people() {
        const me = await signedIn();
        if (!me) return null;
        const board = await boardNow(me.db);
        const now = new Date();
        return board ? seasonPeopleOf(board, now) : noSeasonYet(now);
      },
      pastSeasons,
      result: async (id) => (await pastSeasons())?.seasons.find((s) => s.id === id) ?? null,
      async resultToOpen() {
        const me = await signedIn();
        return me && read<SeasonId>(await me.db.rpc('season_result_to_open', { p_city: CITY }));
      },
      async markResultShown(id) {
        try {
          const me = await signedIn();
          await me?.db.rpc('mark_season_result_seen', { p_city: CITY, p_season: id });
        } catch {
          // Not marked: it opens once more on a later launch.
        }
      },
    },
    async forOthers(db) {
      try {
        return await boardNow(db);
      } catch {
        return null;
      }
    },
  };
}
