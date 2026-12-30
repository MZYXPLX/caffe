import { describe, expect, it } from 'vitest';

import {
  cancelConfirm,
  cancelledLine,
  cancelRefusal,
  eventStateLabel,
  parseCancellation,
  REASON_MAX,
  type TeamEventDetail,
} from './events';

const event: TeamEventDetail = {
  id: 'a',
  title: 'Sunday reading',
  state: 'confirmed',
  community: { id: 'c', name: 'Margin Notes' },
  cafe: { id: 'f', name: 'Fernhouse', area: 'Gulberg', city: 'Lahore', has_card: false },
  starts_at: '2027-01-03T12:00:00Z',
  ends_at: '2027-01-03T14:00:00Z',
  going: 5,
  capacity: 12,
  price: null,
  run_left: null,
  hosts: [],
  by_team: false,
  description: '',
  audience: 'open',
  approval: false,
  walk_ins: false,
  address: '',
  waitlist: 1,
  asking: 0,
  paying: 0,
  run: [],
  cancelled: null,
};

const form = (values: Record<string, string>) => {
  const data = new FormData();
  Object.entries(values).forEach(([key, value]) => data.set(key, value));
  return data;
};

describe('events for the team', () => {
  it('writes the states in plain words', () => {
    expect(eventStateLabel('confirmed')).toBe('Live');
    expect(eventStateLabel('requested')).toBe('Waiting for the café');
    expect(eventStateLabel('cancelled')).toBe('Cancelled');
  });

  it('says how many are told before cancelling one', () => {
    const asked = cancelConfirm(event, false);
    expect(asked).toContain('6 people going or waiting are told.');
    expect(asked).toContain('The hosts are told too, and read your reason.');
    expect(asked).not.toContain('refund');
    expect(cancelConfirm({ ...event, going: 0, waitlist: 0 }, false)).toContain('no guest is told');
    expect(cancelConfirm({ ...event, going: 1, waitlist: 0 }, false)).toContain(
      '1 person going or waiting is told.',
    );
  });

  it('counts only what is left of a run', () => {
    const run: TeamEventDetail['run'] = [
      { id: '1', starts_at: event.starts_at, state: 'done', going: 9 },
      { id: 'a', starts_at: event.starts_at, state: 'confirmed', going: 5 },
      { id: '3', starts_at: event.starts_at, state: 'requested', going: 0 },
    ];
    const asked = cancelConfirm({ ...event, run, run_left: 2 }, true);
    expect(asked).toContain('Cancel all 2 events left in this run?');
    expect(asked).toContain('5 places are taken between them.');
  });

  it('says that the hosts of a paid event get the list of who paid', () => {
    expect(cancelConfirm({ ...event, price: 500 }, false)).toContain('the list of who paid');
  });

  it('needs a reason of the length the server allows', () => {
    expect(parseCancellation(form({}))).toEqual({ ok: false, errors: { reason: 'Say why.' } });
    expect(parseCancellation(form({ reason: 'x'.repeat(REASON_MAX + 1) })).ok).toBe(false);
    expect(parseCancellation(form({ reason: ' The café asked us. ', which: 'run' }))).toEqual({
      ok: true,
      data: { reason: 'The café asked us.', wholeRun: true },
    });
    expect(parseCancellation(form({ reason: 'x'.repeat(REASON_MAX) }))).toMatchObject({
      data: { wholeRun: false },
    });
  });

  it('puts a refusal in plain words', () => {
    expect(cancelRefusal({ code: '55000', details: 'no_change' })).toContain('cancelled already');
    expect(cancelRefusal({ code: 'CF011', details: 'not_open' })).toContain('is over');
    expect(cancelRefusal({ code: '22023', details: 'reason' })).toContain('1 to 300');
    expect(cancelRefusal({ code: '42501' })).toBe('Your account is not allowed to do that.');
  });

  it('says who cancelled', () => {
    const at = '2026-12-31T09:00:00Z';
    const base = { at, by_id: null, reason: null };
    expect(cancelledLine({ ...base, by_team: true, by: 'Example' })).toBe(
      'Cancelled by the Commotion team (Example), 31 Dec 2026, 2:00 pm',
    );
    expect(cancelledLine({ ...base, by_team: false, by: null })).toContain('somebody who left');
  });
});
