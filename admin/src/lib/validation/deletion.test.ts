import { describe, expect, it } from 'vitest';

import { dbErrorMessage } from '../dbErrors';
import {
  blockedMessage,
  lossRows,
  parseDeletionForm,
  parseFindForm,
  type FoundAccount,
} from './deletion';
import { form } from './testForm';

const losses: FoundAccount['losses'] = {
  cards: 2,
  rewards: { count: 1 },
  reviews: 0,
  communities: 3,
  events: 4,
  blocked_by: null,
};

describe('parseFindForm', () => {
  it('reads the +92 number as E.164', () => {
    expect(parseFindForm(form({ phone: '0300 0000101' }))).toEqual({
      ok: true,
      data: { phone: '+923000000101' },
    });
  });

  it.each(['', '12345', '0421234567'])('refuses %j', (phone) => {
    const result = parseFindForm(form({ phone }));
    expect(!result.ok && result.errors.phone).toBeTruthy();
  });
});

describe('parseDeletionForm', () => {
  it('takes a source and a trimmed note, which can be empty', () => {
    expect(
      parseDeletionForm(form({ source: 'email', note: ' Asked twice.\r\nAnswered. ' })),
    ).toEqual({ ok: true, data: { source: 'email', note: 'Asked twice.\nAnswered.' } });
    expect(parseDeletionForm(form({ source: 'whatsapp' }))).toEqual({
      ok: true,
      data: { source: 'whatsapp', note: '' },
    });
  });

  it('asks for the source and keeps the note to 200 characters', () => {
    const result = parseDeletionForm(form({ source: 'letter', note: 'n'.repeat(201) }));
    expect(result.ok ? [] : Object.keys(result.errors)).toEqual(['source', 'note']);
    expect(parseDeletionForm(form({ source: 'email', note: 'n'.repeat(200) })).ok).toBe(true);
  });
});

describe('what the page says', () => {
  it('lists everything that goes, zeros included', () => {
    expect(lossRows(losses).map((row) => row.count)).toEqual([2, 1, 0, 3, 4]);
  });

  it('says what to do first when someone else has to take over', () => {
    expect(blockedMessage(losses)).toBeNull();
    expect(blockedMessage({ ...losses, blocked_by: { kind: 'cafe', name: 'Test Café' } })).toMatch(
      /only owner of Test Café\. Add another owner/,
    );
    expect(
      blockedMessage({ ...losses, blocked_by: { kind: 'community', name: 'Test Circle' } }),
    ).toMatch(/only person running Test Circle\. Add another organiser/);
  });

  it.each(['only_owner', 'only_organiser'])('has words for the refusal %s', (details) => {
    expect(dbErrorMessage({ code: 'CF051', details })).toMatch(/^This account cannot be deleted/);
  });
});
