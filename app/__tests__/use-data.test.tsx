// useData: which of several overlapping reads shows (the fix for slow loading on real data).
import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import type { Topic } from '../src/data/source';
import { useData } from '../src/data/useData';

let mockChanged: () => void = () => {};
jest.mock('../src/data/active', () => ({
  dataSource: () => ({
    watch: (_topics: Topic[], onChange: () => void) => {
      mockChanged = onChange;
      return () => {};
    },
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
