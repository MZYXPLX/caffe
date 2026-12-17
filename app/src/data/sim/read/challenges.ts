// Challenges as screens read them (page 11), apart from the rest of the season so that the map's
// view can read them without reading the season's screens.
import {
  CHALLENGES,
  CITY,
  CITY_CAFES,
  challengeTemplate,
  type ChallengeTemplate,
} from '../../invented';
import type { Challenge, SeasonChallenge } from '../../types';
import { countedVisits, countingCafeIds, paidRow, stepsOf } from '../rules/challenges';
import { seasonEnd } from '../rules/season';
import { dayKey, seasonKey } from '../time';
import type { LoyaltyPart, World } from '../types';

const iso = (ms: number) => new Date(ms).toISOString();
/** The last minute of a season, as the boards say "ends 31 Dec". */
export const lastMinute = (season: string) => seasonEnd(season) - 60_000;

export function challengeOf(
  loyalty: LoyaltyPart,
  userId: string,
  season: string,
  template: ChallengeTemplate,
): SeasonChallenge {
  const steps = stepsOf(loyalty, userId, season, template);
  const paid = paidRow(loyalty, userId, season, template.id);
  return {
    id: template.id,
    title: template.title,
    shortTitle: template.shortTitle,
    xp: template.xp,
    done: Math.min(steps.length, template.goal),
    goal: template.goal,
    unit: template.unit,
    unitOne: template.unitOne,
    completedAt: paid ? paid.at : null,
    endsAt: iso(lastMinute(season)),
  };
}

/** Under way first, the furthest along first; finished ones at the end, the latest first. */
function challengeOrder(a: SeasonChallenge, b: SeasonChallenge): number {
  if (!a.completedAt !== !b.completedAt) return a.completedAt ? 1 : -1;
  if (a.completedAt && b.completedAt) return b.completedAt.localeCompare(a.completedAt);
  return b.done / b.goal - a.done / a.goal;
}

/** A person's challenges this season, in 11.3's order. */
export function challengesFor(world: World, userId: string, now: number): SeasonChallenge[] {
  const season = seasonKey(CITY, now);
  return CHALLENGES.map((t) => challengeOf(world.loyalty, userId, season, t)).sort(challengeOrder);
}

/**
 * Challenges under way: started, not finished, furthest along first. On a person's first day
 * there are none: Home offers one easy challenge to start instead (board 7.2).
 */
function underWay(world: World, userId: string, now: number): SeasonChallenge[] {
  const days = new Set(countedVisits(world.loyalty, userId).map((v) => dayKey(v.at)));
  if (days.size < 2) return [];
  return challengesFor(world, userId, now).filter((c) => !c.completedAt && c.done > 0);
}

/** Home's challenge: the one under way that is furthest along (board 7.1). */
export function homeChallengeOf(world: World, userId: string, now: number): Challenge | null {
  const c = underWay(world, userId, now)[0];
  return c
    ? {
        id: c.id,
        title: c.title,
        xp: c.xp,
        done: c.done,
        goal: c.goal,
        unit: c.unit,
        endsAt: c.endsAt,
      }
    : null;
}

/** Home's "All 3": every challenge of the season, once one is under way; 0 before. */
export function challengesUnderWay(world: World, userId: string, now: number): number {
  return underWay(world, userId, now).length ? CHALLENGES.length : 0;
}

/**
 * The neighbourhoods 11.4 lists as not yet: those not visited this season, nearest first (by
 * their nearest café), as many as the goal still needs.
 */
export function nextNeighbourhoods(
  loyalty: LoyaltyPart,
  userId: string,
  season: string,
  template: ChallengeTemplate,
): string[] {
  const steps = stepsOf(loyalty, userId, season, template);
  const city = season.slice(0, season.indexOf(':'));
  const nearest = new Map<string, number>();
  for (const c of CITY_CAFES) {
    if (c.city !== city) continue;
    const walk = c.walkMinutes ?? Number.MAX_SAFE_INTEGER;
    nearest.set(c.area, Math.min(nearest.get(c.area) ?? walk, walk));
  }
  return [...nearest.keys()]
    .filter((a) => !steps.some((s) => s.key === a))
    .sort((a, b) => nearest.get(a)! - nearest.get(b)! || a.localeCompare(b))
    .slice(0, Math.max(0, template.goal - steps.length));
}

/**
 * The cafés where a visit counts toward one challenge, as 11.4 and the map both read them: for
 * neighbourhoods, the cafés of the neighbourhoods 11.4 lists as not yet.
 */
export function cafesThatCount(
  loyalty: LoyaltyPart,
  userId: string,
  season: string,
  template: ChallengeTemplate,
): Set<string> {
  const ids = countingCafeIds(loyalty, userId, season, template);
  if (template.kind !== 'neighbourhoods') return new Set(ids);
  const next = new Set(nextNeighbourhoods(loyalty, userId, season, template));
  const areas = new Map(CITY_CAFES.map((c) => [c.id, c.area]));
  return new Set(ids.filter((id) => next.has(areas.get(id) ?? '')));
}

/**
 * The map's cyan (4.2, 5.12): every café where a visit counts toward one of the person's
 * unfinished challenges, with the short title of the first of them in 11.3's order. The same
 * list as 11.4's "Cafés that count", so a café 11.4 lists is cyan on the map.
 */
export function challengeCafesOf(
  world: World,
  userId: string | null,
  now: number,
): ReadonlyMap<string, string> {
  const cafes = new Map<string, string>();
  if (!userId) return cafes;
  const season = seasonKey(CITY, now);
  for (const challenge of challengesFor(world, userId, now)) {
    const template = challengeTemplate(challenge.id);
    if (challenge.completedAt || !template) continue;
    for (const id of cafesThatCount(world.loyalty, userId, season, template)) {
      if (!cafes.has(id)) cafes.set(id, challenge.shortTitle);
    }
  }
  return cafes;
}
