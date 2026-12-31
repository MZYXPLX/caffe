// Keeps the place in a chat while the keyboard or a sheet comes and goes. It sits in the same keyboard
// provider as the list, and mends two faults of the list on Android and one on an iPhone:
//
// 1. The keyboard library says "the keyboard closed" each time a Modal is shown and each time it goes,
//    also when no keyboard was open. The list then moves up by the height the last keyboard had, away
//    from the newest message. It is put back.
// 2. As the keyboard closes, the list moves up by all it moved while the keyboard opened. When it was
//    also on its way to the newest message then, as after the rules before a first message, that is too
//    much. The list takes this for a person who scrolls up, and stays there. So whoever is at the newest
//    message as the keyboard starts to move is sent there again when it has stopped.
// 3. On an iPhone the rules close the open keyboard, and it opens again as they go, while the list is on
//    its way down to that message. It then stops where the list ended without a keyboard, behind it. So
//    the way down is taken again once the keyboard is open.
//
// Where the list was (1) is read, and it is put back, on the UI thread, where the library moves it. The
// JavaScript is too late for both: while it is busy it hears of the library's own move first, takes that
// for the place, and the list stays a whole keyboard too high.
import type { Chat } from '@kesha-antonov/react-native-chat';
import { useKeyboardHandler } from 'react-native-keyboard-controller';
import { scrollTo, useAnimatedRef, useScrollOffset, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useEffect, useRef, useState, type RefObject } from 'react';

import type { ChatRow } from '../../lib/chats';

export type MessageList = NonNullable<Parameters<typeof Chat<ChatRow>>[0]['messagesContainerRef']>;

/** Longer than the rules take to go and the keyboard to open again. */
const ON_ITS_WAY_MS = 2000;
/** The list counts this share of its height from the end as at the newest message. */
const AT_NEWEST = 0.1;

export function HoldPlace({
  list,
  onNewest,
  askedAt,
}: {
  list: MessageList;
  onNewest: () => void;
  /** When the list was last sent to the newest message, in milliseconds. 0 once a person left it. */
  askedAt: RefObject<number>;
}) {
  const wasNewest = useRef(false);
  const isClosed = useSharedValue(true);
  const isAgain = useSharedValue(false);
  /** Where the list is, and where it was as the keyboard began to move. */
  const y = useSharedValue(0);
  const before = useSharedValue(0);
  const scroller = useAnimatedRef();
  useEffect(() => {
    const own = list.current?.getNativeScrollRef();
    if (!own || own === scroller.current) return;
    y.set(list.current.getState().scroll);
    scroller(own);
  });
  useScrollOffset(scroller, y);

  const toNewest = useRef(onNewest);
  useEffect(() => {
    toNewest.current = onNewest;
  });
  // The same two for as long as the chat is open. With new ones the library stops listening for a moment
  // each time the chat is drawn, and does not hear a sheet that goes just then.
  const [{ begins, ends }] = useState(() => {
    const isOnItsWay = () => Date.now() - askedAt.current < ON_ITS_WAY_MS;
    return {
      begins: (closes: boolean, wasClosed: boolean, at: number) => {
        const now = list.current?.getState();
        if (!now) return;
        // Without a keyboard the place says it. The list itself may already count the library's move.
        const left = now.contentLength - now.scrollLength - at;
        const isNear = wasClosed && left <= now.scrollLength * AT_NEWEST;
        // A sheet breaks off the closing it causes and says it again: where the list was before counts.
        const stays = closes && wasNewest.current;
        wasNewest.current =
          now.isWithinMaintainScrollAtEndThreshold || isNear || stays || isOnItsWay();
      },
      ends: () => {
        const goes = wasNewest.current || isOnItsWay();
        wasNewest.current = false;
        if (goes) toNewest.current();
      },
    };
  });
  useKeyboardHandler(
    {
      onStart: (e) => {
        'worklet';
        const closes = e.height === 0;
        const wasClosed = isClosed.get();
        isAgain.set(closes && wasClosed);
        isClosed.set(closes);
        before.set(y.get());
        scheduleOnRN(begins, closes, wasClosed, y.get());
      },
      onEnd: () => {
        'worklet';
        // Past the list, which still believes it is there and would not move.
        if (isAgain.get()) scrollTo(scroller, 0, before.get(), false);
        isAgain.set(false);
        scheduleOnRN(ends);
      },
    },
    [begins, ends],
  );
  return null;
}
