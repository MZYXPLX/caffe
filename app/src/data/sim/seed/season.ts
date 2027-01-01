// The season and challenges at the start of the world (page 11): the board's field around
// Ayesha's 890 XP, her challenges this month as board 11.3 draws them, and her first season,
// November on board 11.5, from before the world began.
import { lahore, lahoreMoment } from '../../../lib/lahore';
import {
  AYESHA,
  AYESHA_SEASON_XP,
  CHALLENGES,
  CITY,
  fieldXp,
  JOINED_DAY,
  PAST_RESULTS,
  SEASON_VISITS,
} from '../../invented';
import { paidRow, stepsOf } from '../rules/challenges';
import { seasonBoard } from '../rules/loyalty';
import { MINUTE_MS, seasonKey } from '../time';
import type { LoyaltyPart, SeasonPart, XpRow } from '../types';

const monthStartOf = (ms: number, back = 0) => {
  const { year, month } = lahore(ms);
  return lahoreMoment(year, month - back, 1);
};

/** A day of the month `monthStart` begins, at a time. */
const dayAt = (monthStart: number, day: number, hour: number, minute: number) => {
  const { year, month } = lahore(monthStart);
  return lahoreMoment(year, month, day, hour, minute);
};

/**
 * The day of the month each of this season's visits fell on, when the world starts on the `today`th.
 * The boards draw a month half gone. In a younger one the visits stand closer together: the last to
 * a café today at the latest, and each before it at least a day earlier, so four early check-ins
 * are four mornings from the 4th on.
 */
const visitDays = (today: number): number[] =>
  SEASON_VISITS.map(([userId, cafeId, day], i) => {
    const later = SEASON_VISITS.slice(i + 1).filter((v) => v[0] === userId && v[1] === cafeId);
    return day <= 0 ? day : Math.min(day, today - later.length);
  });

/**
 * The season at `start`: the field, the visits before the world began that count toward this
 * month's challenges (those before `start` only), the challenges they completed, paid once, and
 * Ayesha's seed row, which tops her up to 890 XP however much the rest gave her.
 */
export function seedSeason(
  before: LoyaltyPart,
  start: number,
): { loyalty: LoyaltyPart; season: SeasonPart } {
  const season = seasonKey(CITY, start);
  const monthStart = monthStartOf(start);
  const entries = fieldXp().map((xp, i): [string, number, number] => [
    `field-${i + 1}`,
    xp,
    monthStart + i * MINUTE_MS,
  ]);
  const days = visitDays(lahore(start).date);
  const seasonVisits = SEASON_VISITS.flatMap(([userId, cafeId, , hour, minute], i) => {
    const at = dayAt(monthStart, days[i]!, hour, minute);
    return at < start ? [{ userId, cafeId, at: new Date(at).toISOString() }] : [];
  });
  let loyalty: LoyaltyPart = { ...before, field: { season, entries }, seasonVisits };

  // Challenges the seeded visits completed, each paid once, when its last step was made.
  for (const userId of [...new Set(seasonVisits.map((v) => v.userId))]) {
    for (const template of CHALLENGES) {
      const steps = stepsOf(loyalty, userId, season, template);
      if (steps.length < template.goal || paidRow(loyalty, userId, season, template.id)) continue;
      const last = steps[steps.length - 1]!;
      const seq = loyalty.seq + 1;
      const row: XpRow = {
        id: `x${seq}`,
        userId,
        season,
        delta: template.xp,
        source: 'challenge',
        cafeId: last.cafeId,
        visitId: null,
        at: new Date(last.at).toISOString(),
        reverses: null,
        challenge: template.id,
      };
      loyalty = { ...loyalty, seq, xp: [...loyalty.xp, row] };
    }
  }

  // Ayesha on 890 XP, as Home and 11.1 draw her.
  const hers = seasonBoard(loyalty, season).find((t) => t.userId === AYESHA.id)?.xp ?? 0;
  const seq = loyalty.seq + 1;
  loyalty = {
    ...loyalty,
    seq,
    xp: [
      ...loyalty.xp,
      {
        id: `x${seq}`,
        userId: AYESHA.id,
        season,
        delta: AYESHA_SEASON_XP - hers,
        source: 'seed',
        cafeId: null,
        visitId: null,
        at: new Date(Math.max(monthStart, start - 60 * MINUTE_MS)).toISOString(),
        reverses: null,
      },
    ],
  };

  const history = PAST_RESULTS.map((past) => ({
    season: seasonKey(CITY, monthStartOf(start, past.monthsBefore)),
    userId: past.userId,
    rank: past.rank,
    xp: past.xp,
    people: past.people,
    top: past.top,
    cafes: past.cafes,
    challenges: past.challenges,
    events: past.events,
  }));
  const joined: Record<string, string> = {};
  for (const [userId, day] of Object.entries(JOINED_DAY)) {
    joined[userId] = new Date(dayAt(monthStartOf(start, 1), day, 12, 0)).toISOString();
  }
  // Results from before the world began were seen when they ended.
  const shown: Record<string, string[]> = {};
  for (const h of history) shown[h.userId] = [...(shown[h.userId] ?? []), h.season];

  return { loyalty, season: { history, joined, shown } };
}
