// Seasons (page 11), simulated. A season is one calendar month in one city, "Lahore:2026-12", and
// XP starts again at 0 with each. Totals come from the XP ledger (seasonBoard in loyalty.ts):
// the most XP first, and on a tie whoever reached it first. A finished season's result is worked
// out from the ledger too, except for seasons from before the world began, which are history.
import { CHALLENGES, fieldHidden, fieldName, isFieldPerson } from '../../invented';
import type { LoyaltyPart, SeasonHistory, SeasonPart, SimAccount, World } from '../types';
import { paidRow, seasonVisitsOf } from './challenges';
import { seasonBoard, type SeasonTotal } from './loyalty';
import { seasonKey } from '../time';

/** What others see for a person who hides from public boards (board 11.1, Caffe as Commotion). */
export const HIDDEN_NAME = 'A Commotion member';

const two = (n: number) => String(n).padStart(2, '0');

/** "Lahore:2026-12" is the city Lahore, month 2026-12. */
export const cityOfSeason = (season: string) => season.slice(0, season.indexOf(':'));
/** A season's id in routes: "2026-12". */
export const seasonIdOf = (season: string) => season.slice(season.indexOf(':') + 1);
export const seasonFromId = (city: string, id: string) => `${city}:${id}`;

function monthOf(season: string): [number, number] {
  const [year, month] = seasonIdOf(season).split('-').map(Number) as [number, number];
  return [year, month - 1];
}

/** The first moment of a season. */
export function seasonStart(season: string): number {
  const [year, month] = monthOf(season);
  return new Date(year, month, 1).getTime();
}

/** The first moment after a season: midnight starting the next month. */
export function seasonEnd(season: string): number {
  const [year, month] = monthOf(season);
  return new Date(year, month + 1, 1).getTime();
}

/** The season so many months on (or back, with a negative `by`). */
export function shiftSeason(season: string, by: number): string {
  const [year, month] = monthOf(season);
  const d = new Date(year, month + by, 1);
  return `${cityOfSeason(season)}:${d.getFullYear()}-${two(d.getMonth() + 1)}`;
}

/** A valid season id: "2026-12". */
export const isSeasonId = (id: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(id);

/** The board of a season as it stands at `asOf`; a finished season as it ended. */
export function boardAt(loyalty: LoyaltyPart, season: string, asOf: number): SeasonTotal[] {
  return seasonBoard(loyalty, season, Math.min(asOf, seasonEnd(season) - 1));
}

/**
 * How a person on a board is named to `viewer`. Someone who hides from public boards is "A
 * Commotion member" to everyone else, and still themselves to themselves.
 */
export function nameOnBoard(
  accounts: readonly SimAccount[],
  userId: string,
  viewer: string | null,
): { name: string; hidden: boolean } {
  if (isFieldPerson(userId)) {
    return fieldHidden(userId)
      ? { name: HIDDEN_NAME, hidden: true }
      : { name: fieldName(userId), hidden: false };
  }
  const account = accounts.find((a) => a.id === userId);
  const name = account?.name ?? HIDDEN_NAME;
  if (account?.hiddenFromBoards && userId !== viewer) return { name: HIDDEN_NAME, hidden: true };
  return { name, hidden: false };
}

/** A person's finished season: their place, XP and what they did. */
export type SeasonRecord = SeasonHistory;

/** Challenges a person completed in a season: each paid once. */
export function challengesDoneIn(loyalty: LoyaltyPart, userId: string, season: string): number {
  return CHALLENGES.filter((c) => paidRow(loyalty, userId, season, c.id)).length;
}

/**
 * Events attended in a season: the person's attendances from barista scans (N7), with or without
 * XP, so an organiser's own events count too. An undone visit takes its attendance with it.
 */
export function eventsIn(world: World, userId: string, season: string): number {
  const city = cityOfSeason(season);
  return world.communities.attendance.filter(
    (a) => a.userId === userId && seasonKey(city, Date.parse(a.at)) === season,
  ).length;
}

/** The world's first season: the one its field was seeded for. */
export const firstSeasonOf = (world: World) => world.loyalty.field.season;

/**
 * A person's result for a finished season, from history before the world began or from the
 * ledger; null when they earned no XP in it, or it has not finished by `now`.
 */
export function seasonRecordOf(
  world: World,
  userId: string,
  season: string,
  now: number,
): SeasonRecord | null {
  if (seasonEnd(season) > now) return null;
  const first = firstSeasonOf(world);
  if (!first || season < first) {
    return world.season.history.find((h) => h.season === season && h.userId === userId) ?? null;
  }
  const { loyalty, auth } = world;
  const board = boardAt(loyalty, season, now);
  const index = board.findIndex((t) => t.userId === userId);
  if (index < 0) return null;
  return {
    season,
    userId,
    rank: index + 1,
    xp: board[index]!.xp,
    people: board.length,
    // The top three as everyone saw them: a hidden person is hidden here too, unless it is you.
    top: board
      .slice(0, 3)
      .map((t) => [nameOnBoard(auth.accounts, t.userId, userId).name, t.xp] as [string, number]),
    cafes: new Set(seasonVisitsOf(loyalty, userId, season).map((v) => v.cafeId)).size,
    challenges: challengesDoneIn(loyalty, userId, season),
    events: eventsIn(world, userId, season),
  };
}

/**
 * Every finished season of a person, newest first: history from before the world began, then each
 * month since the world's first season that they earned XP in.
 */
export function pastRecordsOf(
  world: World,
  userId: string,
  city: string,
  now: number,
): SeasonRecord[] {
  const records = world.season.history.filter((h) => h.userId === userId);
  const first = firstSeasonOf(world);
  if (first) {
    for (let s = first; seasonEnd(s) <= now; s = shiftSeason(s, 1)) {
      const record = cityOfSeason(s) === city ? seasonRecordOf(world, userId, s, now) : null;
      if (record) records.push(record);
    }
  }
  return records.sort((a, b) => b.season.localeCompare(a.season));
}

/**
 * The result that opens by itself, once: the season that ended last, if the person earned XP in
 * it and it has not opened before. Null otherwise, and for a season with no XP.
 */
export function resultToOpen(
  world: World,
  userId: string,
  season: string,
  now: number,
): string | null {
  const ended = shiftSeason(season, -1);
  if ((world.season.shown[userId] ?? []).includes(ended)) return null;
  const record = seasonRecordOf(world, userId, ended, now);
  return record && record.xp > 0 ? ended : null;
}

/** The season's result has opened by itself: it never does again. */
export function markResultShown(part: SeasonPart, userId: string, season: string): SeasonPart {
  const seen = part.shown[userId] ?? [];
  if (seen.includes(season)) return part;
  return { ...part, shown: { ...part.shown, [userId]: [...seen, season] } };
}
