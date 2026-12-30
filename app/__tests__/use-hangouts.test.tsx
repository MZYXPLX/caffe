// How a screen reads the hangouts (data/useHangouts): one that is on now is asked for again every minute
// and when the app comes back, goes the moment it is over, and is not there while that is not known.
import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { hangoutOf, hangoutPageOf, type HangoutPageJson } from '../src/data/live/hangouts';
import type { HangoutsTab, NearHangouts } from '../src/data/types/hangouts';
import { useHangoutPage, useHangoutsTab, useNearHangouts } from '../src/data/useHangouts';
import { NOW_AGAIN_MS, NOW_OLD_MS } from '../src/data/useTimeAt';

const mockTab = jest.fn();
const mockPage = jest.fn();
const mockNear = jest.fn();
let mockOnline = true;
const mockReaders = new Set<() => void>();
const mockTell = () => mockReaders.forEach((read) => read());
jest.mock('../src/data/active', () => ({
  dataSource: () => ({
    watch: (_topics: string[], read: () => void) => {
      mockReaders.add(read);
      return () => mockReaders.delete(read);
    },
    now: () => new Date(),
    hangouts: { tab: mockTab, page: mockPage, near: mockNear, refresh: mockTell },
  }),
}));
jest.mock('../src/lib/connection', () => ({
  ...jest.requireActual('../src/lib/connection'),
  useOnline: () => mockOnline,
  onBackOnline: () => () => {},
}));

const START = Date.parse('2027-01-24T10:00:00Z');
const inMinutes = (minutes: number) => new Date(START + minutes * 60_000).toISOString();
const json = (some: Partial<HangoutPageJson> = {}): HangoutPageJson => ({
  id: 'walk',
  title: 'A walk',
  verify: false,
  now: false,
  status: 'coming',
  until: null,
  where: null,
  coming: null,
  day: '2027-01-25',
  area: 'Gulberg III',
  city: 'Lahore',
  mine: { status: 'going' },
  button: { kind: 'youAreGoing' },
  starts_at: inMinutes(1500),
  women_only: false,
  people: 4,
  going: 1,
  places_left: 3,
  starter: null,
  ...some,
});
const onNow = (id: string, minutes: number, some: Partial<HangoutPageJson> = {}) =>
  json({ id, now: true, status: 'on', until: inMinutes(minutes), where: 'Fernhouse', ...some });
const tab = (some: Partial<HangoutsTab> = {}): HangoutsTab => ({
  access: 'ok',
  own: null,
  ownNow: 'mine',
  onNow: [
    hangoutOf(onNow('mine', 90, { mine: { status: 'starter' } })),
    hangoutOf(onNow('omars', 1.5, { mine: { status: 'none' } })),
  ],
  yours: [hangoutOf(json({ where: 'The old gate' }))],
  open: [],
  ...some,
});
const near: NearHangouts = {
  access: 'ok',
  groups: [{ group: 'Gulberg', areas: ['Gulberg III'] }],
  hangouts: tab().onNow.map((h) => ({ ...h, group: 'Gulberg' })),
  events: [],
};

async function pass(ms: number) {
  for (let left = ms; left > 0; left -= 10_000)
    await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(left, 10_000))));
}
/** Comes back to the front. */
const listeners = new Set<(state: string) => void>();
const front = () => act(async () => listeners.forEach((listener) => listener('active')));

beforeEach(() => {
  jest.useFakeTimers({ now: START });
  Object.assign(AppState, { currentState: 'active' });
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, listener: never) => {
    listeners.add(listener);
    return { remove: () => listeners.delete(listener) };
  }) as never);
  mockOnline = true;
  mockTab.mockReset().mockResolvedValue(tab());
  mockPage.mockReset();
  mockNear.mockReset().mockResolvedValue(near);
});
afterEach(() => {
  jest.useRealTimers();
  listeners.clear();
});

describe('the tab', () => {
  const read = async () => {
    const hook = await renderHook(() => {
      const loaded = useHangoutsTab();
      return loaded.status === 'ready' ? loaded.data : null;
    });
    await pass(10);
    return hook;
  };

  it('asks again every minute while one is on, and when the app comes back', async () => {
    await read();
    await pass(NOW_AGAIN_MS);
    expect(mockTab).toHaveBeenCalledTimes(2);
    await front();
    expect(mockTab).toHaveBeenCalledTimes(3);
    mockTab.mockResolvedValue(tab({ ownNow: null, onNow: [] }));
    await pass(NOW_AGAIN_MS);
    const asked = mockTab.mock.calls.length;
    await pass(3 * NOW_AGAIN_MS);
    expect(mockTab).toHaveBeenCalledTimes(asked);
  });

  it('drops one the moment it is over, between two answers', async () => {
    const { result } = await read();
    await pass(NOW_AGAIN_MS);
    expect(result.current?.onNow.map((h) => h.id)).toEqual(['mine', 'omars']);
    await pass(30_000);
    expect(mockTab).toHaveBeenCalledTimes(2);
    expect(result.current).toMatchObject({ ownNow: 'mine', onNow: [{ id: 'mine' }] });
  });

  it('has none that is on, and says nowhere, without internet or when the answer is old', async () => {
    const { result, rerender } = await read();
    expect(result.current?.yours[0]?.where).toBe('The old gate');
    mockOnline = false;
    await rerender({});
    const gone = { ownNow: null, onNow: [], yours: [{ id: 'walk', where: null }] };
    expect(result.current).toMatchObject(gone);
    mockOnline = true;
    await rerender({});
    expect(result.current?.onNow).toHaveLength(2);
    mockTab.mockRejectedValue(new Error('no'));
    await pass(NOW_OLD_MS + NOW_AGAIN_MS);
    expect(result.current).toMatchObject(gone);
  });
});

describe('the page', () => {
  const read = async () => {
    const hook = await renderHook(() => useHangoutPage('omars'));
    await pass(10);
    return hook;
  };
  const place = { kind: 'elsewhere', name: 'Fernhouse' } as const;

  it('is over at its time, and the place is gone but for its starter', async () => {
    mockPage.mockImplementation(async () =>
      hangoutPageOf(onNow('omars', 1.5, { place, mine: { status: 'going' } })),
    );
    const { result } = await read();
    expect(result.current).toMatchObject({ status: 'ready', data: { status: 'on', place } });
    await pass(90_000);
    expect(result.current).toMatchObject({
      status: 'ready',
      data: { status: 'over', button: 'over', place: null, where: null },
    });
  });

  it('is gone at its time for whoever was not in it and had not asked', async () => {
    mockPage.mockImplementation(async () =>
      hangoutPageOf(onNow('omars', 1.5, { place, mine: { status: 'none' } })),
    );
    const { result } = await read();
    await pass(90_000);
    expect(result.current).toMatchObject({ status: 'ready', data: null });
  });

  it('of one that is on has failed without internet; a planned one stays', async () => {
    mockPage.mockResolvedValue(hangoutPageOf(onNow('omars', 90, { place })));
    const { result, rerender } = await read();
    mockOnline = false;
    await rerender({});
    expect(result.current).toEqual({ status: 'error' });
    mockPage.mockResolvedValue(hangoutPageOf(json({ place })));
    mockOnline = true;
    await act(async () => mockTell());
    mockOnline = false;
    await rerender({});
    expect(result.current).toMatchObject({ status: 'ready', data: { id: 'walk', place } });
  });
});

describe('what is on around here', () => {
  const read = async (on = true) => {
    const hook = await renderHook(() => useNearHangouts(on));
    await pass(10);
    return hook;
  };

  it('asks once a minute, and drops one that is over', async () => {
    const { result } = await read();
    expect(result.current).toEqual(near);
    await pass(NOW_AGAIN_MS + 30_000);
    expect(mockNear).toHaveBeenCalledTimes(2);
    expect(result.current?.hangouts.map((h) => h.id)).toEqual(['mine']);
  });

  it('is nothing at all without internet, with an old answer, signed out or off', async () => {
    const { result, rerender } = await read();
    mockOnline = false;
    await rerender({});
    expect(result.current).toBeNull();
    mockOnline = true;
    mockNear.mockReturnValue(new Promise(() => {}));
    await pass(NOW_OLD_MS + NOW_AGAIN_MS);
    expect(result.current).toBeNull();
    mockNear.mockResolvedValue(null);
    expect((await read()).result.current).toBeNull();
    mockNear.mockClear();
    expect((await read(false)).result.current).toBeNull();
    expect(mockNear).not.toHaveBeenCalled();
  });
});
