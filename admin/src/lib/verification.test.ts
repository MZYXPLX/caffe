import { describe, expect, it } from 'vitest';

import { dbErrorMessage } from './dbErrors';
import { form } from './validation/testForm';
import {
  answeredBy,
  changeLabel,
  deleteFiles,
  parseApproval,
  parseChange,
  parseDecline,
  turnsLabel,
  waitedFor,
  womanFilter,
  type DueFile,
} from './verification';

describe('what the reviewer reads', () => {
  it('says the turns in the order that was asked', () => {
    expect(turnsLabel(['straight', 'right', 'left'])).toBe(
      'Straight, then to their right, then to their left',
    );
  });

  it('says how long a person has waited', () => {
    const now = new Date('2026-12-29T12:00:00Z');
    expect(waitedFor('2026-12-29T11:59:40Z', now)).toBe('less than a minute');
    expect(waitedFor('2026-12-29T11:59:00Z', now)).toBe('1 minute');
    expect(waitedFor('2026-12-29T09:40:00Z', now)).toBe('2 hours 20 minutes');
    expect(waitedFor('2026-12-29T11:00:00Z', now)).toBe('1 hour');
    expect(waitedFor('2026-12-27T09:40:00Z', now)).toBe('2 days 2 hours');
    expect(waitedFor('2026-12-29T12:00:30Z', now)).toBe('less than a minute');
  });

  it('reads the filter from the address', () => {
    expect([womanFilter('women'), womanFilter('others'), womanFilter(undefined)]).toEqual([
      true,
      false,
      undefined,
    ]);
    expect(womanFilter(['women', 'others'])).toBeUndefined();
  });
});

describe('answering', () => {
  it('approves only with an answer about being a woman', () => {
    expect(parseApproval(form({ woman: 'yes' }))).toEqual({ ok: true, data: { woman: true } });
    expect(parseApproval(form({ woman: 'no' }))).toEqual({ ok: true, data: { woman: false } });
    expect(parseApproval(form({ woman: '' })).ok).toBe(false);
  });

  it('declines with a reason, and with words when it is something else', () => {
    expect(parseDecline(form({ reason: 'turns', note: ' Slowly,\r\nplease ' }))).toEqual({
      ok: true,
      data: { reason: 'turns', note: 'Slowly,\nplease' },
    });
    expect(parseDecline(form({ reason: '', note: '' }))).toMatchObject({
      errors: { reason: 'Choose a reason.' },
    });
    expect(parseDecline(form({ reason: 'other', note: '  ' }))).toMatchObject({
      errors: { note: 'Write what the reason is.' },
    });
    expect(parseDecline(form({ reason: 'turns', note: 'a'.repeat(301) })).ok).toBe(false);
  });

  it('has words for a request that changed meanwhile', () => {
    expect(dbErrorMessage({ code: '55000', details: 'answered' })).toContain('in the meantime');
    expect(dbErrorMessage({ code: '55000', details: 'no_video' })).toContain('missing');
  });
});

describe('deleting', () => {
  const files: DueFile[] = [
    { id: 1, bucket: 'verification-videos', path: 'p/t/video' },
    { id: 2, bucket: 'verification-pictures', path: 'p/t/picture' },
  ];

  it('counts what the server still finds, not what storage says', async () => {
    const asked: unknown[] = [];
    const left = await deleteFiles(files, {
      remove: async (bucket, paths) => {
        asked.push([bucket, paths]);
        return { error: null };
      },
      checked: async (ids) => ({ data: ids.includes(1) ? 1 : 0, error: null }),
    });
    expect(asked).toEqual([
      ['verification-videos', ['p/t/video']],
      ['verification-pictures', ['p/t/picture']],
    ]);
    expect(left).toBe(1);
  });

  it('passes a failure on, and goes on with the other bucket', async () => {
    const checked: unknown[] = [];
    const left = await deleteFiles(files, {
      remove: async (bucket) => {
        if (bucket === 'verification-videos') throw new Error('no connection');
        return { error: { message: 'refused' } };
      },
      checked: async (ids, error) => {
        checked.push([ids, error]);
        return { data: null, error: { message: 'no answer' } };
      },
    });
    expect(checked).toEqual([
      [[1], 'no connection'],
      [[2], 'refused'],
    ]);
    expect(left).toBe(2);
  });
});

describe('a decision that is changed later', () => {
  it('needs a note that fits', () => {
    expect(parseChange(form({ note: '  ' }))).toEqual({
      ok: false,
      errors: { note: 'Write why, for the rest of the team.' },
    });
    expect(parseChange(form({ note: 'a'.repeat(301) })).ok).toBe(false);
    expect(parseChange(form({ note: 'Wrong\r\nperson' }))).toEqual({
      ok: true,
      data: { note: 'Wrong\nperson' },
    });
  });

  it('says what was changed, by whom and why', () => {
    const change = {
      note: 'Wrong person',
      at: '',
      approved_at: null,
      approved_by: null,
      own: false,
    };
    expect(changeLabel({ ...change, change: 'taken_back', by: 'Sana' })).toBe(
      'Approval taken back by Sana: Wrong person',
    );
    expect(changeLabel({ ...change, change: 'not_woman', by: null })).toBe(
      'Corrected to not a woman by a former reviewer: Wrong person',
    );
  });

  it('says when somebody answered their own request', () => {
    expect(answeredBy('Sana', false)).toBe('Sana');
    expect(answeredBy('Sana', true)).toBe('Sana, on their own request');
    expect(answeredBy(null, false)).toBe('a former reviewer');
    const change = {
      note: 'Look again',
      at: '',
      approved_at: null,
      approved_by: 'Sana',
      own: true,
    };
    expect(changeLabel({ ...change, change: 'taken_back', by: 'Bilal' })).toBe(
      'Approval taken back by Bilal: Look again (they had approved their own request)',
    );
  });
});
