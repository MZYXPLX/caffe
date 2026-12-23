import { describe, expect, it } from 'vitest';

import { parseCommunityForm } from './community';
import { form } from './testForm';

const good = {
  name: ' The Reading Room ',
  slug: 'reading-room',
  kind: 'Book circle',
  tag: 'Books',
  area: 'Gulberg III',
  often: 'Every Thursday',
  about: 'One book a month.\r\nNew people are welcome.',
  whatsapp: '',
};

function errorsOf(patch: Record<string, string>) {
  const result = parseCommunityForm(form({ ...good, ...patch }));
  return result.ok ? {} : result.errors;
}

describe('parseCommunityForm', () => {
  it('trims, counts a new line once and leaves out an empty link', () => {
    expect(parseCommunityForm(form(good))).toEqual({
      ok: true,
      data: {
        ...good,
        name: 'The Reading Room',
        about: 'One book a month.\nNew people are welcome.',
        whatsapp: null,
      },
    });
  });

  it('asks for every field but About and the WhatsApp link', () => {
    const result = parseCommunityForm(form({}));
    expect(result.ok ? [] : Object.keys(result.errors).sort()).toEqual(
      ['area', 'kind', 'name', 'often', 'slug', 'tag'].sort(),
    );
  });

  it('keeps to the lengths the database allows', () => {
    expect(
      errorsOf({ name: 'n'.repeat(60), kind: 'k'.repeat(40), about: 'a'.repeat(400) }),
    ).toEqual({});
    expect(
      Object.keys(errorsOf({ name: 'n'.repeat(61), kind: 'k'.repeat(41), about: 'a'.repeat(401) })),
    ).toEqual(['name', 'kind', 'about']);
  });

  it.each(['Reading-Room', 'reading room', 'reading--room', '-room', 'ab', 'a'.repeat(61), ''])(
    'refuses the link name %j',
    (slug) => expect(errorsOf({ slug }).slug).toBeTruthy(),
  );

  it('takes a WhatsApp group link, without what WhatsApp adds after it', () => {
    const link = 'https://chat.whatsapp.com/AbCdEfGhIj1234567890';
    const result = parseCommunityForm(form({ ...good, whatsapp: `${link}?mode=ems_copy` }));
    expect(result.ok && result.data.whatsapp).toBe(link);
    expect(errorsOf({ whatsapp: 'https://wa.me/923000000101' }).whatsapp).toMatch(
      /not a WhatsApp group link/,
    );
  });
});
