// Leaderboard and challenges (page 11): the season boards, challenges, past seasons and results
// as the screens read them. Pure: each takes the view of the world.
import { clock, dayMonth, daysBetween, longDay, monthName } from '../../../lib/dates';
import {
  CITY,
  CITY_CAFES,
  challengeTemplate,
  ON_MAP,
  type ChallengeTemplate,
} from '../../invented';
import type {
  MapCafe,
  BoardPlace,
  ChallengeDetail,
  ChallengeStep,
  CountingCafe,
  PastSeasons,
  SeasonChallenges,
  SeasonPeople,
  SeasonResult,
} from '../../types';
import { countingCafeIds, stepsOf } from '../rules/challenges';
import { challengeOf, challengesFor, lastMinute } from './challenges';
import {
  boardAt,
  challengesDoneIn,
  isSeasonId,
  nameOnBoard,
  pastRecordsOf,
  resultToOpen,
  seasonFromId,
  seasonIdOf,
  seasonRecordOf,
  seasonStart,
  shiftSeason,
  type SeasonRecord,
} from '../rules/season';
import { seasonKey } from '../time';
import type { LoyaltyPart, World } from '../types';
import { cityOf, sessionAccount, type View } from './view';

const iso = (ms: number) => new Date(ms).toISOString();
const monthOfSeason = (season: string) => monthName(new Date(seasonStart(season)));

const userOf = (world: World) => world.auth.session?.userId ?? null;

// ---------------------------------------------------------------------------
// 11.1 People.
// ---------------------------------------------------------------------------

export function seasonPeopleOf({ world, now }: View): SeasonPeople {
  const season = seasonKey(CITY, now);
  const viewer = userOf(world);
  const board = boardAt(world.loyalty, season, now);
  const placeAt = (i: number): BoardPlace => {
    const t = board[i]!;
    const { name, hidden } = nameOnBoard(world.auth.accounts, t.userId, viewer);
    return { rank: i + 1, name, hidden, you: t.userId === viewer, xp: t.xp };
  };
  const top = board.slice(0, 3).map((_, i) => placeAt(i));
  const mine = viewer ? board.findIndex((t) => t.userId === viewer) : -1;

  let around: BoardPlace[] = [];
  let you: SeasonPeople['you'] = null;
  if (viewer && mine >= 0) {
    for (let i = Math.max(3, mine - 1); i <= mine + 1 && i < board.length; i++) {
      around.push(placeAt(i));
    }
    let ahead: { rank: number; xp: number } | null = null;
    for (let i = mine - 1; i >= 0; i--) {
      if (board[i]!.xp > board[mine]!.xp) {
        ahead = { rank: i + 1, xp: board[i]!.xp - board[mine]!.xp };
        break;
      }
    }
    you = { kind: 'ranked', place: placeAt(mine), ahead };
  } else if (viewer) {
    you = { kind: 'notYet', name: sessionAccount(world)?.name ?? 'You' };
  }
  if (mine >= 0 && mine < 3) around = [];
  const gap = around.length
    ? around[0]!.rank - 4
    : you?.kind === 'notYet'
      ? Math.max(0, board.length - 3)
      : 0;

  const end = lastMinute(season);
  return {
    id: seasonIdOf(season),
    city: CITY,
    month: monthOfSeason(season),
    endsAt: iso(end),
    daysLeft: Math.max(0, daysBetween(new Date(now), new Date(end))),
    top,
    gap,
    around,
    you,
    people: board.length,
  };
}

// ---------------------------------------------------------------------------
// 11.3 and 11.4 Challenges.
// ---------------------------------------------------------------------------

export function seasonChallengesOf({ world, now }: View): SeasonChallenges | null {
  const userId = userOf(world);
  if (!userId) return null;
  const season = seasonKey(CITY, now);
  const challenges = challengesFor(world, userId, now);
  return {
    id: seasonIdOf(season),
    month: monthOfSeason(season),
    challenges,
    xpEarned: challenges.reduce((sum, c) => sum + (c.completedAt ? c.xp : 0), 0),
  };
}

const cafeName = (cafeId: string) => CITY_CAFES.find((c) => c.id === cafeId);

function stepsFor(
  loyalty: LoyaltyPart,
  userId: string,
  season: string,
  template: ChallengeTemplate,
): ChallengeStep[] {
  const steps = stepsOf(loyalty, userId, season, template);
  const where = (cafeId: string, at: number, time = false) =>
    `${cafeName(cafeId)?.shortName ?? 'A café'} · ${time ? clock(new Date(at)) : dayMonth(new Date(at))}`;
  if (template.kind === 'neighbourhoods') {
    const city = season.slice(0, season.indexOf(':'));
    // The neighbourhoods not visited yet, nearest first (by their nearest café), as many as the
    // goal still needs.
    const nearest = new Map<string, number>();
    for (const c of CITY_CAFES) {
      if (c.city !== city) continue;
      const walk = c.walkMinutes ?? Number.MAX_SAFE_INTEGER;
      nearest.set(c.area, Math.min(nearest.get(c.area) ?? walk, walk));
    }
    const done = steps.map((s) => ({ label: s.key, earned: where(s.cafeId, s.at) }));
    const left = [...nearest.keys()]
      .filter((a) => !steps.some((s) => s.key === a))
      .sort((a, b) => nearest.get(a)! - nearest.get(b)! || a.localeCompare(b))
      .map((label) => ({ label, earned: null }));
    return [...done, ...left].slice(0, Math.max(template.goal, done.length));
  }
  const done = steps.map((s) =>
    template.kind === 'newCafes'
      ? {
          label: cafeName(s.cafeId)?.name ?? 'A café',
          earned: `${cafeName(s.cafeId)?.area ?? ''} · ${dayMonth(new Date(s.at))}`,
        }
      : { label: longDay(new Date(s.at)), earned: where(s.cafeId, s.at, true) },
  );
  const left = Array.from({ length: template.goal - done.length }, () => ({
    label: template.kind === 'newCafes' ? 'A café you have not visited' : 'Another morning',
    earned: null,
  }));
  return [...done, ...left];
}

export function challengeDetailOf(view: View, id: string): ChallengeDetail | null {
  const { world, now } = view;
  const userId = userOf(world);
  const template = challengeTemplate(id);
  if (!userId || !template) return null;
  const season = seasonKey(CITY, now);
  const challenge = challengeOf(world.loyalty, userId, season, template);
  const ids = new Set(countingCafeIds(world.loyalty, userId, season, template));
  const steps = stepsFor(world.loyalty, userId, season, template);
  // For neighbourhoods, the cafés of the neighbourhoods listed as not yet.
  const next =
    template.kind === 'neighbourhoods'
      ? new Set(steps.filter((s) => s.earned === null).map((s) => s.label))
      : null;
  // Nearest first: the walk from where the customer is, or from the board's spot without one.
  const walkOf = (c: MapCafe) =>
    c.walkMinutes ?? cafeName(c.id)?.walkMinutes ?? Number.MAX_SAFE_INTEGER;
  const cafes: CountingCafe[] = cityOf(view)
    .cafes.filter((c) => ids.has(c.id) && (next === null || next.has(c.area)))
    .sort((a, b) => walkOf(a) - walkOf(b) || (a.rank?.inCity ?? 999) - (b.rank?.inCity ?? 999))
    .slice(0, 3)
    .map((cafe) => ({ cafe, walkMinutes: cafe.walkMinutes, onMap: ON_MAP.has(cafe.id) }));
  return {
    challenge,
    steps,
    cafes: challenge.completedAt ? [] : cafes,
  };
}

// ---------------------------------------------------------------------------
// 11.5 Past seasons and 11.6 The season is over.
// ---------------------------------------------------------------------------

function resultFrom(world: World, record: SeasonRecord, earlier: SeasonRecord[]): SeasonResult {
  const { season } = record;
  const before = earlier.find((r) => r.season === shiftSeason(season, -1)) ?? null;
  const viewer = userOf(world);
  return {
    id: seasonIdOf(season),
    city: season.slice(0, season.indexOf(':')),
    month: monthOfSeason(season),
    startsAt: iso(seasonStart(season)),
    endsAt: iso(lastMinute(season)),
    rank: record.rank,
    xp: record.xp,
    people: record.people,
    topXp: record.top[0]?.[1] ?? record.xp,
    top: record.top.map(([name, xp], i) => ({
      rank: i + 1,
      name,
      hidden: false,
      you: viewer !== null && i + 1 === record.rank,
      xp,
    })),
    cafes: record.cafes,
    challenges: record.challenges,
    events: record.events,
    before: before ? { month: monthOfSeason(before.season), rank: before.rank } : null,
    best: earlier.length > 0 && earlier.every((r) => record.rank < r.rank),
    nextMonth: monthOfSeason(shiftSeason(season, 1)),
  };
}

export function pastSeasonsOf({ world, now }: View): PastSeasons | null {
  const userId = userOf(world);
  if (!userId) return null;
  const season = seasonKey(CITY, now);
  const records = pastRecordsOf(world, userId, CITY, now);
  const seasons = records.map((r, i) => resultFrom(world, r, records.slice(i + 1)));
  const firstXp = world.loyalty.xp
    .filter((row) => row.userId === userId && row.season >= world.loyalty.field.season)
    .map((row) => row.at)
    .sort()[0];
  return {
    seasons,
    bestRank: records.length ? Math.min(...records.map((r) => r.rank)) : null,
    challengesDone:
      records.reduce((sum, r) => sum + r.challenges, 0) +
      challengesDoneIn(world.loyalty, userId, season),
    joinedOn: world.season.joined[userId] ?? firstXp ?? null,
    current: { month: monthOfSeason(season), endsAt: iso(lastMinute(season)) },
  };
}

export function seasonResultOf({ world, now }: View, id: string): SeasonResult | null {
  const userId = userOf(world);
  if (!userId || !isSeasonId(id)) return null;
  const season = seasonFromId(CITY, id);
  const record = seasonRecordOf(world, userId, season, now);
  if (!record) return null;
  const earlier = pastRecordsOf(world, userId, CITY, now).filter((r) => r.season < season);
  return resultFrom(world, record, earlier);
}

/** The id of the result to open by itself now, once; null when there is none. */
export function resultToOpenOf({ world, now }: View): string | null {
  const userId = userOf(world);
  if (!userId || world.settings.side !== 'customer') return null;
  const ended = resultToOpen(world, userId, seasonKey(CITY, now), now);
  return ended && seasonIdOf(ended);
}
