// Invented seasons and challenges (page 11): the challenges every season has, the names on the
// board around Ayesha, the field of later seasons, and the history from before the world began.
// The names are made up; none is a real person.
import type { ChallengeSuggestion } from '../types';

/** Midnight at the end of the month `now` is in. */
export function endOfMonth(now: Date): string {
  return new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59).toISOString();
}

/** What a challenge counts, from the visits of one person in one season. */
export type ChallengeKind =
  /** Cafés in so many different neighbourhoods. */
  | 'neighbourhoods'
  /** So many partner cafés visited for the first time. */
  | 'newCafes'
  /** Check-ins before a time of day, on so many different days. */
  | 'early';

/** A challenge of every season (template plus params). Each pays its XP once. */
export type ChallengeTemplate = {
  id: string;
  kind: ChallengeKind;
  title: string;
  shortTitle: string;
  xp: number;
  goal: number;
  unit: string;
  unitOne: string;
  /** For `early`: before this many minutes after midnight. */
  beforeMinutes?: number;
};

/** Every season's challenges, in the city (boards 7.1, 11.3 and 11.4). */
export const CHALLENGES: readonly ChallengeTemplate[] = [
  {
    id: 'neighbourhoods',
    kind: 'neighbourhoods',
    title: 'Visit cafés in 5 neighbourhoods this month',
    shortTitle: 'Visit cafés in 5 neighbourhoods',
    xp: 150,
    goal: 5,
    unit: 'neighbourhoods',
    unitOne: 'neighbourhood',
  },
  {
    id: 'three-cafes',
    kind: 'newCafes',
    title: 'Try 3 partner cafés you have not visited',
    shortTitle: 'Try 3 partner cafés you have not visited',
    xp: 100,
    goal: 3,
    unit: 'cafés',
    unitOne: 'café',
  },
  {
    id: 'early-bird',
    kind: 'early',
    title: 'Check in before 9 am 4 times',
    shortTitle: 'Check in before 9 am 4 times',
    xp: 80,
    goal: 4,
    unit: 'mornings',
    unitOne: 'morning',
    beforeMinutes: 9 * 60,
  },
];

export const challengeTemplate = (id: string) => CHALLENGES.find((c) => c.id === id);

/** A challenge to start, for anyone with none under way (board 7.2). */
export const SUGGESTION: ChallengeSuggestion = {
  id: 'three-cafes',
  title: 'Try 3 partner cafés this month',
  note: 'Juniper and Lantern are both within a 10 min walk.',
  xp: 100,
};

/**
 * The cafés the map colours cyan for Ayesha, with the challenge's name: the map's boards (4.2,
 * 5.1) draw these. The map reads them until it reads the world's challenges (N8 pull request).
 */
const MAP_CHALLENGE_CAFES: Record<string, Record<string, string>> = {
  ayesha: { 'grove-coffee': 'Late shift', nightjar: 'Late shift', sable: 'Late shift' },
};

/** The cafés the map shows as counting toward a challenge, for a person. */
export function challengeCafesFor(userId: string | null): ReadonlyMap<string, string> {
  return new Map(Object.entries((userId && MAP_CHALLENGE_CAFES[userId]) || {}));
}

// ---------------------------------------------------------------------------
// The people on the board.
// ---------------------------------------------------------------------------

/** The field at the start: XP of places 1 to 46 above Ayesha's 890, then 40 below her. */
export function fieldXp(): number[] {
  // The top three as board 11.1 draws them, #45 and #46 as the check-in boards do (7b).
  const above = [2480, 2315, 2190];
  for (let xp = 2150; above.length < 44; xp -= 30) above.push(xp);
  above.push(935, 920);
  const below: number[] = [];
  for (let xp = 875; below.length < 40; xp -= 20) below.push(Math.max(10, xp));
  return [...above, ...below];
}

/** Places on 11.1 and 11.6 that the boards name. */
const NAMED_FIELD: Record<number, string> = {
  1: 'Hamza Butt',
  2: 'Mahnoor Sheikh',
  3: 'Usman Tariq',
  46: 'Fatima Malik',
  47: 'Saad Chaudhry',
};

const FIRST = [
  'Ali',
  'Sara',
  'Bilal',
  'Zainab',
  'Omar',
  'Hafsa',
  'Junaid',
  'Maryam',
  'Taha',
  'Nimra',
  'Asad',
  'Iqra',
  'Fahad',
  'Sana',
];
const LAST = ['Khan', 'Qureshi', 'Malik', 'Rizvi', 'Ahmed', 'Siddiqui', 'Bhatti', 'Anwar', 'Mir'];

/** People in the field who hide from public boards: their XP still counts. */
const HIDDEN_FIELD = new Set([5, 61]);

/** `field-12` is the 12th person of the field. */
const fieldNumber = (id: string) => Number(id.slice('field-'.length));

export const isFieldPerson = (id: string) => id.startsWith('field-');

/** A field person's name, made from invented first and last names. */
export function fieldName(id: string): string {
  const n = fieldNumber(id);
  return NAMED_FIELD[n] ?? `${FIRST[n % FIRST.length]} ${LAST[(n * 5) % LAST.length]}`;
}

export const fieldHidden = (id: string) => HIDDEN_FIELD.has(fieldNumber(id));

/** "Lahore:2026-12" is the month 2026-12. */
const monthOf = (season: string) => season.slice(season.indexOf(':') + 1);

function monthBounds(season: string): [number, number] {
  const [year, month] = monthOf(season).split('-').map(Number) as [number, number];
  return [new Date(year, month - 1, 1).getTime(), new Date(year, month, 1).getTime()];
}

/** 0.85 to 1.15, fixed for a person in a season, so each month's order differs a little. */
function spread(season: string, n: number): number {
  let h = n * 2654435761;
  for (const char of monthOf(season)) h = (h ^ char.charCodeAt(0)) * 16777619;
  return 0.85 + ((Math.abs(h) % 1000) / 1000) * 0.3;
}

/**
 * The field of a season after the world's first: the same people, earning through the month, so
 * that by its end they stand about where the first season's field did. Pure: what they have at
 * `asOf`, and when they reached it. Nothing for a season not started yet.
 */
export function laterField(
  first: readonly [string, number, number][],
  season: string,
  asOf: number,
): [string, number, number][] {
  const [start, end] = monthBounds(season);
  if (asOf <= start) return [];
  const share = Math.min(1, (asOf - start) / (end - start));
  const reached = Math.min(asOf, end) - start;
  return first.flatMap(([id, xp]) => {
    const n = fieldNumber(id);
    const now = Math.round((xp * share * spread(season, n)) / 5) * 5;
    if (now <= 0) return [];
    return [[id, now, start + Math.floor(reached * (0.5 + ((n * 37) % 50) / 100))]];
  });
}

// ---------------------------------------------------------------------------
// History from before the world began.
// ---------------------------------------------------------------------------

/** A finished season before the world began, as a person's result. */
export type PastResult = {
  userId: string;
  /** Months before the world's first season: 1 is the month before. */
  monthsBefore: number;
  rank: number;
  xp: number;
  people: number;
  top: [string, number][];
  cafes: number;
  challenges: number;
  events: number;
};

/** Ayesha's first season, as board 11.5 draws it: #52 with 760 XP. */
export const PAST_RESULTS: readonly PastResult[] = [
  {
    userId: 'ayesha',
    monthsBefore: 1,
    rank: 52,
    xp: 760,
    people: 81,
    top: [
      ['Mahnoor Sheikh', 2610],
      ['Hamza Butt', 2455],
      ['Rabia Nadeem', 2290],
    ],
    cafes: 6,
    challenges: 3,
    events: 0,
  },
];

/** The day of the month before the world's first season that each person first earned XP. */
export const JOINED_DAY: Record<string, number> = { ayesha: 3 };

/**
 * Visits before the world began that count toward this season's challenges: their punches and XP
 * are already in Ayesha's cards and her 890. [person, café, day of the month, hour, minute]; a
 * day of 0 or less is in the month before (-20 is 10 Nov when the season is December).
 */
export const SEASON_VISITS: readonly [string, string, number, number, number][] = [
  // Kiln House first in November, so December's visit is a third neighbourhood but not a new café:
  // 3 of 5 neighbourhoods and 1 of 3 new cafés, as boards 7.1 and 11.3 draw it.
  ['ayesha', 'kiln-house', -20, 17, 0],
  ['ayesha', 'grove-coffee', 2, 8, 10],
  ['ayesha', 'kiln-house', 3, 11, 0],
  ['ayesha', 'grove-coffee', 5, 8, 25],
  ['ayesha', 'grove-coffee', 9, 7, 55],
  ['ayesha', 'grove-coffee', 14, 8, 5],
];
