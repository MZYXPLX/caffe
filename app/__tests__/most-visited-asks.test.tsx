// When "Most visited this month" (12.24) is asked for (data/useDoor, data/useData): never as the app starts,
// only with a screen of it in front, and not again while the last answer holds: an hour, and never past 6 in
// the morning in Lahore, when the list moves.
import { act, renderHook } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';

import { liveSaved } from '../src/data/live/keptCopies';
import type { MostVisited } from '../src/data/types/door';
import { useMostVisited, visitedHolds } from '../src/data/useDoor';
import { forgetConnectionForTests, setWorldConnection } from '../src/lib/connection';
import { lahoreMoment } from '../src/lib/lahore';
import { OnScreen, type ScreenFocus } from '../src/lib/onScreen';
import { clearSaved, forgetSavedForTests } from '../src/lib/savedReads';
import * as session from '../src/lib/savedSession';

const mockAsk = jest.fn<Promise<MostVisited | null>, []>();
const mockTopics = new Set<() => void>();
jest.mock('../src/data/active', () => ({
  dataSource: () => ({
    watch: (_topics: string[], call: () => void) => {
      mockTopics.add(call);
      return () => mockTopics.delete(call);
    },
    now: () => new Date(),
    door: { mostVisited: mockAsk },
    saved: jest.requireActual<typeof import('../src/data/live/keptCopies')>(
      '../src/data/live/keptCopies',
    ).liveSaved,
  }),
}));

const at = (hour: number, minute = 0, date = 20) => lahoreMoment(2027, 0, date, hour, minute);
const list = (guests: number): MostVisited => ({
  month: '2027-01',
  communities: [
    {
      id: 'c1',
      name: 'Reading Room',
      kind: 'Book circle',
      initials: 'RR',
      events: 2,
      guests,
      yours: false,
    },
  ],
});

/** A tab that is in front or under another one. */
let focused: boolean;
const shows = new Set<() => void>();
const screenFocus: ScreenFocus = {
  isFocused: () => focused,
  onFocus: (call) => {
    shows.add(call);
    return () => shows.delete(call);
  },
  markOld: () => () => {},
  drawsLine: () => () => {},
};
const wrapper = ({ children }: PropsWithChildren) => (
  <OnScreen.Provider value={screenFocus}>{children}</OnScreen.Provider>
);
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(20)));
async function open() {
  const hook = await renderHook(() => useMostVisited(), { wrapper });
  await settle();
  return hook;
}
async function comesInFront() {
  focused = true;
  await act(async () => shows.forEach((call) => call()));
  await settle();
}
const guests = ({ result }: Awaited<ReturnType<typeof open>>) =>
  result.current.status === 'ready' ? result.current.data?.communities[0]?.guests : undefined;

beforeEach(async () => {
  jest.useFakeTimers({ now: at(15) });
  jest.spyOn(session, 'storedUserId').mockResolvedValue('ayesha');
  setWorldConnection(true);
  focused = true;
  shows.clear();
  mockTopics.clear();
  mockAsk.mockReset().mockResolvedValue(list(10));
  forgetSavedForTests();
  await clearSaved();
});
afterEach(() => {
  forgetConnectionForTests();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('holds for an hour, and never past 6 in the morning in Lahore', () => {
  expect(visitedHolds(at(15), at(15, 59))).toBe(true);
  expect(visitedHolds(at(15), at(16))).toBe(false);
  expect(visitedHolds(at(5, 50), at(5, 59))).toBe(true);
  expect(visitedHolds(at(5, 50), at(6))).toBe(false);
  expect(visitedHolds(at(6), at(6, 30))).toBe(true);
  // Before 6 the morning is yesterday's, also right after midnight.
  expect(visitedHolds(at(23, 40, 19), at(0, 20))).toBe(true);
  // The phone's clock was set back.
  expect(visitedHolds(at(16), at(15))).toBe(false);
});

it('is not asked for while another tab is in front', async () => {
  focused = false;
  const tab = await open();
  expect(mockAsk).not.toHaveBeenCalled();
  await comesInFront();
  expect(mockAsk).toHaveBeenCalledTimes(1);
  expect(guests(tab)).toBe(10);
});

it('is kept: the page of all of them asks nothing, and an hour later it asks once', async () => {
  const tab = await open();
  await act(async () => jest.setSystemTime(at(15, 40)));
  const page = await open();
  expect(page.result.current).toEqual({ status: 'ready', data: list(10) });
  await comesInFront();
  expect(mockAsk).toHaveBeenCalledTimes(1);
  await page.unmount();

  mockAsk.mockResolvedValue(list(12));
  await act(async () => jest.setSystemTime(at(16, 1)));
  await comesInFront();
  expect(mockAsk).toHaveBeenCalledTimes(2);
  expect(guests(tab)).toBe(12);
});

it('shows the kept one at once while it asks after 6 in the morning', async () => {
  jest.setSystemTime(at(5, 50));
  await (await open()).unmount();
  jest.setSystemTime(at(6, 5));
  let answer = (_: MostVisited) => {};
  mockAsk.mockReturnValue(new Promise((done) => (answer = done)));
  const tab = await open();
  expect(mockAsk).toHaveBeenCalledTimes(2);
  expect(tab.result.current).toMatchObject({ status: 'ready', updating: true });
  await act(async () => answer(list(14)));
  await settle();
  expect(guests(tab)).toBe(14);
});

it('asks nothing when something of the account changes, and at once for another person', async () => {
  const tab = await open();
  await act(async () => mockTopics.forEach((call) => call()));
  await settle();
  expect(mockAsk).toHaveBeenCalledTimes(1);
  jest.spyOn(session, 'storedUserId').mockResolvedValue('hina');
  mockAsk.mockResolvedValue(list(11));
  await act(async () => mockTopics.forEach((call) => call()));
  await settle();
  expect(mockAsk).toHaveBeenCalledTimes(2);
  expect(guests(tab)).toBe(11);
  expect((await liveSaved.read('mostVisited'))?.data).toEqual(list(11));
});

it('says how old it is without internet, and holds again once it is back', async () => {
  const tab = await open();
  await act(async () => setWorldConnection(false));
  await settle();
  expect(tab.result.current).toMatchObject({ status: 'ready', asOf: expect.any(Number) });
  await act(async () => setWorldConnection(true));
  await act(async () => void (await jest.advanceTimersByTimeAsync(5000)));
  expect(tab.result.current).toEqual({ status: 'ready', data: list(10) });
  expect(mockAsk).toHaveBeenCalledTimes(1);
});
