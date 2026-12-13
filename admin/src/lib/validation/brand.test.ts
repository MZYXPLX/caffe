import { describe, expect, it } from 'vitest';

import { parseBrandForm } from './brand';
import { form } from './testForm';

const valid = {
  name: 'Grove Coffee',
  card_slots: '8',
  reward_text: '8 punches = 1 free drink',
  max_drinks_per_scan: '20',
};

describe('parseBrandForm', () => {
  it('accepts a valid brand and trims text', () => {
    const result = parseBrandForm(form({ ...valid, name: '  Grove Coffee  ' }));
    expect(result).toEqual({
      ok: true,
      data: {
        name: 'Grove Coffee',
        card_slots: 8,
        reward_text: '8 punches = 1 free drink',
        max_drinks_per_scan: 20,
      },
    });
  });

  it.each(['6', '12'])('accepts %s card slots', (slots) => {
    expect(parseBrandForm(form({ ...valid, card_slots: slots })).ok).toBe(true);
  });

  it.each(['5', '13', '8.5', '', 'eight', '-8'])('rejects %j card slots', (slots) => {
    const result = parseBrandForm(form({ ...valid, card_slots: slots }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.card_slots).toMatch(/from 6 to 12/);
  });

  it.each(['1', '20'])('accepts %s max drinks per scan', (max) => {
    expect(parseBrandForm(form({ ...valid, max_drinks_per_scan: max })).ok).toBe(true);
  });

  it.each(['0', '21', '2.5'])('rejects %j max drinks per scan', (max) => {
    const result = parseBrandForm(form({ ...valid, max_drinks_per_scan: max }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.max_drinks_per_scan).toMatch(/from 1 to 20/);
  });

  it('defaults max drinks per scan to 20 (D23)', () => {
    const result = parseBrandForm(form({ ...valid, max_drinks_per_scan: '' }));
    expect(result.ok && result.data.max_drinks_per_scan).toBe(20);
  });

  it('needs a name and reward text, within 80 characters', () => {
    const empty = parseBrandForm(form({ ...valid, name: '   ', reward_text: '' }));
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.errors.name).toBe('Enter a name.');
      expect(empty.errors.reward_text).toBe('Enter the reward text.');
    }
    const long = parseBrandForm(form({ ...valid, name: 'x'.repeat(81) }));
    expect(long.ok).toBe(false);
    if (!long.ok) expect(long.errors.name).toMatch(/80 characters/);
    expect(parseBrandForm(form({ ...valid, name: 'x'.repeat(80) })).ok).toBe(true);
  });

  it('reports every bad field at once', () => {
    const result = parseBrandForm(form({}));
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(Object.keys(result.errors).sort()).toEqual(['card_slots', 'name', 'reward_text']);
  });
});
