// The guest's ticket on the phone (data/useTicket): the seconds left are counted with a clock nobody can set, a
// new code comes by itself, "You're in" comes by a message or by asking every 3 seconds in the hours a host
// can scan, and without internet the last one shows as saved.
import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { keptTicket } from '../src/data/keptTicket';
import type { Ticket, TicketAnswer } from '../src/data/types/door';
import { ASK_MS, RETRY_MS, useTicket } from '../src/data/useTicket';
import { forgetConnectionForTests, setWorldConnection } from '../src/lib/connection';
import { clearSaved, forgetSavedForTests } from '../src/lib/savedReads';

const mockOpen = jest.fn<Promise<TicketAnswer>, [string]>();
const mockState = jest.fn<Promise<{ in: boolean; at: string | null }>, [string]>();
const mockLine = new Set<() => void>();
const mockTopics = new Set<() => void>();
const mockSource = {
  watch: (topics: string[], call: () => void) => {
    if (topics.includes('events')) mockTopics.add(call);
    return () => mockTopics.delete(call);
  },
  now: () => new Date(),
  door: {
    me: async () => 'ayesha',
    openTicket: (id: string) => mockOpen(id),
    ticketState: (id: string) => mockState(id),
    watchTicket: (_id: string, call: () => void) => {
      mockLine.add(call);
      return () => mockLine.delete(call);
    },
  },
};
jest.mock('../src/data/active', () => ({ dataSource: () => mockSource }));

const EVENT = 'read';
// A quarter past 9 in the evening: the event is on.
const NOW = Date.parse('2026-10-15T16:15:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
const ticket = (code: string, over: Partial<Extract<Ticket, { state: 'ready' }>> = {}) =>
  ({
    state: 'ready',
    code,
    freshFor: 120,
    name: 'Ayesha Rana',
    opensAt: iso(NOW - 45 * 60_000),
    event: { id: EVENT, startsAt: iso(NOW - 15 * 60_000), endsAt: iso(NOW + 105 * 60_000) },
    ...over,
  }) as Extract<Ticket, { state: 'ready' }>;
const good = (code: string, over = {}): TicketAnswer => ({ ok: true, ticket: ticket(code, over) });

async function pass(ms: number) {
  for (let left = ms; left > 0; left -= 1000)
    await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(left, 1000))));
}
const open = async () => {
  const hook = await renderHook(() => useTicket(EVENT));
  await pass(10);
  return hook;
};
/** The app leaves the screen, and comes back. */
let appState: ((state: string) => void)[] = [];
async function goes(state: 'background' | 'active') {
  Object.assign(AppState, { currentState: state });
  await act(async () => appState.forEach((call) => call(state)));
}

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  appState = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, call: never) => {
    appState.push(call);
    return { remove: () => (appState = appState.filter((c) => c !== call)) };
  }) as never);
  Object.assign(AppState, { currentState: 'active' });
  setWorldConnection(true);
  mockLine.clear();
  mockTopics.clear();
  let n = 0;
  mockOpen.mockReset().mockImplementation(async () => good(`CT1.${(n += 1)}`));
  mockState.mockReset().mockResolvedValue({ in: false, at: null });
  forgetSavedForTests();
  await clearSaved();
});
afterEach(() => {
  forgetConnectionForTests();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const codeOf = (is: { ticket: Ticket | null }) =>
  is.ticket?.state === 'ready' ? is.ticket.code : (is.ticket?.state ?? null);

it('counts down from the moment the answer came, whatever is done to the phone’s clock', async () => {
  const { result } = await open();
  expect(result.current).toMatchObject({ secondsLeft: 120, saved: false, refused: null });
  await pass(30_000);
  expect(result.current.secondsLeft).toBe(90);
  // Somebody sets the phone an hour ahead.
  jest.setSystemTime(Date.now() + 3_600_000);
  await pass(1000);
  expect(result.current.secondsLeft).toBe(89);
  expect(mockOpen).toHaveBeenCalledTimes(1);
});

it('fetches the next code by itself after 2 minutes', async () => {
  const { result } = await open();
  expect(codeOf(result.current)).toBe('CT1.1');
  await pass(120_500);
  expect(codeOf(result.current)).toBe('CT1.2');
  expect(result.current.secondsLeft).toBe(120);
});

it('asks every 3 seconds whether they are in, only in the hours of the scan', async () => {
  mockOpen.mockResolvedValue(good('CT1.A', { opensAt: iso(NOW + 60_000) }));
  await open();
  await pass(55_000);
  expect(mockState).not.toHaveBeenCalled();
  await pass(5 * ASK_MS);
  expect(mockState.mock.calls.length).toBeGreaterThanOrEqual(3);
  expect(mockState.mock.calls.length).toBeLessThanOrEqual(5);
});

it('goes by the server’s clock for those hours when the phone’s is wrong', async () => {
  // The phone is two hours behind: by it the door is not open yet.
  jest.setSystemTime(NOW - 2 * 3_600_000);
  mockOpen.mockResolvedValue(good('CT1.A', { serverNow: iso(NOW) }));
  await open();
  await pass(ASK_MS);
  expect(mockState).toHaveBeenCalled();
});

it('does not ask while the app is away, and fetches a new code on coming back', async () => {
  const { result } = await open();
  await goes('background');
  await pass(200_000);
  expect(mockState).not.toHaveBeenCalled();
  expect(mockOpen).toHaveBeenCalledTimes(1);
  await goes('active');
  await pass(10);
  expect(codeOf(result.current)).toBe('CT1.2');
});

it('is in with the message on the person’s line, and nothing is left on the phone', async () => {
  const { result } = await open();
  expect(await keptTicket('ayesha', EVENT, NOW)).toMatchObject({ code: 'CT1.1', saved: true });
  mockState.mockResolvedValue({ in: true, at: iso(NOW) });
  await act(async () => mockLine.forEach((call) => call()));
  await pass(10);
  expect(result.current).toMatchObject({
    ticket: { state: 'in', at: iso(NOW), event: { id: EVENT } },
    secondsLeft: null,
  });
  expect(await keptTicket('ayesha', EVENT, NOW)).toBeNull();
  // No more codes, and no more questions.
  const asked = mockState.mock.calls.length;
  await pass(130_000);
  expect(mockOpen).toHaveBeenCalledTimes(1);
  expect(mockState).toHaveBeenCalledTimes(asked);
});

it('is in by asking, when the message got lost', async () => {
  const { result } = await open();
  mockState.mockRejectedValueOnce(new Error('lost')).mockResolvedValue({ in: true, at: iso(NOW) });
  await pass(2 * ASK_MS + 100);
  expect(codeOf(result.current)).toBe('in');
});

it('has a code again when a host takes the mark back', async () => {
  const { result } = await open();
  mockState.mockResolvedValue({ in: true, at: iso(NOW) });
  await act(async () => mockLine.forEach((call) => call()));
  await pass(10);
  expect(codeOf(result.current)).toBe('in');
  mockState.mockResolvedValue({ in: false, at: null });
  await act(async () => mockLine.forEach((call) => call()));
  await pass(10);
  expect(codeOf(result.current)).toBe('CT1.2');
  expect(result.current.secondsLeft).toBe(120);
});

it.each(['noTicket', 'cancelled', 'over', 'signedOut'] as const)(
  'has none and forgets the last one when the server says %s',
  async (why) => {
    const { result } = await open();
    mockOpen.mockResolvedValue({ ok: false, why });
    // The place was given up on another screen.
    await act(async () => mockTopics.forEach((call) => call()));
    await pass(10);
    expect(result.current).toEqual({ ticket: null, secondsLeft: null, saved: false, refused: why });
    expect(await keptTicket('ayesha', EVENT, NOW)).toBeNull();
  },
);

describe('without internet', () => {
  it('goes on with a code that still works, then shows it as saved, and asks at once when it is back', async () => {
    const { result } = await open();
    mockOpen.mockRejectedValue(new Error('no internet'));
    await act(async () => setWorldConnection(false));
    await pass(1000);
    expect(result.current).toMatchObject({ saved: false });
    expect(result.current.secondsLeft).toBeGreaterThan(110);
    await pass(125_000);
    expect(result.current).toMatchObject({
      ticket: { code: 'CT1.1' },
      secondsLeft: null,
      saved: true,
      refused: null,
    });
    mockOpen.mockReset().mockResolvedValue(good('CT1.NEW'));
    await act(async () => setWorldConnection(true));
    await pass(1000);
    expect(codeOf(result.current)).toBe('CT1.NEW');
    expect(result.current.saved).toBe(false);
  });

  it('shows the kept one on opening, says so, and keeps none of an event that is over', async () => {
    await (await open()).unmount();
    mockOpen.mockReset().mockRejectedValue(new Error('no internet'));
    const again = await open();
    expect(again.result.current).toMatchObject({ ticket: { code: 'CT1.1' }, saved: true });
    await pass(2 * RETRY_MS);
    expect(mockOpen.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(await keptTicket('ayesha', EVENT, NOW + 3 * 3_600_000)).toBeNull();
    // Of another person on this phone nothing shows.
    expect(await keptTicket('hina', EVENT, NOW)).toBeNull();
  });

  it('says that there is no internet when nothing was kept', async () => {
    mockOpen.mockRejectedValue(new Error('no internet'));
    const { result } = await open();
    expect(result.current).toMatchObject({ ticket: null, refused: 'offline' });
  });
});
