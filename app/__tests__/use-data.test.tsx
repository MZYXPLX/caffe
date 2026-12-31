// useData: which of several overlapping reads shows (the fix for slow loading on real data), and the
// kept copy that shows first (owner's direction 2).
import { act, render, renderHook, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import type { DataSource, Topic } from '../src/data/source';
import type { Wallet } from '../src/data/types';
import { COPY_FIRST_MS, readAgain, SLOW_MS, useData, type Loaded } from '../src/data/useData';
import { forgetConnectionForTests, setWorldConnection } from '../src/lib/connection';

let mockChanged: () => void = () => {};
let mockSaved: DataSource['saved'];
jest.mock('../src/data/active', () => ({
  dataSource: () => ({
    watch: (_topics: Topic[], onChange: () => void) => {
      mockChanged = onChange;
      return () => {};
    },
    saved: mockSaved,
  }),
}));

const TOPICS: Topic[] = ['cards'];
type Read = { answer: (data: string) => void; fail: (error: Error) => void };

/** A `load` whose reads the test answers one by one, in any order. */
function slowLoad() {
  const reads: Read[] = [];
  const load = () =>
    new Promise<string>((answer, fail) => {
      reads.push({ answer, fail });
    });
  return { reads, load };
}

function Screen({ load }: { load: () => Promise<string> }) {
  const loaded = useData(load, TOPICS);
  return <Text testID="state">{loaded.status === 'ready' ? loaded.data : loaded.status}</Text>;
}
const shown = () => screen.getByTestId('state').props.children;
const again = () => act(async () => mockChanged());

it('shows the first answer while a newer read runs, then the newer one', async () => {
  const { reads, load } = slowLoad();
  await render(<Screen load={load} />);
  await again();
  await again();
  expect(reads).toHaveLength(3);
  await act(async () => reads[0]!.answer('first'));
  expect(shown()).toBe('first');
  // Something is on screen now: only the newest read may replace it.
  await act(async () => reads[1]!.answer('second'));
  expect(shown()).toBe('first');
  await act(async () => reads[2]!.answer('third'));
  expect(shown()).toBe('third');
});

it('never puts an older result over a newer one', async () => {
  const { reads, load } = slowLoad();
  await render(<Screen load={load} />);
  await again();
  await act(async () => reads[1]!.answer('newer'));
  await act(async () => reads[0]!.answer('older'));
  expect(shown()).toBe('newer');
});

it('is an error, not loading, when the newer read fails; an older failure waits for it', async () => {
  const { reads, load } = slowLoad();
  await render(<Screen load={load} />);
  await again();
  await act(async () => reads[0]!.fail(new Error('older')));
  expect(shown()).toBe('loading');
  await act(async () => reads[1]!.fail(new Error('newer')));
  expect(shown()).toBe('error');
});

it('never shows a result for an earlier load', async () => {
  const before = slowLoad();
  const after = slowLoad();
  await render(<Screen load={before.load} />);
  await screen.rerender(<Screen load={after.load} />);
  await act(async () => before.reads[0]!.answer('wrong'));
  expect(shown()).toBe('loading');
  await act(async () => after.reads[0]!.answer('right'));
  expect(shown()).toBe('right');
});

describe('with a kept copy', () => {
  type Answer = { answer: (data: Wallet | null) => void; fail: (error: Error) => void };
  const card = (punches: number, reward = false) =>
    ({
      brand: { id: 'grove' },
      punches,
      slots: 6,
      rewards: reward ? [{ id: 'r-1' }] : [],
    }) as unknown as Wallet['cards'][number];
  let reads: Answer[];
  let load: () => Promise<Wallet | null>;
  let hook: { result: { current: Loaded<Wallet | null> }; unmount: () => unknown };
  const open = async () => {
    hook = await renderHook(() => useData(load, TOPICS, 'wallet'));
    return hook;
  };
  const loaded = () => hook.result.current;
  const dataShown = () => {
    const now = loaded();
    return now.status === 'ready' ? now.data : undefined;
  };
  let write: jest.Mock;
  const keep = (copy: { data: Wallet; at: number } | null, ticket: string | null = 'ayesha') => {
    mockSaved = { ticket: async () => ticket, read: async () => copy, write };
  };
  const AT = Date.now() - 60_000;

  beforeEach(() => {
    reads = [];
    write = jest.fn(async () => {});
    load = () => new Promise((answer, fail) => reads.push({ answer, fail }));
  });
  afterEach(() => {
    mockSaved = undefined;
    forgetConnectionForTests();
    jest.useRealTimers();
  });

  it('shows it at once without its rewards, then the answer in its place, and keeps that', async () => {
    keep({ data: { cards: [card(3, true)] }, at: AT });
    await open();
    expect(loaded()).toEqual({
      status: 'ready',
      data: { cards: [expect.objectContaining({ punches: 3, rewards: null })] },
      updating: true,
      savedAt: expect.any(Number),
    });
    const fresh = { cards: [card(4, true)] };
    await act(async () => reads[0]!.answer(fresh));
    expect(loaded()).toEqual({ status: 'ready', data: fresh });
    expect(write).toHaveBeenCalledWith('wallet', fresh, 'ayesha');
  });

  it('draws nothing again when the answer is the same', async () => {
    keep({ data: { cards: [card(3)] }, at: AT });
    await open();
    const before = dataShown();
    expect(before).toBeDefined();
    await act(async () => reads[0]!.answer({ cards: [card(3)] }));
    expect(loaded()).toEqual({ status: 'ready', data: { cards: [card(3)] } });
    expect(dataShown()).toBe(before);
  });

  it('says how old it is once the answer fails, and shows the rewards under that line', async () => {
    keep({ data: { cards: [card(3, true)] }, at: AT });
    await open();
    await act(async () => reads[0]!.fail(new Error('down')));
    expect(loaded()).toEqual({ status: 'ready', data: { cards: [card(3, true)] }, asOf: AT });
    // Try again keeps it on screen.
    await act(async () => readAgain());
    expect(reads).toHaveLength(2);
    expect(loaded()).toMatchObject({ status: 'ready', asOf: AT });
    await act(async () => reads[1]!.answer({ cards: [] }));
    expect(loaded()).toEqual({ status: 'ready', data: { cards: [] } });
  });

  it('says so too after 10 seconds without an answer, and as the internet goes', async () => {
    jest.useFakeTimers();
    keep({ data: { cards: [card(3)] }, at: Date.now() - 60_000 });
    const view = await open();
    expect(loaded()).toMatchObject({ updating: true });
    await act(async () => jest.advanceTimersByTimeAsync(SLOW_MS));
    expect(loaded()).toMatchObject({ status: 'ready', asOf: expect.any(Number) });
    expect(loaded()).not.toHaveProperty('updating');
    await view.unmount();

    await open();
    expect(loaded()).toMatchObject({ updating: true });
    await act(async () => setWorldConnection(false));
    expect(loaded()).toMatchObject({ status: 'ready', asOf: expect.any(Number) });
    await act(async () => setWorldConnection(true));
  });

  it('waits for the answer with none kept, or one from more than a week ago', async () => {
    keep(null);
    const view = await open();
    expect(loaded()).toEqual({ status: 'loading' });
    await view.unmount();
    const old = Date.now() - COPY_FIRST_MS - 1000;
    keep({ data: { cards: [card(3)] }, at: old });
    await open();
    expect(loaded()).toEqual({ status: 'loading' });
    // Without an answer an old one is better than nothing, as long as it says its age.
    await act(async () => reads[1]!.fail(new Error('down')));
    expect(loaded()).toMatchObject({ status: 'ready', asOf: old });
  });

  it('never puts the copy over an answer that came first', async () => {
    let give = (_: { data: Wallet; at: number }) => {};
    keep(null);
    mockSaved!.read = () => new Promise((resolve) => (give = resolve));
    await open();
    await act(async () => reads[0]!.answer({ cards: [card(5)] }));
    await act(async () => give({ data: { cards: [card(3)] }, at: AT }));
    expect(loaded()).toEqual({ status: 'ready', data: { cards: [card(5)] } });
  });

  it('keeps nothing with nobody signed in', async () => {
    keep(null, null);
    await open();
    await act(async () => reads[0]!.answer({ cards: [] }));
    expect(write).not.toHaveBeenCalled();
  });
});
