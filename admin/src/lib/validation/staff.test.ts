import { describe, expect, it } from 'vitest';

import { parsePin, parseStaffForm } from './staff';
import { form } from './testForm';

describe('parseStaffForm', () => {
  it('needs only a name for a barista', () => {
    expect(parseStaffForm(form({ display_name: ' Bilal ' }))).toEqual({
      ok: true,
      data: { display_name: 'Bilal', role: 'barista' },
    });
  });

  it('never makes an owner of somebody without an account (D44)', () => {
    const result = parseStaffForm(form({ display_name: 'Hina', role: 'owner' }));
    expect(result.ok && result.data.role).toBe('barista');
  });

  it('reads the role of somebody with an account', () => {
    const result = parseStaffForm(form({ display_name: 'Hina', role: 'owner' }), true);
    expect(result.ok && result.data.role).toBe('owner');
  });

  it('needs a display name of up to 40 characters', () => {
    const empty = parseStaffForm(form({ display_name: '', role: 'barista' }));
    expect(!empty.ok && empty.errors.display_name).toMatch(/^Enter the name/);
    const long = parseStaffForm(form({ display_name: 'x'.repeat(41), role: 'barista' }));
    expect(!long.ok && long.errors.display_name).toMatch(/40 characters/);
  });

  it('rejects an unknown role', () => {
    const result = parseStaffForm(form({ display_name: 'Bilal', role: 'manager' }), true);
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
