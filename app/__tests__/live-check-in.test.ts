// The check-in calls to the server (docs/contracts/check-in.md), with a stand-in for Supabase, and that
// where somebody is never gets into what the phone keeps.
import { fromCopy, withoutPlaces } from '../src/data/copies';
import { checkInRefusalOf, liveCheckIn } from '../src/data/live/checkIn';
import { liveSaved } from '../src/data/live/keptCopies';
import type { CheckIn } from '../src/data/types/checkIn';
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
};
const omar = { id: 'omar', name: 'Omar', initials: 'OF', photo: 'omar/one.jpg' };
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
  const cafesChanged = jest.fn();
  const source = liveCheckIn({
    client: () =>
      ({ rpc, storage: { from: () => ({ createSignedUrls }) } }) as unknown as TypedSupabaseClient,
    signedInUser: async () => (me ? 'ayesha' : null),
    checkInChanged,
    cafesChanged,
  });
  return { source, rpc, createSignedUrls, checkInChanged, cafesChanged };
}

it('tells the server which café, and nothing of where the phone is', async () => {
  const { source, rpc, checkInChanged } = setUp({ check_in: MINE });
  expect(await source.checkIn('cafe-1', 'one')).toEqual({ ok: true, checkIn: MINE });
  expect(rpc.mock.calls).toEqual([['check_in', { p_cafe_id: 'cafe-1', p_id: 'one' }]]);
  expect(checkInChanged).toHaveBeenCalledTimes(1);
});

it('answers about friends, leaves, and reads where the person is', async () => {
  const { source, rpc, checkInChanged } = setUp({ share_check_in: { ...MINE, share: true } });
  expect(await source.share('one', true)).toMatchObject({ ok: true, checkIn: { share: true } });
  expect(await source.leave('one')).toBeNull();
  expect(await source.mine()).toBeNull();
  expect(rpc.mock.calls).toEqual([
    ['share_check_in', { p_id: 'one', p_share: true }],
    ['leave_cafe', { p_id: 'one' }],
    ['my_check_in'],
  ]);
  expect(checkInChanged).toHaveBeenCalledTimes(2);
});

it.each([
  [{ code: '42501' }, 'signed_out'],
  [{ code: 'CF071', details: 'suspended' }, 'suspended'],
  [{ code: 'P0002', details: 'not_found' }, 'not_found'],
  [{ code: 'CF220', details: 'day_limit' }, 'day_limit'],
  [{ code: 'CF220', details: 'too_often' }, 'too_often'],
  [{ code: '55000', details: 'over' }, 'over'],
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
    { ...FRIEND, person: { ...omar, photo: 'https://files/omar/one.jpg' } },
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
