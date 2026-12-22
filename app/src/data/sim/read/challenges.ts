// Challenges as screens read them (page 11), apart from the rest of the season so that the map's
// view can read them without reading the season's screens.
import { CITY, challengeTemplate, type ChallengeTemplate } from '../../invented';
import { neededCafes, neededFor, type City, type OpenChallenge } from '../../../lib/challengeCafes';
import type { Challenge, MapCafe, SeasonChallenge } from '../../types';
import {
  countedVisits,
  countingCafeIds,
  paidRow,
  runningChallenges,
  stepsOf,
} from '../rules/challenges';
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
  return runningChallenges(world.loyalty)
    .map((t) => challengeOf(world.loyalty, userId, season, t))
    .sort(challengeOrder);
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
  return underWay(world, userId, now).length ? runningChallenges(world.loyalty).length : 0;
}

/**
 * The cafés one challenge still needs, by the rule the server's data uses too (D107): what 11.4
 * lists and the map marks. A neighbourhoods challenge gives one café in each neighbourhood left.
 */
export function cafesNeeded(
  loyalty: LoyaltyPart,
  userId: string,
  season: string,
  template: ChallengeTemplate,
  city: City,
): MapCafe[] {
  return neededFor(openChallenge(loyalty, userId, season, template), city);
}

const openChallenge = (
  loyalty: LoyaltyPart,
  userId: string,
  season: string,
  template: ChallengeTemplate,
): OpenChallenge => ({
  left: template.goal - stepsOf(loyalty, userId, season, template).length,
  byArea: template.kind === 'neighbourhoods',
  counts: new Set(countingCafeIds(loyalty, userId, season, template)),
});

/**
 * The map's cyan (4.2, 5.12, D107): the cafés the person's unfinished challenges still need, with
 * the short title of the first of them in 11.3's order. The same list as 11.4's "Cafés that
 * count", so a café 11.4 lists is cyan on the map.
 */
export function challengeCafesOf(
  world: World,
  userId: string | null,
  now: number,
  city: City,
): ReadonlyMap<string, string> {
  if (!userId) return new Map();
  const season = seasonKey(CITY, now);
  const open = challengesFor(world, userId, now).flatMap(({ id, completedAt, shortTitle }) => {
    const template = challengeTemplate(id);
    if (completedAt || !template) return [];
    return [{ shortTitle, ...openChallenge(world.loyalty, userId, season, template) }];
  });
  return neededCafes(open, city);
}
