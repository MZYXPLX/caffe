// The check-in calls to the server (docs/contracts/check-in.md), with a stand-in for Supabase, and that
// where somebody is never gets into what the phone keeps.
import { fromCopy, withoutPlaces } from '../src/data/copies';
import { ANSWER_WAIT_MS, checkInRefusalOf, liveCheckIn } from '../src/data/live/checkIn';
import { liveSaved } from '../src/data/live/keptCopies';
import type { CheckIn } from '../src/data/types/checkIn';
import { LEAVE_WAIT_MS, leaveCafe } from '../src/lib/leaveCafe';
import { readSaved } from '../src/lib/savedReads';
import * as session from '../src/lib/savedSession';
import type { TypedSupabaseClient } from '../src/lib/supabase';

const CAFE = { id: 'cafe-1', name: 'Fernhouse', area: 'Gulberg III' };
const MINE: CheckIn = {
  id: 'one',
  cafe: CAFE,
  at: '2027-01-24T10:00:00Z',
  until: '2027-01-24T12:00:00Z',
  share: null,
  on: true,
  hangout: null,
};
const omar = { id: 'omar', name: 'Omar', initials: 'OF', picture: 'omar/one.jpg' };
const FRIEND = { person: omar, cafe: CAFE, until: '2027-01-24T11:30:00Z' };

function setUp(answers: Record<string, unknown>, error: object | null = null, me = true) {
  const rpc = jest.fn(async (name: string, _args?: object) => ({
    data: error ? null : (answers[name] ?? null),
    error,
  }));
  const createSignedUrls = jest.fn(async (paths: string[], _seconds: number) => ({
    data: paths.map((path) => ({ path, signedUrl: `https://files/${path}`, error: null })),
  }));
  const checkInChanged = jest.fn();
  const nowChanged = jest.fn();
  const cafesChanged = jest.fn();
  const source = liveCheckIn({
    client: () =>
      ({ rpc, storage: { from: () => ({ createSignedUrls }) } }) as unknown as TypedSupabaseClient,
    signedInUser: async () => (me ? 'ayesha' : null),
    checkInChanged,
    nowChanged,
    cafesChanged,
  });
  return { source, rpc, createSignedUrls, checkInChanged, nowChanged, cafesChanged };
}

it('tells the server which café, and nothing of where the phone is', async () => {
  const { source, rpc, nowChanged } = setUp({ check_in: MINE });
  expect(await source.checkIn('cafe-1', 'one')).toEqual({ ok: true, checkIn: MINE });
  expect(rpc.mock.calls).toEqual([
    ['check_in', { p_cafe_id: 'cafe-1', p_id: 'one', p_end_hangout: false }],
  ]);
  expect(nowChanged).toHaveBeenCalledTimes(1);
});

it('answers about friends, leaves, and reads where the person is', async () => {
  const { source, rpc, checkInChanged, nowChanged } = setUp({
    share_check_in: { ...MINE, share: true },
  });
  expect(await source.share('one', true)).toMatchObject({ ok: true, checkIn: { share: true } });
  expect(await source.leave('one')).toBeNull();
  expect(await source.mine()).toBeNull();
  expect(rpc.mock.calls).toEqual([
    ['share_check_in', { p_id: 'one', p_share: true, p_answer: 1 }],
    ['leave_cafe', { p_id: 'one' }],
    ['my_check_in'],
  ]);
  expect(checkInChanged).toHaveBeenCalledTimes(1);
  // Leaving ends a hangout that is on there, so the hangouts are read again too.
  expect(nowChanged).toHaveBeenCalledTimes(1);
});

it.each([
  [{ code: '42501' }, 'signed_out'],
  [{ code: 'CF071', details: 'suspended' }, 'suspended'],
  [{ code: 'P0002', details: 'not_found' }, 'not_found'],
  [{ code: 'CF220', details: 'day_limit' }, 'day_limit'],
  [{ code: 'CF220', details: 'too_often' }, 'too_often'],
  [{ code: '55000', details: 'over' }, 'over'],
  [{ code: 'CF187', details: 'hangout_on' }, 'hangout_on'],
])('words %j as %s', async (error, reason) => {
  expect(checkInRefusalOf(error)).toBe(reason);
  expect(await setUp({}, error).source.checkIn('cafe-1', 'one')).toEqual({ ok: false, reason });
});

it('reads the map again when the café is gone, and throws when nothing got there', async () => {
  const gone = setUp({}, { code: 'P0002', details: 'not_found' });
  await gone.source.checkIn('cafe-1', 'one');
  expect(gone.cafesChanged).toHaveBeenCalled();
  const offline = setUp({}, { message: 'Network request failed' });
  await expect(offline.source.checkIn('cafe-1', 'one')).rejects.toBeTruthy();
  await expect(offline.source.friends()).rejects.toBeTruthy();
  expect(offline.checkInChanged).not.toHaveBeenCalled();
});

it('gives the friends at a café, with a link to the photo and nothing else of them', async () => {
  const { source } = setUp({ friends_at_cafes: { friends: [{ ...FRIEND, secret: 1 }] } });
  expect(await source.friends()).toEqual([
    {
      ...FRIEND,
      person: { id: 'omar', name: 'Omar', initials: 'OF', photo: 'https://files/omar/one.jpg' },
    },
  ]);
});

it('asks nothing with nobody signed in', async () => {
  const { source, rpc } = setUp({}, null, false);
  expect(await source.checkIn('cafe-1', 'one')).toEqual({ ok: false, reason: 'signed_out' });
  expect([await source.mine(), await source.leave('one'), await source.friends()]).toEqual([
    null,
    null,
    null,
  ]);
  expect(rpc).not.toHaveBeenCalled();
});

describe('the answers about friends', () => {
  const sent = (rpc: jest.Mock) =>
    rpc.mock.calls
      .filter(([name]) => name === 'share_check_in')
      .map(([, args]) => [args.p_answer, args.p_share]);

  it('are counted, from the last one the server told of', async () => {
    const { source, rpc } = setUp({
      my_check_in: { ...MINE, answer: 4 },
      share_check_in: { ...MINE, share: false, answer: 5 },
    });
    expect(await source.mine()).toEqual(MINE);
    await source.share('one', false);
    await source.share('one', true);
    await source.share('two', true);
    expect(sent(rpc)).toEqual([
      [5, false],
      [6, true],
      [1, true],
    ]);
  });

  it('go one after the other, and one that hangs holds the next up for a moment only', async () => {
    jest.useFakeTimers();
    try {
      const { source, rpc } = setUp({ share_check_in: { ...MINE, share: false, answer: 2 } });
      rpc.mockImplementationOnce(() => new Promise(() => {}));
      void source.share('one', true);
      const no = source.share('one', false);
      await jest.advanceTimersByTimeAsync(ANSWER_WAIT_MS - 1);
      expect(sent(rpc)).toEqual([[1, true]]);
      await jest.advanceTimersByTimeAsync(1);
      expect(await no).toMatchObject({ ok: true, checkIn: { share: false } });
      expect(sent(rpc)).toEqual([
        [1, true],
        [2, false],
      ]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('say a no once more when another phone had answered since, and never a yes', async () => {
    const { source, rpc } = setUp({});
    const stands = (share: boolean, answer: number) =>
      rpc.mockResolvedValueOnce({ data: { ...MINE, share, answer }, error: null });
    stands(true, 3);
    stands(false, 4);
    expect(await source.share('one', false)).toMatchObject({ ok: true, checkIn: { share: false } });
    stands(false, 8);
    expect(await source.share('one', true)).toMatchObject({ ok: true, checkIn: { share: false } });
    expect(sent(rpc)).toEqual([
      [1, false],
      [4, false],
      [5, true],
    ]);
  });
});

describe('before the phone goes on without the account', () => {
  const clientWith = (rpc: jest.Mock, session: object | null = {}) =>
    ({
      rpc,
      auth: { getSession: async () => ({ data: { session } }) },
    }) as unknown as TypedSupabaseClient;

  it('leaves the café, whichever it is, and never fails', async () => {
    const rpc = jest.fn().mockRejectedValue(new Error('Network request failed'));
    await leaveCafe(clientWith(rpc));
    expect(rpc.mock.calls).toEqual([['leave_cafe']]);
  });

  it('asks nothing with nobody signed in', async () => {
    const rpc = jest.fn();
    await leaveCafe(clientWith(rpc, null));
    expect(rpc).not.toHaveBeenCalled();
  });

  it('waits a moment at most', async () => {
    jest.useFakeTimers();
    try {
      const done = jest.fn();
      void leaveCafe(clientWith(jest.fn(() => new Promise(() => {})))).then(done);
      await jest.advanceTimersByTimeAsync(LEAVE_WAIT_MS - 1);
      expect(done).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      expect(done).toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('what the phone keeps', () => {
  it('never has where somebody is, whatever answer it came in', async () => {
    const home = {
      name: 'Ayesha',
      checkIn: MINE,
      atCafes: [FRIEND],
      cafes: [{ id: 'cafe-1', here: [FRIEND] }],
    };
    const kept = {
      name: 'Ayesha',
      checkIn: null,
      atCafes: [],
      cafes: [{ id: 'cafe-1', here: [] }],
    };
    expect(withoutPlaces(home)).toEqual(kept);
    expect(fromCopy(home, true)).toEqual(kept);
    expect(withoutPlaces([FRIEND])).toEqual([]);

    jest.spyOn(session, 'storedUserId').mockResolvedValue('ayesha');
    await liveSaved.write('home', home, (await liveSaved.ticket())!);
    expect((await readSaved('home', 'ayesha'))?.data).toEqual(kept);
    jest.restoreAllMocks();
  });

  it('says nothing of whether a review is open', () => {
    const page = {
      reviewAccess: { kind: 'open', visitedAt: MINE.at, checkedIn: true, terms: null },
    };
    expect(fromCopy(page, true)).toEqual({ reviewAccess: null });
  });
});

it('asks before their hangout ends, and says so when they know it', async () => {
  const on = setUp({}, { code: 'CF187', details: 'hangout_on', hint: 'mine' });
  expect(await on.source.checkIn('cafe-2', 'two')).toEqual({
    ok: false,
    reason: 'hangout_on',
    hangoutId: 'mine',
  });
  expect(on.nowChanged).toHaveBeenCalledTimes(1);
  const { source, rpc } = setUp({ check_in: MINE });
  await source.checkIn('cafe-2', 'two', { endHangout: true });
  expect(rpc.mock.calls[0]?.[1]).toMatchObject({ p_end_hangout: true });
});

it('has the hangout that is on in the check-in', async () => {
  const hangout = { id: 'mine', title: 'Coffee and a chat', waiting: 2 };
  const { source } = setUp({ my_check_in: { ...MINE, hangout: { ...hangout, people: 3 } } });
  expect((await source.mine())?.hangout).toEqual(hangout);
});
