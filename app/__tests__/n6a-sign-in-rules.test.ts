// N6a: the sign-in rules of page 6 that live in src/lib/signIn.ts.
import {
  asksNameAtStart,
  cleanName,
  NAME_MAX,
  onwardOf,
  plainCopy,
  startsOnMap,
  tripParams,
  whyOf,
} from '../src/lib/signIn';

describe('6.9 why sign-in was asked', () => {
  it('names what was tapped', () => {
    expect(plainCopy(whyOf('checkIn', undefined)).title).toBe('Sign in to check in');
    expect(plainCopy(whyOf('join', undefined)).title).toBe('Sign in to join');
    expect(plainCopy(whyOf('going', undefined)).title).toBe('Sign in to say you are going');
  });

  it('reads it from where the person was going when no reason is given', () => {
    expect(whyOf(undefined, '/check-in?cafe=grove-coffee')).toBe('checkIn');
    expect(whyOf(undefined, '/write-review/grove-coffee')).toBe('review');
    expect(whyOf(undefined, '/profile')).toBe('profile');
    expect(whyOf('nonsense', '/explore')).toBe('plain');
  });

  it('names no café or community', () => {
    const { body } = plainCopy('plain');
    expect(body).not.toMatch(/Grove|Margin/);
  });
});

describe('6.10 where a person goes once named', () => {
  it('a counter invite opens the new card (6.7)', () => {
    expect(onwardOf({ invite: 'i1', next: '/explore' })).toEqual({
      pathname: '/sign-in/welcome',
      params: { invite: 'i1' },
    });
  });

  it('a community invite opens the community, as a member (12.5)', () => {
    expect(onwardOf({ community: 'margin-notes' })).toEqual({
      pathname: '/communities/[id]',
      params: { id: 'margin-notes', welcome: '1' },
    });
  });

  it('otherwise back to what was tapped, never to sign-in again; Home when nothing', () => {
    expect(onwardOf({ next: '/check-in?cafe=grove' })).toEqual({
      pathname: '/check-in?cafe=grove',
    });
    expect(onwardOf({ next: '/sign-in' })).toBeNull();
    expect(onwardOf({ next: 'https://example.com' })).toBeNull();
    expect(onwardOf({})).toBeNull();
  });

  it('carries only the parts that are set', () => {
    expect(tripParams({ invite: 'i1', community: undefined, next: '' })).toEqual({ invite: 'i1' });
  });
});

describe('6.10 the name', () => {
  it('is tidied, empty is nothing, at most 40 characters in any alphabet', () => {
    expect(cleanName('  Ayesha   Rana ')).toBe('Ayesha Rana');
    expect(cleanName('   ')).toBeNull();
    expect(cleanName('ع'.repeat(50))).toHaveLength(NAME_MAX);
    expect(cleanName('عائشہ رانا')).toBe('عائشہ رانا');
  });

  it('is asked again at the start only for the person who closed the app on it', () => {
    const base = { startedSignedIn: true, counter: false, hasName: false, pathname: '/' };
    expect(asksNameAtStart(base)).toBe(true);
    expect(asksNameAtStart({ ...base, hasName: true })).toBe(false);
    expect(asksNameAtStart({ ...base, hasName: null })).toBe(false);
    expect(asksNameAtStart({ ...base, startedSignedIn: false })).toBe(false);
    expect(asksNameAtStart({ ...base, counter: true })).toBe(false);
    expect(asksNameAtStart({ ...base, pathname: '/sign-in/name' })).toBe(false);
    expect(asksNameAtStart({ ...base, pathname: '/preview' })).toBe(false);
    expect(asksNameAtStart({ ...base, pathname: '/explore' })).toBe(true);
  });
});

describe('6.1 opened without a link', () => {
  it('starts on the map with nobody signed in, only from Home and never on a counter phone', () => {
    expect(startsOnMap({ signedOut: true, counter: false, pathname: '/' })).toBe(true);
    expect(startsOnMap({ signedOut: false, counter: false, pathname: '/' })).toBe(false);
    expect(startsOnMap({ signedOut: true, counter: true, pathname: '/' })).toBe(false);
    expect(startsOnMap({ signedOut: true, counter: false, pathname: '/sign-in/landing' })).toBe(
      false,
    );
  });
});
