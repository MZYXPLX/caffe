import { describe, expect, it } from 'vitest';

import { dbErrorMessage } from './dbErrors';
import {
  eventLine,
  goneSince,
  hangoutLine,
  parseTeamReason,
  personId,
  photoPaths,
  type ReportedThing,
} from './peopleReports';
import { form } from './validation/testForm';

const report = (snapshot: ReportedThing['reports'][number]['snapshot']) => ({
  id: 'r1',
  reason: 'Rude or hateful',
  note: '',
  created_at: '2026-12-23T10:00:00Z',
  answer_by: '2026-12-24T10:00:00Z',
  snapshot,
});

const person: ReportedThing = {
  kind: 'person',
  thing: 'p1',
  name: 'Example Person',
  person: { id: 'p1', name: 'Example Person', suspended: false },
  answer_by: '2026-12-24T10:00:00Z',
  overdue: false,
  unsafe: false,
  held: false,
  reports: [
    report({
      name: 'Example Person',
      photos: [
        { id: 'a', path: 'p1/a.jpg' },
        { id: 'b', path: 'p1/b.jpg' },
      ],
      prompts: [{ key: 'reading', prompt: 'I am reading', answer: 'Before' }],
    }),
    report({ name: 'Example Person', photos: [{ id: 'a', path: 'p1/a.jpg' }] }),
  ],
  page: {
    photos: [{ id: 'b', path: 'p1/b.jpg' }],
    prompts: [{ key: 'reading', prompt: 'I am reading', answer: 'After' }],
  },
};

describe('what a report shows', () => {
  it('asks for each photo once', () => {
    const photo: ReportedThing = {
      ...person,
      kind: 'photo',
      reports: [report({ name: 'Example Person', id: 'c', path: 'p1/c.jpg' })],
    };
    expect(photoPaths([person, photo])).toEqual(['p1/a.jpg', 'p1/b.jpg', 'p1/c.jpg']);
  });

  it('says what was planned, and never where', () => {
    const snapshot = {
      name: 'Example Person',
      title: 'Board games',
      starts_at: '2026-12-27T13:00:00Z',
      area: 'North Side',
      city: 'Testville',
      women_only: true,
      people: 4,
      going: 2,
    };
    expect(hangoutLine(report(snapshot))).toBe('North Side, Testville · 2 of 4 going · women only');
    expect(hangoutLine(report({ ...snapshot, area: null, women_only: false }))).toBe(
      'Testville · 2 of 4 going',
    );
  });

  it('says whose event it was, where, and for whom', () => {
    const snapshot = {
      name: 'Example evening',
      community: 'Example Circle',
      community_id: 'c1',
      cafe: 'Example Café',
      women_only: true,
    };
    expect(eventLine(report(snapshot))).toBe('Example Circle · Example Café · women only');
    expect(eventLine(report({ ...snapshot, women_only: false }))).toBe(
      'Example Circle · Example Café',
    );
    const event: ReportedThing = {
      ...person,
      kind: 'event',
      thing: 'e1',
      person: null,
      page: null,
      reports: [report(snapshot)],
    };
    expect(photoPaths([event])).toEqual([]);
  });

  it('keeps what left the page after the report', () => {
    expect(goneSince(person)).toEqual({
      photos: [{ id: 'a', path: 'p1/a.jpg' }],
      prompts: [{ key: 'reading', prompt: 'I am reading', answer: 'Before' }],
    });
    expect(goneSince({ ...person, person: null, page: null }).photos).toHaveLength(2);
  });
});

describe('whom a report is about', () => {
  const photo = report({ name: 'Example Person', id: 'c', path: 'p1/c.jpg' });

  it('is the person, also after they deleted their account', () => {
    expect(personId(person)).toBe('p1');
    expect(personId({ ...person, person: null })).toBe('p1');
    expect(personId({ ...person, kind: 'photo', thing: 'c', person: null, reports: [photo] })).toBe(
      'p1',
    );
  });

  it('is nobody when the report does not say', () => {
    expect(personId({ ...person, kind: 'message', thing: 'm1', person: null })).toBeNull();
  });
});

describe('parseTeamReason', () => {
  it('needs a reason of up to 300 characters, counting a new line once', () => {
    const reason = `${'a'.repeat(149)}\r\n${'b'.repeat(150)}`;
    expect(parseTeamReason(form({ reason, answers: 'yes' }))).toEqual({
      ok: true,
      data: { reason: reason.replace('\r\n', '\n'), answers: true },
    });
    expect(parseTeamReason(form({ reason: `${reason}c` })).ok).toBe(false);
    expect(parseTeamReason(form({ reason: ' ' })).ok).toBe(false);
  });

  it('leaves the reports open only when asked to', () => {
    expect(parseTeamReason(form({ reason: 'Rude', answers: 'no' }))).toMatchObject({
      data: { answers: false },
    });
    expect(parseTeamReason(form({ reason: 'Rude' }))).toMatchObject({ data: { answers: true } });
  });
});

it('has its own copy for what the server refuses', () => {
  expect(dbErrorMessage({ code: '55000', details: 'removed' })).toContain('photo');
  expect(dbErrorMessage({ code: '55000', details: 'already_suspended' })).toContain('suspended');
  expect(dbErrorMessage({ code: '55000', details: 'not_suspended' })).toContain('lifted');
  expect(dbErrorMessage({ code: '55000', details: 'already_banned' })).toContain('banned');
  expect(dbErrorMessage({ code: '55000', details: 'report_answered' })).toContain('answered this');
  expect(dbErrorMessage({ code: '55000', details: 'on_team' })).toContain('team');
  expect(dbErrorMessage({ code: '55000', details: 'cancelled' })).toContain('hangout');
  expect(dbErrorMessage({ code: '55000', details: 'over' })).toContain('hangout');
});
