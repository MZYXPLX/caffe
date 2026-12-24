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
import type { Chat } from '@kesha-antonov/react-native-chat';
import { useKeyboardHandler } from 'react-native-keyboard-controller';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useRef, type RefObject } from 'react';

import type { ChatRow } from '../../lib/chats';

export type MessageList = NonNullable<Parameters<typeof Chat<ChatRow>>[0]['messagesContainerRef']>;

/** Longer than the rules take to go and the keyboard to open again. */
const ON_ITS_WAY_MS = 2000;

type Native = { scrollTo: (to: { y: number; animated: boolean }) => void };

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
  const place = useRef<{ y: number; newest: boolean } | null>(null);
  const isClosed = useSharedValue(true);
  const isAgain = useSharedValue(false);
  const isOnItsWay = () => Date.now() - askedAt.current < ON_ITS_WAY_MS;
  // Read before the list's own move is known here.
  const begins = (closes: boolean) => {
    const now = list.current?.getState();
    // A sheet breaks off the closing it causes and says it again: where the list was before that counts.
    const wasNewest = closes && place.current?.newest === true;
    place.current = now
      ? {
          y: now.scroll,
          newest: now.isWithinMaintainScrollAtEndThreshold || wasNewest || isOnItsWay(),
        }
      : null;
  };
  const ends = (again: boolean) => {
    const was = place.current;
    place.current = null;
    if (was && again) {
      // Past the list, which still believes it is there and would not move.
      const native = list.current?.getNativeScrollRef() as unknown as Native | null;
      native?.scrollTo({ y: was.y, animated: false });
    }
    if (was?.newest || isOnItsWay()) onNewest();
  };
  useKeyboardHandler(
    {
      onStart: (e) => {
        'worklet';
        const closes = e.height === 0;
        isAgain.set(closes && isClosed.get());
        isClosed.set(closes);
        scheduleOnRN(begins, closes);
      },
      onEnd: () => {
        'worklet';
        scheduleOnRN(ends, isAgain.get());
        isAgain.set(false);
      },
    },
    [begins, ends],
  );
  return null;
}
