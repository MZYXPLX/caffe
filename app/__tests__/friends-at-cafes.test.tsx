// How a screen reads friends at a café and the person's own check-in (data/useCheckIn): asked for again
// every minute, gone the moment it is over, and nobody at all while it is not known.
import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import {
  FRIENDS_AGAIN_MS,
  FRIENDS_OLD_MS,
  useCheckIn,
  useFriendsAtCafes,
} from '../src/data/useCheckIn';
import type { FriendAtCafe } from '../src/data/types/checkIn';

const mockFriends = jest.fn();
const mockMine = jest.fn();
let mockOnline = true;
/** How far the clock is from the phone's: the invented world starts at 5 pm once it is loaded. */
let mockAheadMs = 0;
const mockClock = new Set<() => void>();
jest.mock('../src/data/active', () => ({
  dataSource: () => ({
    watch: (topics: string[], call: () => void) => {
      if (topics.includes('clock')) mockClock.add(call);
      return () => mockClock.delete(call);
    },
    now: () => new Date(Date.now() + mockAheadMs),
    checkIn: { friends: mockFriends, mine: mockMine },
  }),
}));
jest.mock('../src/lib/connection', () => ({
  ...jest.requireActual('../src/lib/connection'),
  useOnline: () => mockOnline,
  onBackOnline: () => () => {},
}));

const START = Date.parse('2027-01-24T10:00:00Z');
const cafe = { id: 'fern', name: 'Fernhouse', area: 'Gulberg III' };
const friend = (name: string, minutes: number): FriendAtCafe => ({
  person: { id: name, name, initials: name[0]!, photo: null },
  cafe,
  until: new Date(START + minutes * 60_000).toISOString(),
});
// In steps, for what is drawn after one timer sets the next.
async function pass(ms: number) {
  for (let left = ms; left > 0; left -= 10_000)
    await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(left, 10_000))));
}

beforeEach(() => {
  jest.useFakeTimers({ now: START });
  Object.assign(AppState, { currentState: 'active' });
  mockOnline = true;
  mockAheadMs = 0;
  mockClock.clear();
  mockFriends.mockReset().mockResolvedValue([friend('Hira', 90), friend('Omar', 1.5)]);
  mockMine.mockReset();
});
afterEach(() => jest.useRealTimers());

it('asks once a minute, and drops a friend whose time is over', async () => {
  const { result } = await renderHook(() => useFriendsAtCafes().map((f) => f.person.name));
  await pass(10);
  expect(result.current).toEqual(['Hira', 'Omar']);
  await pass(FRIENDS_AGAIN_MS);
  expect(mockFriends).toHaveBeenCalledTimes(2);
  // Half a minute later, between two answers.
  await pass(30_000);
  expect(mockFriends).toHaveBeenCalledTimes(2);
  expect(result.current).toEqual(['Hira']);
});

it('shows nobody once an answer fails, is late, or there is no internet', async () => {
  const { result, rerender } = await renderHook(() => useFriendsAtCafes().length);
  await pass(10);
  expect(result.current).toBe(2);
  mockFriends.mockRejectedValue(new Error('no'));
  await pass(FRIENDS_AGAIN_MS);
  expect(result.current).toBe(0);
  mockFriends.mockResolvedValue([friend('Hira', 90)]);
  await pass(FRIENDS_AGAIN_MS);
  expect(result.current).toBe(1);
  mockFriends.mockReturnValue(new Promise(() => {}));
  await pass(FRIENDS_OLD_MS);
  expect(result.current).toBe(0);
  mockFriends.mockResolvedValue([friend('Hira', 90)]);
  await pass(FRIENDS_AGAIN_MS);
  expect(result.current).toBe(1);
  mockOnline = false;
  await rerender({});
  expect(result.current).toBe(0);
});

it('asks nothing when it is off', async () => {
  const { result } = await renderHook(() => useFriendsAtCafes(false).length);
  await pass(3 * FRIENDS_AGAIN_MS);
  expect([result.current, mockFriends.mock.calls.length]).toEqual([0, 0]);
});

it("ends the person's own check-in at its time", async () => {
  const mine = { id: 'a', cafe, at: '', until: friend('x', 3).until, share: true, on: true };
  mockMine.mockResolvedValue(mine);
  const { result } = await renderHook(() => useCheckIn().loaded);
  await pass(10);
  expect(result.current).toEqual({ status: 'ready', data: mine });
  await pass(3 * 60_000);
  expect(result.current).toEqual({ status: 'ready', data: null });
});

it('asks again every minute while their hangout is on, and has none without internet', async () => {
  const hangout = { id: 'h', title: 'Coffee and a chat', waiting: 0 };
  const mine = { id: 'a', cafe, at: '', until: friend('x', 90).until, share: null, on: true };
  mockMine.mockResolvedValue({ ...mine, hangout });
  const { result, rerender } = await renderHook(() => useCheckIn().loaded);
  await pass(10);
  mockMine.mockResolvedValue({ ...mine, hangout: { ...hangout, waiting: 1 } });
  await pass(FRIENDS_AGAIN_MS);
  expect(result.current).toMatchObject({ data: { hangout: { waiting: 1 } } });
  mockOnline = false;
  await rerender({});
  expect(result.current).toEqual({ status: 'ready', data: { ...mine, hangout: null } });
  mockOnline = true;
  mockMine.mockResolvedValue({ ...mine, hangout: null });
  await pass(FRIENDS_AGAIN_MS);
  const asked = mockMine.mock.calls.length;
  await pass(3 * FRIENDS_AGAIN_MS);
  expect(mockMine).toHaveBeenCalledTimes(asked);
});

describe('a clock that is set back', () => {
  const setClock = (aheadMs: number) =>
    act(async () => {
      mockAheadMs = aheadMs;
      mockClock.forEach((call) => call());
      await jest.advanceTimersByTimeAsync(10);
    });

  // The evening: the phone says 8 pm, and the world it is loading 5 pm.
  it('shows who is there when the screen was drawn before', async () => {
    mockAheadMs = 3 * 60 * 60_000;
    const { result } = await renderHook(() => useFriendsAtCafes().map((f) => f.person.name));
    await setClock(0);
    expect(result.current).toEqual(['Hira', 'Omar']);
  });

  it('has a check-in on again that was over', async () => {
    const mine = { id: 'a', cafe, at: '', until: friend('x', 90).until, share: true, on: true };
    mockMine.mockResolvedValue(mine);
    const { result } = await renderHook(() => useCheckIn().loaded);
    await setClock(3 * 60 * 60_000);
    expect(result.current).toEqual({ status: 'ready', data: null });
    await setClock(0);
    expect(result.current).toEqual({ status: 'ready', data: mine });
  });
});
