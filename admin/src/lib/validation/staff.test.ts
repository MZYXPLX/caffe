import { describe, expect, it } from 'vitest';

import { parsePin, parseStaffForm } from './staff';
import { form } from './testForm';

describe('parseStaffForm', () => {
  it('accepts a barista with no app account', () => {
    expect(parseStaffForm(form({ display_name: ' Bilal ', role: 'barista', phone: '' }))).toEqual({
      ok: true,
      data: { display_name: 'Bilal', role: 'barista', phone: null },
    });
  });

  it.each(['300 0000101', '03000000101', '+92 300 0000101', '0092 300 0000101'])(
    'reads the +92 number %j as E.164, as the app does',
    (phone) => {
      const result = parseStaffForm(form({ display_name: 'Hina', role: 'owner', phone }));
      expect(result.ok && result.data.phone).toBe('+923000000101');
    },
  );

  it('needs a number for an owner (D44)', () => {
    const result = parseStaffForm(form({ display_name: 'Hina', role: 'owner', phone: '' }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.phone).toMatch(/owner needs their own Commotion account/);
  });

  it('rejects a number that is not a +92 mobile, with the app wording', () => {
    const result = parseStaffForm(
      form({ display_name: 'Hina', role: 'barista', phone: '4212345' }),
    );
    expect(!result.ok && result.errors.phone).toBe('Type 10 digits starting with 3.');
  });

  it('needs a display name of up to 40 characters', () => {
    const empty = parseStaffForm(form({ display_name: '', role: 'barista' }));
    expect(!empty.ok && empty.errors.display_name).toMatch(/^Enter the name/);
    const long = parseStaffForm(form({ display_name: 'x'.repeat(41), role: 'barista' }));
    expect(!long.ok && long.errors.display_name).toMatch(/40 characters/);
  });

  it('rejects an unknown role', () => {
    const result = parseStaffForm(form({ display_name: 'Bilal', role: 'manager' }));
    expect(!result.ok && result.errors.role).toBe('Choose owner or barista.');
  });
});

describe('parsePin', () => {
  it.each(['0000', '4821', ' 4821 '])('accepts %j', (pin) => {
    expect(parsePin(form({ pin })).ok).toBe(true);
  });

  it.each(['', '123', '12345', '12a4', '١٢٣٤'])('rejects %j', (pin) => {
    expect(parsePin(form({ pin }))).toEqual({
      ok: false,
      errors: { pin: 'A PIN is exactly 4 digits.' },
    });
  });
});
