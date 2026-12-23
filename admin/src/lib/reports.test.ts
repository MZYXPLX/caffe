import { describe, expect, it } from 'vitest';

import { formatDateTime } from './format';
import { starsLabel, timeLeft } from './reports';

const now = new Date('2026-12-23T10:00:00Z');

describe('timeLeft', () => {
  it.each([
    ['2026-12-26T10:00:00Z', false, '3 days left'],
    ['2026-12-25T14:30:00Z', false, '2 days 4 hours left'],
    ['2026-12-24T11:00:00Z', false, '1 day 1 hour left'],
    ['2026-12-23T10:20:00Z', false, 'Less than an hour left'],
    ['2026-12-23T09:59:00Z', true, 'Late by less than an hour'],
    ['2026-12-23T05:00:00Z', true, 'Late by 5 hours'],
    ['2026-12-21T10:00:00Z', true, 'Late by 2 days'],
  ])('answer by %s', (answerBy, late, label) => {
    expect(timeLeft(answerBy, now)).toEqual({ late, label });
  });
});

it('writes stars and times in plain words', () => {
  expect(starsLabel(1)).toBe('1 star');
  expect(starsLabel(4)).toBe('4 stars');
  expect(formatDateTime('2026-12-23T10:05:00Z')).toBe('23 Dec 2026, 3:05 pm');
});
