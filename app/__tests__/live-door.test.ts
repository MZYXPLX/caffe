// The door on the server (docs/contracts/door.md), with a stand-in for Supabase: what each function is asked,
// what every answer and refusal becomes, and that nothing of somebody blocked is asked for or said.
import { liveDoor, ticketSignal } from '../src/data/live/door';
import { signalOf } from '../src/data/live/chats';
import { refusal } from '../src/data/live/eventLife';
import * as session from '../src/lib/savedSession';
import { parseRecord, parseScan } from '../src/lib/staffVisits';
import type { TypedSupabaseClient } from '../src/lib/supabase';

const EVENT = '66666666-6666-4666-8666-666666666666';
const TRY = '10000000-0000-4000-8000-000000000001';
const KEY = '20000000-0000-4000-8000-000000000002';
const event = {
  id: EVENT,
  title: 'First chapters',
  verify: false,
  status: 'confirmed',
  community: { id: 'c1', name: 'Reading Room', kind: 'Book circle' },
  day: '2026-10-15',
  area: 'Gulberg',
  mine: { status: 'going' },
  starts_at: '2026-10-15T16:00:00+00:00',
  ends_at: '2026-10-15T18:00:00+00:00',
  cafe: { id: 'cafe-1', name: 'Larkspur Coffee', short_name: 'Larkspur', area: 'Gulberg' },
  going: 14,
  capacity: 20,
  places_left: 6,
  audience: 'open',
  approval: false,
  perk: 'none',
  walk_ins: true,
  walk_in_open: false,
  ticket: true,
  in: false,
};

type Answer = { data?: unknown; error?: object };

function setUp(answers: Record<string, Answer>, me = true) {
  const rpc = jest.fn(async (name: string, _args?: object) => ({
    data: answers[name]?.data ?? null,
    error: answers[name]?.error ?? null,
  }));
  const createSignedUrls = jest.fn(async (paths: string[], _seconds: number) => ({
    data: paths.map((path) => ({ path, signedUrl: `https://files/${path}`, error: null })),
  }));
  const changed = jest.fn();
  const source = liveDoor({
    client: () =>
      ({ rpc, storage: { from: () => ({ createSignedUrls }) } }) as unknown as TypedSupabaseClient,
    signedInUser: async () => (me ? 'zara' : null),
    changed,
  });
  return { source, rpc, createSignedUrls, changed };
}

const OFFLINE = { message: 'Network request failed' };
const reading = { code: 'CT1.0A', tryId: TRY, letIn: false };

describe('the ticket', () => {
  const ready = {
    state: 'ready',
    code: 'CT1.0A',
    fresh_for: 120,
    name: 'Ayesha Rana',
    event,
    opens_at: '2026-10-15T15:30:00+00:00',
    now: '2026-10-15T15:00:00+00:00',
  };

  it('is the code, how long it shows for, whose it is and the event', async () => {
    const { source, rpc } = setUp({ open_ticket: { data: ready } });
    expect(await source.openTicket(EVENT)).toMatchObject({
      ok: true,
      ticket: {
        state: 'ready',
        code: 'CT1.0A',
        freshFor: 120,
        name: 'Ayesha Rana',
        opensAt: ready.opens_at,
        serverNow: ready.now,
        event: { id: EVENT, ticket: true, cafe: { name: 'Larkspur Coffee' } },
      },
    });
    expect(rpc.mock.calls).toEqual([['open_ticket', { p_event_id: EVENT }]]);
  });

  it('says that they are in, and since when', async () => {
    const at = '2026-10-15T16:05:00+00:00';
    const { source } = setUp({ open_ticket: { data: { state: 'in', at, event, now: at } } });
    expect(await source.openTicket(EVENT)).toMatchObject({ ok: true, ticket: { state: 'in', at } });
  });

  it.each([
    [{ code: 'CF250', details: 'no_ticket' }, 'noTicket'],
    [{ code: 'P0002', details: 'not_found' }, 'noTicket'],
    [{ code: 'CF164', details: 'verify' }, 'noTicket'],
    [{ code: 'CF251', details: 'over' }, 'over'],
    [{ code: 'CF251', details: 'cancelled' }, 'cancelled'],
    [{ code: '42501' }, 'signedOut'],
  ])('words %j as %s', async (error, why) => {
    const { source } = setUp({ open_ticket: { error } });
    expect(await source.openTicket(EVENT)).toEqual({ ok: false, why });
  });

  it('throws when nothing got there, or too many are open: the last one goes on, and it asks again', async () => {
    for (const error of [OFFLINE, { code: 'CF255', details: 'too_often' }]) {
      await expect(setUp({ open_ticket: { error } }).source.openTicket(EVENT)).rejects.toBeTruthy();
    }
    const signedOut = setUp({}, false);
    expect(await signedOut.source.openTicket(EVENT)).toEqual({ ok: false, why: 'signedOut' });
    expect(signedOut.rpc).not.toHaveBeenCalled();
  });

  it('knows whose it is from what the phone has, without the server', async () => {
    const stored = jest.spyOn(session, 'storedUserId').mockResolvedValue('ayesha');
    const { source, rpc } = setUp({});
    expect(await source.me()).toBe('ayesha');
    expect(rpc).not.toHaveBeenCalled();
    stored.mockRestore();
  });

  it('asks again and again whether they are in, and the other screens read again for it once', async () => {
    const answers = { ticket_state: { data: { in: false, at: null as string | null } } };
    const { source, changed } = setUp(answers);
    const other = EVENT.replaceAll('6', '7');
    expect(await source.ticketState(other)).toEqual({ in: false, at: null });
    expect(changed).not.toHaveBeenCalled();
    answers.ticket_state.data = { in: true, at: '2026-10-15T16:05:00+00:00' };
    await source.ticketState(other);
    await source.ticketState(other);
    expect(changed).toHaveBeenCalledTimes(1);
    await expect(
      setUp({ ticket_state: { error: OFFLINE } }).source.ticketState(other),
    ).rejects.toBeTruthy();
  });

  it('hears of its own event on the line the chats hold, and the chats of none of it', () => {
    const { source } = setUp({});
    const [mine, other] = [jest.fn(), jest.fn()];
    const stop = source.watchTicket(EVENT, mine);
    source.watchTicket('another', other);
    ticketSignal(EVENT);
    expect(mine).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    stop();
    ticketSignal(EVENT);
    expect(mine).toHaveBeenCalledTimes(1);
    expect(signalOf({ what: 'ticket', event_id: EVENT })).toBeNull();
  });
});

describe('the scan', () => {
  const scan = (data: object) => setUp({ scan_ticket: { data } });
  const COUNT = { here: 10, guests: 14 };

  it('sends the code as it is, with the id of the reading', async () => {
    const { source, rpc } = scan({ status: 'out_of_date' });
    expect(await source.scan(EVENT, reading)).toEqual({ kind: 'outOfDate' });
    await source.scan(EVENT, { ...reading, letIn: true });
    const args = { p_event_id: EVENT, p_code: 'CT1.0A', p_try: TRY };
    expect(rpc.mock.calls).toEqual([
      ['scan_ticket', { ...args, p_let_in: false }],
      ['scan_ticket', { ...args, p_let_in: true }],
    ]);
  });

  it('says who is in, with a link to the picture, and the payment nobody has confirmed', async () => {
    const guest = { name: 'Ayesha Rana', picture: 'ayesha/small.jpg' };
    const { source } = scan({ status: 'in', guest, payment: { id: 'pay-1' }, ...COUNT });
    expect(await source.scan(EVENT, reading)).toEqual({
      kind: 'in',
      guest: { name: 'Ayesha Rana', initials: 'AR', picture: 'https://files/ayesha/small.jpg' },
      payment: { id: 'pay-1' },
      ...COUNT,
    });
  });

  it('says nothing of somebody blocked, and asks for no picture', async () => {
    const { source, createSignedUrls } = scan({
      status: 'in',
      guest: null,
      payment: null,
      ...COUNT,
    });
    expect(await source.scan(EVENT, reading)).toEqual({
      kind: 'in',
      guest: null,
      payment: null,
      ...COUNT,
    });
    expect(createSignedUrls).not.toHaveBeenCalled();
  });

  it.each([
    [
      { status: 'used', at: '2026-10-15T16:05:00+00:00', ...COUNT },
      { kind: 'used', at: '2026-10-15T16:05:00+00:00', ...COUNT },
    ],
    [{ status: 'other_event' }, { kind: 'otherEvent' }],
    [
      { status: 'gave_up', can_let_in: true },
      { kind: 'gaveUp', canLetIn: true },
    ],
    [
      { status: 'gave_up', can_let_in: false },
      { kind: 'gaveUp', canLetIn: false },
    ],
    // An answer of a later server is nobody let in.
    [{ status: 'something_new' }, { kind: 'outOfDate' }],
  ])('reads %j', async (data, answer) => {
    expect(await scan(data).source.scan(EVENT, reading)).toEqual(answer);
  });

  it.each([
    [{ code: '42501', details: 'not_host' }, 'notHost'],
    [{ code: 'CF164', details: 'verify' }, 'notHost'],
    [{ code: 'CF251', details: 'not_yet' }, 'notYet'],
    [{ code: 'CF251', details: 'over' }, 'over'],
    [{ code: 'CF251', details: 'cancelled' }, 'cancelled'],
  ])('words %j as %s', async (error, why) => {
    const { source } = setUp({ scan_ticket: { error } });
    expect(await source.scan(EVENT, reading)).toEqual({ kind: 'closed', why });
  });

  it('throws when no answer came, so that it is asked again', async () => {
    const { source } = setUp({ scan_ticket: { error: OFFLINE } });
    await expect(source.scan(EVENT, reading)).rejects.toBeTruthy();
  });
});

describe('the list by hand', () => {
  const door = {
    event,
    opens_at: '2026-10-15T15:30:00+00:00',
    marks_until: '2026-10-16T18:00:00+00:00',
    here: 1,
    guests: 3,
    people: [
      { key: KEY, name: 'Bilal Ahmed', picture: 'bilal/small.jpg', how: null, at: null },
      { key: 'k2', name: null, picture: null, how: null, at: null },
      { key: 'k3', name: 'Hina Noor', picture: null, how: 'scan', at: '2026-10-15T16:05:00+00:00' },
    ],
    now: '2026-10-15T16:10:00+00:00',
  };

  it('has everybody with a place, in the server’s order, and "Guest with a ticket" with nothing', async () => {
    const { source, createSignedUrls } = setUp({ event_door: { data: door } });
    expect(await source.door(EVENT)).toMatchObject({
      opensAt: door.opens_at,
      marksUntil: door.marks_until,
      here: 1,
      guests: 3,
      people: [
        { key: KEY, name: 'Bilal Ahmed', initials: 'BA', picture: 'https://files/bilal/small.jpg' },
        { key: 'k2', name: null, initials: null, picture: null },
        { key: 'k3', name: 'Hina Noor', initials: 'HN', picture: null, how: 'scan' },
      ],
    });
    expect(createSignedUrls.mock.calls.map(([paths]) => paths)).toEqual([['bilal/small.jpg']]);
  });

  it('marks, and takes a mark back', async () => {
    const at = '2026-10-15T16:20:00+00:00';
    const { source, rpc } = setUp({
      mark_guest: { data: { how: 'hand', at, here: 2, guests: 3 } },
    });
    expect(await source.mark(EVENT, KEY, true)).toEqual({
      ok: true,
      how: 'hand',
      at,
      here: 2,
      guests: 3,
    });
    expect(rpc.mock.calls).toEqual([
      ['mark_guest', { p_event_id: EVENT, p_key: KEY, p_came: true }],
    ]);
  });

  it.each([
    [{ code: 'CF253', details: 'scanned' }, 'scanned'],
    [{ code: 'CF252', details: 'marks_closed' }, 'closed'],
    [{ code: 'CF251', details: 'not_yet' }, 'closed'],
    [{ code: 'CF254', details: 'no_place' }, 'gone'],
    [{ code: '42501', details: 'not_host' }, 'notHost'],
  ])('words %j as %s', async (error, why) => {
    const { source } = setUp({ mark_guest: { error } });
    expect(await source.mark(EVENT, KEY, true)).toEqual({ ok: false, why });
  });

  it('is nothing for somebody who runs no such event, and the count neither', async () => {
    const error = { code: '42501', details: 'not_host' };
    const { source } = setUp({ event_door: { error }, event_door_count: { error } });
    expect(await source.door(EVENT)).toBeNull();
    expect(await source.doorCount(EVENT)).toBeNull();
    const lost = setUp({ event_door: { error: OFFLINE }, event_door_count: { error: OFFLINE } });
    await expect(lost.source.door(EVENT)).rejects.toBeTruthy();
    await expect(lost.source.doorCount(EVENT)).rejects.toBeTruthy();
  });
});

it('ranks the communities as the server does (12.24)', async () => {
  const rows = [
    { id: 'c1', name: 'Reading Room', kind: 'Book circle', mark: null, events: 3, guests: 41 },
    { id: 'c2', name: 'Canal Run', kind: 'Run crew', mark: 'x.jpg', events: 1, guests: 12 },
  ].map((row, i) => ({ ...row, yours: i === 1 }));
  const { source, rpc } = setUp({
    most_visited: { data: { month: '2026-10', communities: rows } },
  });
  expect(await source.mostVisited()).toEqual({
    month: '2026-10',
    communities: [
      {
        id: 'c1',
        name: 'Reading Room',
        kind: 'Book circle',
        initials: 'RR',
        events: 3,
        guests: 41,
        yours: false,
      },
      {
        id: 'c2',
        name: 'Canal Run',
        kind: 'Run crew',
        initials: 'CR',
        events: 1,
        guests: 12,
        yours: true,
      },
    ],
  });
  expect(rpc.mock.calls).toEqual([['most_visited']]);
  expect(await setUp({}, false).source.mostVisited()).toBeNull();
});

it('has the word for a place that is not given back after the scan', () => {
  expect(refusal({ code: 'CF253', details: 'scanned' })).toEqual({ ok: false, reason: 'scanned' });
});

describe('the double punch at the counter', () => {
  const person = {
    customer: { id: 'u1', display_name: 'Ayesha Rana' },
    card: { brand_name: 'Larkspur', slots: 8, punches: 3, rewards: [] },
  };
  const scan = {
    status: 'ok',
    ...person,
    is_staff_here: false,
    already_recorded: false,
    max_drinks: 20,
  };
  const evening = {
    id: EVENT,
    title: 'First chapters',
    community_id: 'c1',
    community_name: 'Reading Room',
    kind: 'Book circle',
    mark: null,
    doubled_left: 2,
  };

  it('is on the scan with what is left of the 3 drinks', () => {
    expect(parseScan({ ...scan, event: evening })).toMatchObject({
      status: 'ok',
      event: {
        id: EVENT,
        title: 'First chapters',
        communityId: 'c1',
        communityName: 'Reading Room',
        initials: 'RR',
        doubledLeft: 2,
      },
    });
    for (const event of [null, undefined, { ...evening, doubled_left: 0 }]) {
      const read = parseScan({ ...scan, event });
      expect(read).toMatchObject({ status: 'ok' });
      expect(read).not.toHaveProperty('event');
    }
  });

  it('is on the answer with how many drinks got 2 punches', () => {
    const answer = {
      status: 'recorded',
      repeat: false,
      visit_id: TRY,
      ...person,
      drinks: 5,
      punches_added: 7,
      rewards_created: [],
      xp_added: 30,
    };
    const event = { title: 'First chapters', doubled: 2, bonus_punches: 2 };
    expect(parseRecord({ ...answer, event })).toMatchObject({
      punchesAdded: 7,
      event: { title: 'First chapters', doubled: 2, bonusPunches: 2 },
    });
    expect(parseRecord({ ...answer, event: null })).not.toHaveProperty('event');
  });
});
