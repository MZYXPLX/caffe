// The place in a chat while the keyboard and the sheets come and go (HoldPlace). How far the list moves
// with the keyboard on Android is worked out by the keyboard library, and that code runs here as it is,
// on a list that is only a few numbers. Each test says what comes when, also for the JavaScript, which
// is late on a slow phone.
import { render } from '@testing-library/react-native';
import { useEffect } from 'react';
import { useKeyboardHandler } from 'react-native-keyboard-controller';

import { HoldPlace, type MessageList } from '../src/components/chats/HoldPlace';

type Moves = Partial<Record<'onStart' | 'onMove' | 'onEnd', (e: { height: number }) => void>>;

const KEYBOARD = 300;
const ROW = 80;
/** This near the newest message the list says it is there. */
const NEAR = 50;

/** What waits for the JavaScript, in order. */
const mockLate: (() => void)[] = [];
const mockChat = {
  room: 500,
  content: 0,
  /** Where the list is, and where the JavaScript thinks it is. */
  y: 0,
  known: 0,
  /**
   * It goes along with new messages, until a move it did not make takes it away from the newest one;
   * and again once a move takes it there. So does the list the app uses (updateScroll in Legend List).
   */
  follows: true,
  /** The room for the keyboard under the newest message, kept by the library. */
  under: { value: 0 },
  end: (): number => Math.max(0, mockChat.content - mockChat.room + mockChat.under.value),
  scrollTo: (to: number): void => {
    const y = Math.min(Math.max(to, 0), mockChat.end());
    mockChat.y = y;
    mockLate.push(() => {
      const left = mockChat.end() - y;
      if (left > NEAR) mockChat.follows = false;
      else if (y > mockChat.known && left <= 1) mockChat.follows = true;
      mockChat.known = y;
    });
  },
};

jest.mock('react-native-worklets', () => ({
  ...jest.requireActual('react-native-worklets'),
  scheduleOnRN: (run: (...args: unknown[]) => void, ...args: unknown[]) =>
    void mockLate.push(() => run(...args)),
}));
jest.mock('react-native-keyboard-controller/src/hooks', () => ({ useKeyboardHandler: jest.fn() }));
jest.mock('react-native-keyboard-controller/src/components/hooks/useScrollState', () => ({
  __esModule: true,
  default: () => ({
    offset: {
      get value() {
        return mockChat.y;
      },
    },
    layout: { value: { width: 0, height: mockChat.room } },
    size: {
      get value() {
        return { width: 0, height: mockChat.content };
      },
    },
  }),
}));
jest.mock('react-native-keyboard-controller/src/components/utils/safeScrollTo', () => ({
  safeScrollTo: (_list: unknown, _x: number, y: number) => mockChat.scrollTo(y),
}));

// The one for Android; without the file's name Jest takes the one for an iPhone.
const { useChatKeyboard } = jest.requireActual(
  'react-native-keyboard-controller/src/components/KeyboardChatScrollView/useChatKeyboard/index.ts',
);
const { useKeyboardHandler: libraryHandler } = jest.requireMock(
  'react-native-keyboard-controller/src/hooks',
);

const askedAt = { current: 0 };
const list = {
  current: {
    getState: () => ({
      scroll: mockChat.known,
      isWithinMaintainScrollAtEndThreshold:
        mockChat.follows || mockChat.end() - mockChat.known <= NEAR,
    }),
    getNativeScrollRef: () => ({ scrollTo: ({ y }: { y: number }) => mockChat.scrollTo(y) }),
  },
} as unknown as MessageList;

/** The way down to the newest message, as the chat does it: asked for now, there a little later. */
let isGoingDown = false;
const toNewest = () => {
  askedAt.current = Date.now();
  isGoingDown = true;
};
const lands = () => {
  if (!isGoingDown) return;
  isGoingDown = false;
  mockChat.follows = true;
  mockChat.scrollTo(mockChat.end());
};

/** The JavaScript has caught up. */
const catchUp = () => {
  while (mockLate.length > 0) mockLate.shift()!();
};
const play = (what: keyof Moves, height: number) => {
  for (const hook of [libraryHandler, useKeyboardHandler] as unknown as jest.Mock[]) {
    const [moves] = hook.mock.lastCall as [Moves];
    moves[what]?.({ height });
  }
};
/** A keyboard that takes its time, with something else in the middle of it. */
const opens = (meanwhile = () => {}) => {
  play('onStart', KEYBOARD);
  catchUp();
  play('onMove', KEYBOARD / 2);
  meanwhile();
  play('onMove', KEYBOARD);
  play('onEnd', KEYBOARD);
  catchUp();
};
const closes = (meanwhile = () => {}) => {
  play('onStart', 0);
  catchUp();
  play('onMove', KEYBOARD / 2);
  catchUp();
  meanwhile();
  play('onMove', 0);
  play('onEnd', 0);
  catchUp();
};
/** What the library says as a sheet has opened, and again as it goes: three at once. */
const sheet = () => {
  play('onStart', 0);
  play('onMove', 0);
  play('onEnd', 0);
};
const aMessage = () => {
  mockChat.content += ROW;
  if (mockChat.follows) mockChat.scrollTo(mockChat.end());
};
const isSent = () => {
  aMessage();
  toNewest();
};
const scrollsUpTo = (y: number) => {
  askedAt.current = 0;
  mockChat.follows = false;
  mockChat.scrollTo(y);
  catchUp();
};

function Both() {
  const none = { value: 0 };
  const { padding } = useChatKeyboard(
    { value: true },
    {
      inverted: false,
      keyboardLiftBehavior: 'always',
      freeze: { value: false },
      offset: 0,
      blankSpace: none,
      extraContentPadding: none,
    },
  );
  useEffect(() => {
    mockChat.under = padding;
  }, [padding]);
  return <HoldPlace list={list} onNewest={toNewest} askedAt={askedAt} />;
}

beforeEach(async () => {
  mockLate.length = 0;
  isGoingDown = false;
  askedAt.current = 0;
  Object.assign(mockChat, { content: 20 * ROW, y: 1100, known: 1100, follows: true });
  await render(<Both />);
});

describe('somebody at the newest message', () => {
  afterEach(() => expect(mockChat.y).toBe(mockChat.end()));

  it('is there again after the rules, when the way down fell together with the keyboard', () => {
    opens();
    isSent();
    lands();
    // The rules open and close the keyboard, which comes back as they go. The JavaScript is late.
    play('onStart', 0);
    play('onMove', KEYBOARD / 2);
    sheet();
    catchUp();
    toNewest();
    sheet();
    play('onStart', KEYBOARD);
    play('onMove', KEYBOARD / 2);
    catchUp();
    play('onMove', KEYBOARD);
    lands();
    play('onEnd', KEYBOARD);
    catchUp();
    lands();
    catchUp();
    aMessage();
    catchUp();
    expect(mockChat.y).toBe(mockChat.end());
    askedAt.current = 0;

    closes();
    // The picture of the fault: the list by itself ends a whole keyboard too high, and stays there.
    expect(mockChat.end() - mockChat.y).toBe(KEYBOARD);
    expect(mockChat.follows).toBe(false);
    lands();
  });

  it('is there when an answer comes while the keyboard opens', () => {
    opens(aMessage);
    lands();
  });

  it('is there when an answer comes while the keyboard closes', () => {
    opens();
    closes(aMessage);
    lands();
  });

  it('is there when the keyboard closes over a message just sent', () => {
    scrollsUpTo(200);
    opens();
    isSent();
    closes(lands);
    lands();
  });

  it('is there when a sheet comes and goes, with and without the keyboard', () => {
    opens();
    askedAt.current = 0;
    // The sheet breaks off the closing it causes, and the whole of it is said again.
    play('onStart', 0);
    play('onMove', KEYBOARD / 2);
    catchUp();
    play('onStart', 0);
    catchUp();
    play('onMove', 0);
    play('onEnd', 0);
    catchUp();
    lands();
    sheet();
    catchUp();
    lands();
  });

  it('is there when the keyboard opens over a message just sent (iPhone)', () => {
    scrollsUpTo(200);
    toNewest();
    isGoingDown = false;
    opens();
    lands();
  });
});

describe('somebody who reads further up', () => {
  afterEach(() => {
    expect(isGoingDown).toBe(false);
    expect(mockChat.y).toBe(400);
  });

  it('stays there as the keyboard opens and closes, and answers come', () => {
    scrollsUpTo(400);
    opens(aMessage);
    expect(mockChat.y).toBe(400 + KEYBOARD);
    closes(aMessage);
  });

  it('stays there as a sheet comes and goes', () => {
    opens();
    closes();
    lands();
    scrollsUpTo(400);
    sheet();
    catchUp();
    sheet();
    catchUp();
  });

  it('stays there after a message of their own', () => {
    opens();
    isSent();
    lands();
    scrollsUpTo(400 + KEYBOARD);
    closes();
  });
});
