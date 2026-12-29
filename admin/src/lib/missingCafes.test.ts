import { describe, expect, it } from 'vitest';

import { areasText, parseAnswer, peopleText } from './missingCafes';

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

describe('missing cafés', () => {
  it('says how many people asked, and where', () => {
    expect([peopleText(1), peopleText(12)]).toEqual(['1 person', '12 people']);
    expect(areasText([])).toBe('Nobody said');
    expect(
      areasText([
        { area: 'Gulberg', people: 3 },
        { area: 'DHA', people: 1 },
      ]),
    ).toBe('Gulberg (3), DHA');
  });

  it('reads the answer, with a café only when one was picked for "Added"', () => {
    expect(parseAnswer(form({ answer: 'added', cafe_id: 'cafe-1' }))).toEqual({
      ok: true,
      data: { answer: 'added', cafeId: 'cafe-1' },
    });
    expect(parseAnswer(form({ answer: 'added', cafe_id: '' }))).toMatchObject({
      data: { cafeId: null },
    });
    expect(parseAnswer(form({ answer: 'not_a_cafe', cafe_id: 'cafe-1' }))).toMatchObject({
      data: { answer: 'not_a_cafe', cafeId: null },
    });
    expect(parseAnswer(form({ answer: 'open' }))).toMatchObject({ ok: false });
    expect(parseAnswer(form({}))).toMatchObject({ ok: false });
  });
});
