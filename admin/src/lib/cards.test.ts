import { describe, expect, it } from 'vitest';

import { batchName, cardLink, GET_LINK, pagesOf, parseCardCount } from './cards';
import { qrCode } from './qr';
import { form } from './validation/testForm';

describe('parseCardCount', () => {
  it.each(['1', '24', ' 200 '])('takes %s', (count) => {
    expect(parseCardCount(form({ count }))).toEqual({ ok: true, data: { count: Number(count) } });
  });
  it.each(['', '0', '201', '2.5', '-3', 'ten'])('refuses "%s"', (count) => {
    expect(parseCardCount(form({ count }))).toEqual({
      ok: false,
      errors: { count: 'Enter a number from 1 to 200.' },
    });
  });
});

describe('the print sheet', () => {
  it('fills page after page', () => {
    expect(pagesOf([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(pagesOf([], 2)).toEqual([]);
  });
  it('names a batch by its numbers', () => {
    expect(batchName({ first: 1, last: 24 })).toBe('Cards 1 to 24');
    expect(batchName({ first: 7, last: 7 })).toBe('Card 7');
  });
});

describe('qrCode', () => {
  it('stays coarse enough for a phone: 33 modules for a card, fewer for the plain code', () => {
    expect(qrCode(cardLink('0123456789abcdef0123456789abcdef')).size).toBe(33);
    expect(qrCode(GET_LINK).size).toBeLessThan(33);
  });
  it('starts with the corner square', () => {
    expect(qrCode(GET_LINK).path.startsWith('M0 0h7v1h-7z')).toBe(true);
  });
  it('draws every code differently', () => {
    expect(qrCode(cardLink('0'.repeat(32))).path).not.toBe(qrCode(cardLink('1'.repeat(32))).path);
  });
});
