import { describe, expect, it } from 'vitest';

import { chosenCafes, GIVE_MAX, monthsLine, pageOf, wereTold, willBeTold } from './cardAsks';

const id = (n: number) => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('the address of a list', () => {
  it('has pages from 1', () => {
    expect([undefined, '', '0', '-2', 'x', ['2', '3']].map(pageOf)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(pageOf('3')).toBe(3);
  });

  it('has the ticked cafés, each once', () => {
    expect(chosenCafes(undefined)).toEqual([]);
    expect(chosenCafes(id(1))).toEqual([id(1)]);
    expect(chosenCafes([id(1), 'x', id(2), id(1)])).toEqual([id(1), id(2)]);
    const many = Array.from({ length: GIVE_MAX + 5 }, (_, n) => id(n));
    expect(chosenCafes(many)).toHaveLength(GIVE_MAX);
  });
});

describe('who is told', () => {
  it('says how many before and after', () => {
    expect([0, 1, 12].map(willBeTold)).toEqual([
      'Nobody asked, so nobody will be told.',
      '1 person will be told.',
      '12 people will be told.',
    ]);
    expect([0, 1, 12].map(wereTold)).toEqual([
      'Nobody was told.',
      '1 person was told.',
      '12 people were told.',
    ]);
  });

  it('lists the months', () => {
    expect(
      monthsLine([
        { month: '2026-12', asked: 5 },
        { month: '2026-11', asked: 2 },
      ]),
    ).toBe('Dec 2026: 5, Nov 2026: 2');
    expect(monthsLine([])).toBe('');
  });
});
