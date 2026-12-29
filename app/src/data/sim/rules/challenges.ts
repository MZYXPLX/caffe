// Challenges (page 11), simulated: what a person's visits in a season count toward, and paying a
// challenge's XP once, in the same change as the visit that completes it. Progress belongs to one
// season: an unfinished challenge closes with it, and the next season starts from zero. Challenge
// XP is status only, like all XP, and never touches punches.
import { hasCard } from '../../../lib/cafe';
import { CHALLENGES, CITY_CAFES, type ChallengeTemplate } from '../../invented';
import { dayKey, minutesOfDay, seasonKey } from '../time';
import type { LoyaltyPart, XpRow } from '../types';

const msOf = (at: string) => Date.parse(at);

/** The challenges running: every one, or on launch day those it names. */
export const runningChallenges = ({
  challenges,
}: Pick<LoyaltyPart, 'challenges'>): readonly ChallengeTemplate[] =>
  challenges ? CHALLENGES.filter((c) => challenges.includes(c.id)) : CHALLENGES;

/** A visit as challenges count it: a live visit, or one from before the world began. */
export type CountedVisit = { userId: string; cafeId: string; at: number };

/** One step toward a challenge, and the visit that made it. */
export type Step = { key: string; cafeId: string; at: number };

const cityOfCafe = (cafeId: string) => CITY_CAFES.find((c) => c.id === cafeId)?.city ?? null;
const areaOfCafe = (cafeId: string) => CITY_CAFES.find((c) => c.id === cafeId)?.area ?? null;

/** Every visit of a person that counts, oldest first. */
export function countedVisits(loyalty: LoyaltyPart, userId: string): CountedVisit[] {
  const live = loyalty.visits
    .filter((v) => v.userId === userId && v.undoneAt === null)
    .map((v) => ({ userId, cafeId: v.cafeId, at: msOf(v.at) }));
  const before = (loyalty.seasonVisits ?? [])
    .filter((v) => v.userId === userId)
    .map((v) => ({ userId, cafeId: v.cafeId, at: msOf(v.at) }));
  return [...before, ...live].sort((a, b) => a.at - b.at);
}

/** The visits of a person in one season ("Lahore:2026-12"), oldest first. */
export function seasonVisitsOf(
  loyalty: LoyaltyPart,
  userId: string,
  season: string,
): CountedVisit[] {
  return countedVisits(loyalty, userId).filter((v) => {
    const city = cityOfCafe(v.cafeId);
    return city !== null && seasonKey(city, v.at) === season;
  });
}

/** The steps a person has made toward a challenge in a season, up to its goal, in order. */
export function stepsOf(
  loyalty: LoyaltyPart,
  userId: string,
  season: string,
  template: ChallengeTemplate,
): Step[] {
  const all = countedVisits(loyalty, userId);
  const firstAt = new Map<string, number>();
  for (const v of all) if (!firstAt.has(v.cafeId)) firstAt.set(v.cafeId, v.at);
  const steps: Step[] = [];
  const seen = new Set<string>();
  for (const v of seasonVisitsOf(loyalty, userId, season)) {
    let key: string | null = null;
    if (template.kind === 'neighbourhoods') key = areaOfCafe(v.cafeId);
    else if (template.kind === 'newCafes') key = firstAt.get(v.cafeId) === v.at ? v.cafeId : null;
    else if (minutesOfDay(v.at) < (template.beforeMinutes ?? 0)) key = dayKey(v.at);
    if (key === null || seen.has(key)) continue;
    seen.add(key);
    steps.push({ key, cafeId: v.cafeId, at: v.at });
    if (steps.length >= template.goal) break;
  }
  return steps;
}

/** The ledger row that paid a challenge in a season, unless an undo took it back. */
export function paidRow(
  loyalty: LoyaltyPart,
  userId: string,
  season: string,
  challengeId: string,
): XpRow | null {
  const reversed = new Set(loyalty.xp.flatMap((row) => (row.reverses ? [row.reverses] : [])));
  return (
    loyalty.xp.find(
      (row) =>
        row.source === 'challenge' &&
        row.userId === userId &&
        row.season === season &&
        row.challenge === challengeId &&
        !reversed.has(row.id),
    ) ?? null
  );
}

/**
 * After a visit is recorded: pays every challenge of the visit's season that the person has now
 * completed and was not paid yet. Each pays once a season. The rows carry the visit, so an undo of
 * the visit takes them back with its other XP. Returns the part and the XP paid.
 */
export function payChallenges(
  loyalty: LoyaltyPart,
  userId: string,
  visit: { id: string; cafeId: string; city: string },
  now: number,
): { loyalty: LoyaltyPart; xp: number } {
  const season = seasonKey(visit.city, now);
  let next = loyalty;
  let xp = 0;
  for (const template of runningChallenges(loyalty)) {
    if (paidRow(next, userId, season, template.id)) continue;
    if (stepsOf(next, userId, season, template).length < template.goal) continue;
    const seq = next.seq + 1;
    const row: XpRow = {
      id: `x${seq}`,
      userId,
      season,
      delta: template.xp,
      source: 'challenge',
      cafeId: visit.cafeId,
      visitId: visit.id,
      at: new Date(now).toISOString(),
      reverses: null,
      challenge: template.id,
    };
    next = { ...next, seq, xp: [...next.xp, row] };
    xp += template.xp;
  }
  return { loyalty: next, xp };
}

/**
 * The cafés where a visit would make a new step toward a challenge in a season: in a
 * neighbourhood not visited yet, never visited at all, or open before the morning's time. None
 * once it is complete.
 */
export function countingCafeIds(
  loyalty: LoyaltyPart,
  userId: string,
  season: string,
  template: ChallengeTemplate,
): string[] {
  const steps = stepsOf(loyalty, userId, season, template);
  if (steps.length >= template.goal) return [];
  const city = season.slice(0, season.indexOf(':'));
  const cafes = CITY_CAFES.filter((c) => c.city === city && hasCard(c));
  if (template.kind === 'neighbourhoods') {
    const done = new Set(steps.map((s) => s.key));
    return cafes.filter((c) => !done.has(c.area)).map((c) => c.id);
  }
  if (template.kind === 'newCafes') {
    const been = new Set(countedVisits(loyalty, userId).map((v) => v.cafeId));
    return cafes.filter((c) => !been.has(c.id)).map((c) => c.id);
  }
  return cafes.filter((c) => c.opens < (template.beforeMinutes ?? 0)).map((c) => c.id);
}
