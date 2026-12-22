// Challenge form rules. They match create_challenge and challenge_params_ok (C5): three kinds, a
// goal of 1 to 31, 1 to 1000 XP, and dates inside one season, which is one month in Pakistan time.

import {
  failed,
  requiredText,
  text,
  wholeNumber,
  type FieldErrors,
  type FormSource,
  type Parsed,
} from './form';
import { normaliseTime, type Hours } from './hours';

export const CHALLENGE_LIMITS = { goalMax: 31, xpMax: 1000, titleMax: 80 } as const;

export const CHALLENGE_KINDS = ['neighbourhoods', 'new_cafes', 'early'] as const;
export type ChallengeKind = (typeof CHALLENGE_KINDS)[number];

export const CHALLENGE_KIND_LABELS: Record<ChallengeKind, string> = {
  neighbourhoods: 'Visit cafés in different neighbourhoods',
  new_cafes: 'Visit cafés they have never been to',
  early: 'Check in early, on different mornings',
};

/** One row of team_challenges. */
export type TeamChallenge = {
  id: string;
  city: string;
  kind: ChallengeKind;
  goal: number;
  before_minutes: number | null;
  title: string;
  short_title: string;
  xp: number;
  starts_at: string;
  ends_at: string;
  active: boolean;
  finished: number;
};

/** What a city's live cafés cover now, for the hints. */
export type CityFacts = { city: string; cafes: number; neighbourhoods: number; hours: Hours[] };

export type ChallengeInput = {
  p_city: string;
  p_kind: ChallengeKind;
  p_params: { goal: number; before_minutes?: number };
  p_title: string;
  p_short_title: string;
  p_xp: number;
  /** Left out when it starts today: the server then starts it now. */
  p_starts_at?: string;
  p_ends_at: string;
};

// ---------------------------------------------------------------------------
// Days in Pakistan time, as YYYY-MM-DD. Pakistan is UTC+5 all year.
// ---------------------------------------------------------------------------
const OFFSET_MS = 5 * 3_600_000;
const DAY_MS = 86_400_000;

export function karachiDay(at: Date | string = new Date()): string {
  return new Date(new Date(at).getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

export function lastDayOfMonth(day: string): string {
  const [year, month] = day.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

/** The moment a day starts in Pakistan, or the day after it with add = 1. */
function dayStart(day: string, add = 0): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + add * DAY_MS - OFFSET_MS).toISOString();
}

function isDay(raw: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const at = new Date(`${raw}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === raw;
}

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------
function asKind(raw: string | undefined): ChallengeKind | null {
  return CHALLENGE_KINDS.find((kind) => kind === raw) ?? null;
}

/** "09:00" as 540; null when it is not a time after midnight. */
export function beforeMinutes(raw: string): number | null {
  const time = normaliseTime(raw);
  if (!time) return null;
  const [h, m] = time.split(':').map(Number) as [number, number];
  return h * 60 + m || null;
}

/** 540 as "9 am", 570 as "9:30 am", 720 as "noon". */
export function timeOfDay(minutes: number): string {
  if (minutes === 720) return 'noon';
  if (minutes === 1440) return 'midnight';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const minute = m ? `:${String(m).padStart(2, '0')}` : '';
  return `${h % 12 || 12}${minute} ${h < 12 ? 'am' : 'pm'}`;
}

/** "5 neighbourhoods", "3 new cafés", "4 mornings, before 9 am". */
export function goalLabel(challenge: Pick<TeamChallenge, 'kind' | 'goal' | 'before_minutes'>) {
  const { kind, goal, before_minutes: before } = challenge;
  const one = goal === 1;
  if (kind === 'neighbourhoods') return `${goal} ${one ? 'neighbourhood' : 'neighbourhoods'}`;
  if (kind === 'new_cafes') return `${goal} new ${one ? 'café' : 'cafés'}`;
  const mornings = `${goal} ${one ? 'morning' : 'mornings'}`;
  return before ? `${mornings}, before ${timeOfDay(before)}` : mornings;
}

export type Draft = Record<string, string | undefined>;

/** The title and short title the form offers for a kind and goal; empty until both are known. */
export function suggestTitles(draft: Draft): { title: string; short_title: string } {
  const kind = asKind(draft.kind);
  const goal = wholeNumber((draft.goal ?? '').trim());
  const none = { title: '', short_title: '' };
  if (!kind || !goal) return none;
  if (kind === 'neighbourhoods') {
    const short =
      goal === 1 ? 'Visit a café in 1 neighbourhood' : `Visit cafés in ${goal} neighbourhoods`;
    return { title: `${short} this month`, short_title: short };
  }
  if (kind === 'new_cafes') {
    const title = `Try ${goal} partner ${goal === 1 ? 'café' : 'cafés'} you have not visited`;
    return { title, short_title: title };
  }
  const before = beforeMinutes(draft.before ?? '');
  if (!before) return none;
  const title = `Check in before ${timeOfDay(before)} ${goal === 1 ? 'once' : `${goal} times`}`;
  return { title, short_title: title };
}

// ---------------------------------------------------------------------------
// Hints: worth a look, never a refusal.
// ---------------------------------------------------------------------------
function opensBefore(hours: Hours, before: number): boolean {
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  return Object.values(hours).some((ranges) =>
    (ranges ?? []).some(([from, to]) => {
      const start = minutes(from);
      const end = minutes(to);
      // Open past midnight counts too: it is open in the small hours.
      return start < before || (end <= start && end > 0);
    }),
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function challengeHints(
  draft: Draft,
  cities: CityFacts[],
  existing: Pick<TeamChallenge, 'city' | 'title' | 'xp' | 'starts_at'>[],
): string[] {
  const hints: string[] = [];
  const kind = asKind(draft.kind);
  const goal = wholeNumber((draft.goal ?? '').trim());
  const facts = cities.find((city) => city.city === draft.city);
  const starts = draft.starts ?? '';
  const ends = draft.ends ?? '';

  if (kind && goal && facts) {
    const tooHigh = 'Nobody can finish this until more cafés join.';
    if (kind === 'neighbourhoods' && goal > facts.neighbourhoods) {
      hints.push(
        `Live cafés in ${facts.city} cover ${plural(facts.neighbourhoods, 'neighbourhood', 'neighbourhoods')} now. ${tooHigh}`,
      );
    }
    if (kind === 'new_cafes' && goal > facts.cafes) {
      hints.push(
        `${facts.city} has ${plural(facts.cafes, 'live café', 'live cafés')} now. ${tooHigh}`,
      );
    }
  }
  if (kind === 'early') {
    if (goal && isDay(starts) && isDay(ends) && ends >= starts) {
      const days = (Date.parse(ends) - Date.parse(starts)) / DAY_MS + 1;
      if (goal > days) {
        hints.push(
          `These dates cover ${plural(days, 'day', 'days')}, and only one check-in a day counts. Nobody can finish this.`,
        );
      }
    }
    const before = beforeMinutes(draft.before ?? '');
    const known = facts?.hours.filter((hours) => Object.keys(hours).length > 0) ?? [];
    if (
      before &&
      facts &&
      known.length > 0 &&
      known.length === facts.hours.length &&
      !known.some((hours) => opensBefore(hours, before))
    ) {
      hints.push(`No live café in ${facts.city} opens before ${timeOfDay(before)}.`);
    }
  }

  const sameMonth = existing.filter(
    (other) =>
      other.city === draft.city && karachiDay(other.starts_at).slice(0, 7) === starts.slice(0, 7),
  );
  const key = (value: string) => value.trim().toLowerCase();
  const title = key(draft.title ?? '');
  if (title && sameMonth.some((other) => key(other.title) === title)) {
    hints.push('Another challenge that month already has this title.');
  }
  const xp = wholeNumber((draft.xp ?? '').trim());
  if (xp && sameMonth.some((other) => other.xp === xp)) {
    hints.push(`Another challenge that month already gives ${xp} XP.`);
  }
  return hints;
}

// ---------------------------------------------------------------------------
// The form
// ---------------------------------------------------------------------------
export function parseChallengeForm(form: FormSource, today = karachiDay()): Parsed<ChallengeInput> {
  const errors: FieldErrors = {};
  const L = CHALLENGE_LIMITS;

  const city = text(form, 'city');
  if (!city) errors.city = 'Choose a city.';

  const kind = asKind(text(form, 'kind'));
  if (!kind) errors.kind = 'Choose what people have to do.';

  const goal = wholeNumber(text(form, 'goal'));
  if (goal === null || goal < 1 || goal > L.goalMax) {
    errors.goal = `The goal must be a whole number from 1 to ${L.goalMax}.`;
  }

  const before = kind === 'early' ? beforeMinutes(text(form, 'before')) : null;
  if (kind === 'early' && before === null) {
    errors.before = 'Enter the time of day people must check in before.';
  }

  const xp = wholeNumber(text(form, 'xp'));
  if (xp === null || xp < 1 || xp > L.xpMax) {
    errors.xp = `XP must be a whole number from 1 to ${L.xpMax}.`;
  }

  const title = text(form, 'title');
  const titleError = requiredText(title, 'a title', L.titleMax);
  if (titleError) errors.title = titleError;
  const shortTitle = text(form, 'short_title');
  const shortError = requiredText(shortTitle, 'a short title', L.titleMax);
  if (shortError) errors.short_title = shortError;

  const starts = text(form, 'starts');
  const ends = text(form, 'ends');
  if (!isDay(starts)) errors.starts = 'Choose the first day.';
  else if (starts < today) errors.starts = 'A challenge cannot start in the past.';
  if (!isDay(ends)) errors.ends = 'Choose the last day.';
  else if (!errors.starts && ends < starts) errors.ends = 'The last day is before the first day.';
  else if (!errors.starts && ends.slice(0, 7) !== starts.slice(0, 7)) {
    errors.ends = 'Both days must be in the same month, because a season is one month.';
  }

  if (failed(errors) || !kind || goal === null || xp === null) return { ok: false, errors };
  return {
    ok: true,
    data: {
      p_city: city,
      p_kind: kind,
      p_params: before === null ? { goal } : { goal, before_minutes: before },
      p_title: title,
      p_short_title: shortTitle,
      p_xp: xp,
      ...(starts === today ? {} : { p_starts_at: dayStart(starts) }),
      // The last day counts in full.
      p_ends_at: dayStart(ends, 1),
    },
  };
}
