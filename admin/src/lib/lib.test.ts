import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { dbErrorMessage } from './dbErrors';
import { isPrivilegedKey, readSupabaseEnv } from './env';
import { parsePoint, toEwkt } from './location';

describe('location', () => {
  it('reads the hex EWKB that PostgREST returns', () => {
    // Grove Coffee in the seed: st_point(74.3436, 31.5117, 4326).
    const point = parsePoint('0101000020E6100000F5B9DA8AFD955240FB5C6DC5FE823F40');
    expect(point?.lat).toBeCloseTo(31.5117, 6);
    expect(point?.lng).toBeCloseTo(74.3436, 6);
  });

  it('reads WKT, EWKT and GeoJSON too', () => {
    expect(parsePoint('SRID=4326;POINT(74.3 31.5)')).toEqual({ lat: 31.5, lng: 74.3 });
    expect(parsePoint({ type: 'Point', coordinates: [74.3, 31.5] })).toEqual({
      lat: 31.5,
      lng: 74.3,
    });
    expect(parsePoint('not a point')).toBeNull();
    expect(parsePoint(null)).toBeNull();
  });

  it('writes EWKT with longitude first', () => {
    expect(toEwkt({ lat: 31.5117, lng: 74.3436 })).toBe('SRID=4326;POINT(74.3436 31.5117)');
  });
});

describe('env', () => {
  const jwt = (role: string) =>
    `x.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.y`;

  it('reads the URL and the publishable key', () => {
    expect(
      readSupabaseEnv({
        SUPABASE_URL: 'http://127.0.0.1:54321',
        SUPABASE_ANON_KEY: 'sb_publishable_x',
      }),
    ).toEqual({ url: 'http://127.0.0.1:54321', anonKey: 'sb_publishable_x' });
  });

  it('names what is missing', () => {
    expect(() => readSupabaseEnv({})).toThrow(/SUPABASE_URL and SUPABASE_ANON_KEY missing/);
  });

  it('refuses a service role or secret key', () => {
    expect(isPrivilegedKey('sb_secret_abc')).toBe(true);
    expect(isPrivilegedKey(jwt('service_role'))).toBe(true);
    expect(isPrivilegedKey(jwt('anon'))).toBe(false);
    expect(isPrivilegedKey('sb_publishable_abc')).toBe(false);
    expect(() =>
      readSupabaseEnv({ SUPABASE_URL: 'http://x', SUPABASE_ANON_KEY: jwt('service_role') }),
    ).toThrow(/service role/);
  });
});

describe('dbErrorMessage', () => {
  it('explains a clash of names at one café', () => {
    expect(
      dbErrorMessage({
        code: '23505',
        message: 'duplicate key value violates unique constraint "cafe_staff_cafe_name_key"',
      }),
    ).toMatch(/already has that name/);
  });

  it('explains why an organiser was not added or removed', () => {
    const copy = (code: string, details: string) =>
      dbErrorMessage({ code, message: 'for the logs', details });
    expect(copy('P0002', 'no_account')).toMatch(/sign in to the Commotion app once/);
    expect(copy('23514', 'three_already')).toMatch(/the most it can have/);
    expect(copy('23514', 'last_one')).toMatch(/only person running this community/);
    expect(copy('P0002', 'not_found')).toMatch(/no longer exists/);
  });

  it('explains a link name that is taken', () => {
    expect(
      dbErrorMessage({
        code: '23505',
        message: 'duplicate key value violates unique constraint "communities_slug_key"',
      }),
    ).toMatch(/already uses this link name/);
  });

  it('explains a refusal by row-level security', () => {
    expect(
      dbErrorMessage({ code: '42501', message: 'new row violates row-level security policy' }),
    ).toBe('Your account is not allowed to do that.');
  });

  it('explains a record that has gone, such as a counter phone', () => {
    expect(dbErrorMessage({ code: 'P0002', message: 'no such counter phone' })).toMatch(
      /no longer exists/,
    );
  });
});

describe('shared with the app', () => {
  // The admin keeps copies of the app's +92 phone rules and sign-in error copy, because Next
  // cannot import code from outside admin/. They must not drift.
  it.each(['phone.ts', 'authErrors.ts'])('%s is the same as the app/src/lib copy', (file) => {
    const read = (path: string) =>
      readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
    expect(read(`./${file}`)).toBe(read(`../../../app/src/lib/${file}`));
  });
});
