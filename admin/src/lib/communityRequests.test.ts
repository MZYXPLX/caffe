import { describe, expect, it } from 'vitest';

import { parseApprovalForm, parseDeclineForm, suggestSlug } from './communityRequests';
import { dbErrorMessage } from './dbErrors';
import { form } from './validation/testForm';

describe('suggestSlug', () => {
  it('makes a link name out of the name', () => {
    expect(suggestSlug("Zoë's  Chess Nights!")).toBe('zoe-s-chess-nights');
    expect(suggestSlug(`${'a'.repeat(59)} b`)).toBe('a'.repeat(59));
  });

  it('suggests nothing when no letter fits', () => {
    expect(suggestSlug('شطرنج')).toBe('');
  });
});

describe('parseApprovalForm', () => {
  const good = {
    name: 'Evening Chess Nights',
    slug: 'evening-chess-nights',
    kind: 'Chess nights',
    tag: 'Games',
    area: 'Gulberg III',
    often: 'Every week',
    about: '',
    whatsapp: '',
    display_name: ' Asad K ',
  };

  it('takes the community and the name shown', () => {
    const result = parseApprovalForm(form(good));
    expect(result.ok && result.data).toMatchObject({ tag: 'Games', display_name: 'Asad K' });
  });

  it('reports what is missing from both together', () => {
    const result = parseApprovalForm(form({ ...good, area: '', display_name: '' }));
    expect(result.ok ? [] : Object.keys(result.errors)).toEqual(['area', 'display_name']);
  });
});

describe('parseDeclineForm', () => {
  it('needs a reason of up to 300 characters, counting a new line once', () => {
    const reason = `${'a'.repeat(149)}\r\n${'b'.repeat(150)}`;
    expect(parseDeclineForm(form({ reason, again: 'yes' }))).toEqual({
      ok: true,
      data: { reason: reason.replace('\r\n', '\n'), broke_rules: false },
    });
    expect(parseDeclineForm(form({ reason: `${reason}c`, again: 'yes' })).ok).toBe(false);
    expect(parseDeclineForm(form({ reason: ' ', again: 'yes' })).ok).toBe(false);
  });

  it('asks whether they can send again, and does not guess', () => {
    expect(parseDeclineForm(form({ reason: 'No', again: '' })).ok).toBe(false);
    expect(parseDeclineForm(form({ reason: 'No', again: 'no' }))).toMatchObject({
      data: { broke_rules: true },
    });
  });
});

describe('what the server refuses', () => {
  it('has its own copy', () => {
    expect(dbErrorMessage({ code: '55000', details: 'not_waiting' })).toContain('withdrawn');
    expect(dbErrorMessage({ code: '23505', details: 'name_taken' })).toContain('name');
  });
});
