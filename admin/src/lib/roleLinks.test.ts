import { describe, expect, it } from 'vitest';

import { bannedIds } from './bans';
import { linkErrorMessage, linkPlace, parseLinkForm } from './roleLinks';
import { form } from './validation/testForm';

describe('parseLinkForm', () => {
  it('has one role for an owner and for the team, whatever is sent', () => {
    expect(parseLinkForm(form({ name: ' Hina ', role: 'team' }), 'cafe')).toEqual({
      ok: true,
      data: { name: 'Hina', role: 'owner' },
    });
    expect(parseLinkForm(form({ name: 'Hina' }), 'team')).toEqual({
      ok: true,
      data: { name: 'Hina', role: 'team' },
    });
  });

  it('takes only the roles that go with the place', () => {
    const result = parseLinkForm(form({ name: 'Hina', role: 'co-host' }), 'community');
    expect(result.ok && result.data.role).toBe('co-host');
    expect(parseLinkForm(form({ name: 'Hina', role: 'owner' }), 'community')).toEqual({
      ok: false,
      errors: { role: 'Choose a role.' },
    });
    expect(parseLinkForm(form({ name: 'Bilal', role: 'team' }), 'staff').ok).toBe(false);
  });

  it('needs a name of up to 40 characters, as the server does', () => {
    expect(parseLinkForm(form({ name: '' }), 'team')).toEqual({
      ok: false,
      errors: { name: 'Enter a name.' },
    });
    expect(parseLinkForm(form({ name: 'x'.repeat(40) }), 'team').ok).toBe(true);
    expect(parseLinkForm(form({ name: 'x'.repeat(41) }), 'team').ok).toBe(false);
  });
});

describe('linkPlace', () => {
  it('sends only the place the role goes with', () => {
    expect(linkPlace({ kind: 'cafe', cafeId: 'c' })).toEqual({ p_cafe_id: 'c' });
    expect(linkPlace({ kind: 'staff', cafeId: 'c', staffId: 's' })).toEqual({
      p_cafe_id: 'c',
      p_staff_id: 's',
    });
    expect(linkPlace({ kind: 'community', communityId: 'm' })).toEqual({ p_community_id: 'm' });
    expect(linkPlace({ kind: 'team' })).toEqual({});
  });
});

describe('linkErrorMessage', () => {
  it('reads name_taken as a name at the café, not as a community', () => {
    expect(linkErrorMessage({ code: 'CF103', details: 'name_taken' })).toMatch(/at this café/);
    expect(linkErrorMessage({ code: '23505', details: 'name_taken' })).toMatch(/community/);
  });

  it('explains a full community, a link that is closed and one that is gone', () => {
    expect(linkErrorMessage({ code: 'CF103', details: 'full' })).toMatch(/most it can have/);
    expect(linkErrorMessage({ code: '55000', details: 'closed' })).toMatch(/in the meantime/);
    expect(linkErrorMessage({ code: 'P0002', details: 'not_found' })).toMatch(/no longer exists/);
    expect(linkErrorMessage({ code: '42501' })).toBe('Your account is not allowed to do that.');
  });
});

describe('bannedIds', () => {
  it('reads the people from team_bans', () => {
    expect(bannedIds([{ person_id: 'a' }, { person_id: 'b' }])).toEqual(new Set(['a', 'b']));
    expect(bannedIds(null)).toEqual(new Set());
  });
});
