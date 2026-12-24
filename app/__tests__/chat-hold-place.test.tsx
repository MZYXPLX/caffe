// The keyboard library reports a closing keyboard whenever a sheet opens or goes, and its list then
// moves up (HoldPlace). A real opening and closing is left alone.
import { act, render } from '@testing-library/react-native';
import { useKeyboardHandler } from 'react-native-keyboard-controller';

import { HoldPlace, type MessageList } from '../src/components/chats/HoldPlace';

type Handler = { onStart: (e: { height: number }) => void; onEnd: (e: { height: number }) => void };

const scrollTo = jest.fn();
const onNewest = jest.fn();
const askedAt = { current: 0 };
const state = { scroll: 700, isWithinMaintainScrollAtEndThreshold: true };
const list = {
  current: { getState: () => ({ ...state }), getNativeScrollRef: () => ({ scrollTo }) },
} as unknown as MessageList;

/** The three events come together; the list has moved by `to` before the last one. */
async function keyboard(height: number, to = state.scroll) {
  const [handler] = jest.mocked(useKeyboardHandler).mock.lastCall as unknown as [Handler];
  await act(async () => {
    handler.onStart({ height });
    await Promise.resolve();
    state.scroll = to;
    handler.onEnd({ height });
  });
}

beforeEach(async () => {
  jest.clearAllMocks();
  Object.assign(state, { scroll: 700, isWithinMaintainScrollAtEndThreshold: true });
  askedAt.current = 0;
  await render(<HoldPlace list={list} onNewest={onNewest} askedAt={askedAt} />);
});

it('leaves the list alone when the keyboard really opens and closes', async () => {
  await keyboard(300, 1000);
  await keyboard(0, 700);
  expect(scrollTo).not.toHaveBeenCalled();
  expect(onNewest).not.toHaveBeenCalled();
});

it('goes down again on an iPhone when the keyboard opens over a message just sent', async () => {
  askedAt.current = Date.now();
  await keyboard(300, 700);
  expect(onNewest).toHaveBeenCalledTimes(1);
  expect(scrollTo).not.toHaveBeenCalled();
});

it('puts the list back, and at the newest, when a sheet comes and goes', async () => {
  await keyboard(300, 1000);
  await keyboard(0, 700);
  await keyboard(0, 400);
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 700, animated: false });
  expect(onNewest).toHaveBeenCalledTimes(1);
});

it('keeps the place of somebody who reads further up', async () => {
  Object.assign(state, { scroll: 200, isWithinMaintainScrollAtEndThreshold: false });
  await keyboard(0, 0);
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 200, animated: false });
  expect(onNewest).not.toHaveBeenCalled();
});
