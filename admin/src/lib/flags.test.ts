import { describe, expect, it } from 'vitest';

import { FLAG_KINDS, flagText, parseFlagAnswer, type Flag, type FlagKind } from './flags';
import { form } from './validation/testForm';

const flag = (kind: FlagKind, detail: Flag['detail'], more: Partial<Flag> = {}) =>
  flagText({ kind, detail, barista: 'Bilal', customer: 'Sara', undone: false, ...more });

describe('flagText', () => {
  it.each([
    ['large_order', { drinks: 12 }, 'Bilal recorded 12 drinks for Sara in one go.'],
    ['review_burst', { reviews: 5, minutes: 60 }, '5 new reviews came in within 60 minutes.'],
    [
      'same_customer',
      { days: 5, visits: 6, drinks: 7 },
      'Bilal recorded visits for Sara on 5 days in one week, 7 drinks in all.',
    ],
    [
      'late_scans',
      { people: 5, minutes: 10 },
      'Bilal checked in 5 people in the last 10 minutes of the event.',
    ],
    [
      'organiser_staff',
      { people: 3, of: 9 },
      '3 people of the 9 guests who came work at the same café as one of the community’s organisers.',
    ],
    [
      'share_kept',
      { punches: 1 },
      'Bilal undid an order whose punches were shared. Sara had already collected a reward with 1 punch of it.',
    ],
    [
      'share_ring',
      { days: 5, people: 2, punches: 6 },
      'Sara and 2 other people shared punches with each other on 5 days in one week, 6 punches in all.',
    ],
    [
      'share_receiver',
      { received: 12, bought: 1, people: 3 },
      'Sara got 12 punches from 3 people in 30 days and bought 1 drink.',
    ],
    [
      'check_in_burst',
      { cafes: 5, hours: 2, days: 1 },
      'Sara checked in at 5 cafés within 2 hours.',
    ],
    [
      'check_in_burst',
      { cafes: 2, hours: 2, days: 3 },
      'Sara checked in at 5 cafés a day on 3 days in one week.',
    ],
  ] as const)('%s', (kind, detail, words) => {
    expect(flag(kind, detail)).toBe(words);
  });

  it('says so when the names are gone or the visit was undone', () => {
    expect(
      flag('large_order', { drinks: 11 }, { barista: null, customer: null, undone: true }),
    ).toBe(
      'A barista recorded 11 drinks for a customer in one go. It was undone at the counter afterwards.',
    );
  });

  it('keeps to plain copy', () => {
    for (const words of Object.values(FLAG_KINDS)) expect(words).not.toMatch(/[—!]/);
  });
});

describe('parseFlagAnswer', () => {
  it('takes an answer with or without a note', () => {
    expect(parseFlagAnswer(form({ answer: 'dismissed', note: '' }))).toEqual({
      ok: true,
      data: { answer: 'dismissed', note: '' },
    });
    expect(
      parseFlagAnswer(form({ answer: 'actioned', note: ' Spoke to them.\r\nFine. ' })),
    ).toEqual({ ok: true, data: { answer: 'actioned', note: 'Spoke to them.\nFine.' } });
  });

  it('refuses a long note and an unknown answer', () => {
    expect(parseFlagAnswer(form({ answer: 'dismissed', note: 'n'.repeat(301) })).ok).toBe(false);
    expect(parseFlagAnswer(form({ answer: 'open', note: '' })).ok).toBe(false);
  });
});
