import { describe, expect, it } from 'vitest';

import { putBackConfirm, wasPutBack } from './deletedAccounts';

describe('putting an account back', () => {
  it('asks with the name, or without one', () => {
    expect(putBackConfirm({ name: 'Amna Example' })).toContain('of Amna Example?');
    expect(putBackConfirm({ name: null })).toContain('of this person?');
  });

  it('says what could not come back only when there is something', () => {
    expect(wasPutBack(0)).toBe('The account is back, and the person can sign in again.');
    expect(wasPutBack(1)).toContain('1 thing could not come back');
    expect(wasPutBack(3)).toContain('3 things could not come back');
  });
});
