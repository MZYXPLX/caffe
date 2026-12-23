import { describe, expect, it } from 'vitest';

import {
  challengeHints,
  goalLabel,
  karachiDay,
  lastDayOfMonth,
  parseChallengeForm,
  suggestTitles,
  timeOfDay,
  type CityFacts,
} from './challenge';
import { form } from './testForm';

const today = '2026-12-23';
const valid = {
  city: 'Lahore',
  kind: 'neighbourhoods',
  goal: '3',
  xp: '100',
  title: 'Visit cafés in 3 neighbourhoods this month',
  short_title: 'Visit cafés in 3 neighbourhoods',
  starts: '2026-12-24',
  ends: '2026-12-31',
};
const errorsOf = (values: Record<string, string>) => {
  const result = parseChallengeForm(form({ ...valid, ...values }), today);
  return result.ok ? {} : result.errors;
};

describe('parseChallengeForm', () => {
  it('turns days into moments in Pakistan time, the last day in full', () => {
    expect(parseChallengeForm(form(valid), today)).toEqual({
      ok: true,
      data: {
        p_city: 'Lahore',
        p_kind: 'neighbourhoods',
        p_params: { goal: 3 },
        p_title: valid.title,
        p_short_title: valid.short_title,
        p_xp: 100,
        p_starts_at: '2026-12-23T19:00:00.000Z',
        p_ends_at: '2026-12-31T19:00:00.000Z',
      },
    });
  });

  it('starts now when the first day is today', () => {
    const result = parseChallengeForm(form({ ...valid, starts: today }), today);
    expect(result.ok && 'p_starts_at' in result.data).toBe(false);
  });

  it('asks for a time of day only for early check-ins', () => {
    expect(errorsOf({ kind: 'early' }).before).toMatch(/time of day/);
    expect(errorsOf({ kind: 'early', before: '00:00' }).before).toMatch(/time of day/);
    const early = parseChallengeForm(form({ ...valid, kind: 'early', before: '09:30' }), today);
    expect(early.ok && early.data.p_params).toEqual({ goal: 3, before_minutes: 570 });
    const other = parseChallengeForm(form({ ...valid, before: '09:30' }), today);
    expect(other.ok && other.data.p_params).toEqual({ goal: 3 });
  });

  it.each(['0', '32', '2.5', ''])('rejects a goal of %j', (goal) => {
    expect(errorsOf({ goal }).goal).toMatch(/from 1 to 31/);
  });

  it.each(['0', '1001', '-5', ''])('rejects %j XP', (xp) => {
    expect(errorsOf({ xp }).xp).toMatch(/from 1 to 1000/);
  });

  it('keeps the dates in order, in one month and not in the past', () => {
    expect(errorsOf({ starts: '2026-12-22' }).starts).toMatch(/past/);
    expect(errorsOf({ ends: '2026-12-23' }).ends).toMatch(/before the first day/);
    expect(errorsOf({ ends: '2027-01-05' }).ends).toMatch(/same month/);
    expect(errorsOf({ starts: '2027-01-01', ends: '2027-01-31' })).toEqual({});
    expect(errorsOf({ starts: '2027-02-01', ends: '2027-02-31' }).ends).toBe(
      'Choose the last day.',
    );
  });

  it('reports every missing field at once', () => {
    const result = parseChallengeForm(form({}), today);
    expect(result.ok ? [] : Object.keys(result.errors).sort()).toEqual(
      ['city', 'ends', 'goal', 'kind', 'short_title', 'starts', 'title', 'xp'].sort(),
    );
  });
});

describe('days in Pakistan', () => {
  it('turns over at midnight in Lahore, not in London', () => {
    expect(karachiDay('2026-12-31T18:59:00Z')).toBe('2026-12-31');
    expect(karachiDay('2026-12-31T19:00:00Z')).toBe('2027-01-01');
  });
  it('knows the last day of a month', () => {
    expect(lastDayOfMonth('2026-12-05')).toBe('2026-12-31');
    expect(lastDayOfMonth('2028-02-05')).toBe('2028-02-29');
  });
});

describe('words', () => {
  it('suggests titles from the kind and goal', () => {
    expect(suggestTitles({ kind: 'neighbourhoods', goal: '3' })).toEqual({
      title: 'Visit cafés in 3 neighbourhoods this month',
      short_title: 'Visit cafés in 3 neighbourhoods',
    });
    expect(suggestTitles({ kind: 'new_cafes', goal: '1' }).title).toBe(
      'Try 1 partner café you have not visited',
    );
    expect(suggestTitles({ kind: 'early', goal: '4', before: '09:00' }).title).toBe(
      'Check in before 9 am 4 times',
    );
    expect(suggestTitles({ kind: 'early', goal: '4' }).title).toBe('');
    expect(suggestTitles({ kind: '', goal: '4' }).title).toBe('');
  });

  it('writes goals and times', () => {
    expect(goalLabel({ kind: 'early', goal: 4, before_minutes: 570 })).toBe(
      '4 mornings, before 9:30 am',
    );
    expect(goalLabel({ kind: 'new_cafes', goal: 1, before_minutes: null })).toBe('1 new café');
    expect([720, 780, 30].map(timeOfDay)).toEqual(['noon', '1 pm', '12:30 am']);
  });
});

describe('challengeHints', () => {
  const lahore: CityFacts = {
    city: 'Lahore',
    cafes: 4,
    neighbourhoods: 3,
    hours: [{ mon: [['10:00', '23:00']] }, { mon: [['11:00', '00:00']] }],
  };
  const hints = (values: Record<string, string>, facts = lahore) =>
    challengeHints(
      { ...valid, ...values },
      [facts],
      [{ city: 'Lahore', title: 'Early birds', xp: 60, starts_at: '2026-12-01T00:00:00Z' }],
    );

  it('says nothing when the city has enough', () => {
    expect(hints({})).toEqual([]);
    expect(hints({ kind: 'new_cafes', goal: '4' })).toEqual([]);
  });

  it('warns when the goal is higher than the city has now', () => {
    expect(hints({ goal: '5' })[0]).toMatch(/^Live cafés in Lahore cover 3 neighbourhoods now/);
    expect(hints({ kind: 'new_cafes', goal: '5' })[0]).toMatch(/^Lahore has 4 live cafés now/);
    expect(hints({ kind: 'early', goal: '9', before: '11:00' })[0]).toMatch(/cover 8 days/);
  });

  it('warns when no café opens before the time, once every café has hours', () => {
    const early = { kind: 'early', before: '09:00' };
    expect(hints(early)).toEqual(['No live café in Lahore opens before 9 am.']);
    expect(hints({ ...early, before: '10:30' })).toEqual([]);
    expect(hints(early, { ...lahore, hours: [...lahore.hours, {}] })).toEqual([]);
    expect(hints(early, { ...lahore, hours: [{ fri: [['18:00', '02:00']] }] })).toEqual([]);
  });

  it('mentions a title or an XP amount already used that month', () => {
    expect(hints({ title: ' early Birds', xp: '60' })).toEqual([
      'Another challenge that month already has this title.',
      'Another challenge that month already gives 60 XP.',
    ]);
    expect(hints({ xp: '60', starts: '2027-01-01', ends: '2027-01-31' })).toEqual([]);
  });
});
