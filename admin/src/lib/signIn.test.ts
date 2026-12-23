import { describe, expect, it } from 'vitest';

import { accessOf, isWhy, readCode, whyCode, whyCopy, whyRefused } from './signIn';

describe('accessOf', () => {
  it('lets in only a plain yes', () => {
    expect(accessOf(true, null)).toBe('team');
    expect(accessOf(false, null)).toBe('not_on_team');
    expect(accessOf(null, null)).toBe('unknown');
    expect(accessOf('true', null)).toBe('unknown');
  });

  it('tells a banned account from a server that did not answer', () => {
    expect(accessOf(null, { code: 'CF100', details: 'banned' })).toBe('banned');
    expect(accessOf(null, { code: 'CF104', details: 'phone_off' })).toBe('unknown');
    expect(accessOf(true, { code: '' })).toBe('unknown');
  });
});

describe('whyRefused', () => {
  const why = (query: string) => whyRefused(new URLSearchParams(query));

  it('is null when the person came back with a code', () => expect(why('code=abc')).toBeNull());

  it('tells a ban from pressing Cancel, which Supabase gives the same word', () => {
    expect(why('error=access_denied&error_description=sign_up_banned')).toBe('banned');
    expect(why('error=access_denied&error_code=user_banned')).toBe('banned');
    expect(why('error=access_denied&error_description=The+user+denied')).toBe('cancelled');
    expect(why('error=access_denied&error_description=sign_up_closed')).toBe('failed');
    expect(why('error=server_error')).toBe('failed');
  });
});

describe('whyCopy', () => {
  it('has copy for its own words only', () => {
    expect(whyCopy('not_on_team')).toMatch(/not on the Commotion team/);
    expect(whyCopy('<b>hello</b>')).toBeUndefined();
    expect(whyCopy(['not_on_team'])).toBeUndefined();
    expect(isWhy('toString')).toBe(false);
  });
});

describe('readCode', () => {
  it.each([
    'K7P4-8QMX-2RTN',
    'k7p48qmx2rtn',
    ' K7P4 8QMX 2RTN ',
    'https://thecommotion.app/l/K7P48QMX2RTN',
  ])('reads %j', (typed) => expect(readCode(typed)).toBe('K7P48QMX2RTN'));

  it.each(['', 'K7P4-8QMX', 'K7P4-8QMX-2RTNN', 'K7P4-8QMX-2RT0', 'K7P4-8QMX-2RTI'])(
    'refuses %j',
    (typed) => expect(readCode(typed)).toBeNull(),
  );
});

describe('whyCode', () => {
  it('says what was wrong with a code', () => {
    expect(whyCode({ code: 'CF102', details: 'wrong' })).toBe('code_wrong');
    expect(whyCode({ code: 'CF102', details: 'used' })).toBe('code_used');
    expect(whyCode({ code: 'CF102', details: 'withdrawn' })).toBe('code_withdrawn');
    expect(whyCode({ code: 'CF102', details: 'expired' })).toBe('code_expired');
    expect(whyCode({ code: 'CF101', details: 'test_login' })).toBe('not_on_team');
    expect(whyCode({ code: '08006' })).toBe('failed');
  });
});
