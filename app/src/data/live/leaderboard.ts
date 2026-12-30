// The people leaderboard, past seasons and the season result from the server (C4; boards 11.1, 11.5
// and 11.6), and the person's own place for Home and the punch landing. The server decides who is on
// a board and at which place; people are shown exactly as it returns them. The community board (11.2)
// is read in ./communityNews and put in the screen's words here.
import { daysBetween, monthName } from '../../lib/dates';
import { LEADERBOARD_SHOWN } from '../../lib/leaderboardShown';
import { initials } from '../../lib/staffCopy';
import type { TypedSupabaseClient } from '../../lib/supabase';
import type {
  BoardPlace,
  CommunityBoard,
  PastSeasons,
  Season,
  SeasonId,
  SeasonPeople,
  SeasonResult,
  SeasonSource,
} from '../types';

type PlaceJson = {
  rank: number;
  /** Not sent for someone who hides from boards (D108). */
  name?: string;
  xp: number;
  you: boolean;
  /** Hides from boards, and is not you: a place and XP, and nothing that says who. */
  hidden?: boolean;
};
type AheadJson = { rank: number; xp: number } | null;
/** `season_board`. A season is named by its month, "2026-12". */
export type BoardJson = {
  season: SeasonId;
  city: string;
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
  current: { season: SeasonId };
  seasons: {
    season: SeasonId;
    city: string;
    starts_at: string;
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

/** `community_board`: only communities somebody was scanned at an event of. */
export type CommunityBoardJson = {
  season: SeasonId;
  rows: {
    rank: number;
    community: { id: string; name: string; kind: string };
    events: number;
    /** Null when none of its cafés is left. */
    cafes: string[] | null;
    attended: number;
    yours: boolean;
  }[];
};

/** Phase 1 is Lahore only. */
export const CITY = 'Lahore';

/**
 * The first moment of a season's month, or of one `after` months on, in the phone's own time, as the
 * screens write dates. Pakistan's midnight would read "31 to 30 Nov" on a phone further west.
 */
function startOf(season: SeasonId, after = 0): Date {
  const [year, month] = season.split('-').map(Number);
  return new Date(year!, month! - 1 + after, 1);
}

/** "December" for "2026-12"; `after` months on. */
const monthOf = (season: SeasonId, after = 0) => monthName(startOf(season, after));

/** The season's last minute: "ends 31 Dec". */
function lastMinute(season: SeasonId): string {
  const end = startOf(season, 1);
  end.setMinutes(-1);
  return end.toISOString();
}

const placeOf = ({ rank, name, xp, you, hidden }: PlaceJson): BoardPlace => ({
  rank,
  name: name ?? 'A Commotion member',
  hidden: !you && hidden === true,
  you,
  xp,
});

/** 11.1, of this month or a past one. The list is the server's, as it is (D99). */
export function seasonPeopleOf(json: BoardJson, now: Date): SeasonPeople {
  const { rank, xp, name, ahead } = json.you;
  const endsAt = lastMinute(json.season);
  const over = Date.parse(endsAt) < now.getTime();
  return {
    id: json.season,
    city: json.city,
    month: monthOf(json.season),
    endsAt,
    daysLeft: Math.max(0, daysBetween(now, new Date(endsAt))),
    top: json.top.map(placeOf),
    list: json.list.map(placeOf),
    you:
      rank !== null
        ? { kind: 'ranked', place: { rank, name, hidden: false, you: true, xp }, ahead }
        : over
          ? null
          : { kind: 'notYet', name },
    people: json.people,
  };
}

const seasonAt = (now: Date): SeasonId =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

/** 11.2. A city with no such season is that month with nobody on it. */
export function communityBoardOf(
  json: CommunityBoardJson | null,
  season: SeasonId | undefined,
  now: Date,
): CommunityBoard {
  return {
    season: monthOf(json?.season ?? season ?? seasonAt(now)),
    rows: (json?.rows ?? []).map((row) => ({
      ...row,
      community: { ...row.community, initials: initials(row.community.name) },
      cafes: row.cafes ?? [],
    })),
  };
}

/** The server has no such season for the city: that month with nobody on it. */
export function noSeasonYet(now: Date, id: SeasonId = seasonAt(now)): SeasonPeople {
  const endsAt = lastMinute(id);
  return {
    id,
    city: CITY,
    month: monthOf(id),
    endsAt,
    daysLeft: Math.max(0, daysBetween(now, new Date(endsAt))),
    top: [],
    list: [],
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
    endsAt: lastMinute(json.season),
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
      startsAt: startOf(s.season).toISOString(),
      endsAt: lastMinute(s.season),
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
      endsAt: lastMinute(json.current.season),
    },
  };
}

/** Throws on a read error, so a screen shows its error state. */
function read<T>({ data, error }: { data: unknown; error: unknown }): T | null {
  if (error) throw error;
  return data as T | null;
}

const boardOf = async (db: TypedSupabaseClient, season?: SeasonId) =>
  read<BoardJson>(
    await db.rpc('season_board', { p_city: CITY, ...(season ? { p_season: season } : {}) }),
  );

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
      async people(season) {
        const me = await signedIn();
        if (!me) return null;
        const board = await boardOf(me.db, season);
        const now = new Date();
        return board ? seasonPeopleOf(board, now) : noSeasonYet(now, season);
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
      // Hidden, and closed on the server too (docs/contracts/people.md).
      if (!LEADERBOARD_SHOWN) return null;
      try {
        return await boardOf(db);
      } catch {
        return null;
      }
    },
  };
}
