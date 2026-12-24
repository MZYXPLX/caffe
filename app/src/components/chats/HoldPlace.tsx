// Keeps the place in a chat while a sheet opens and closes. On Android the keyboard library says "the
// keyboard closed" each time a Modal is shown and each time it goes, also when no keyboard was open. Its
// list then moves up by the height the last keyboard had, away from the newest message. This sits in the
// same keyboard provider as the list and puts it back.
//
// On an iPhone the rules before a first message (a Modal) close the open keyboard, and it opens again as
// they go, while the list is on its way down to that message. It then stops where the list ended without
// a keyboard, behind it. So the way down is taken again once the keyboard is open.
import type { Chat } from '@kesha-antonov/react-native-chat';
import { useKeyboardHandler } from 'react-native-keyboard-controller';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useRef, type RefObject } from 'react';
import { Platform } from 'react-native';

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
  /** When the list was last sent down to the newest message, in milliseconds. */
  askedAt: RefObject<number>;
}) {
  const place = useRef<{ y: number; newest: boolean } | null>(null);
  const isClosed = useSharedValue(true);
  const isAgain = useSharedValue(false);
  // Read before the list's own move is known here.
  const note = () => {
    const now = list.current?.getState();
    place.current = now
      ? { y: now.scroll, newest: now.isWithinMaintainScrollAtEndThreshold }
      : null;
  };
  const putBack = () => {
    const was = place.current;
    place.current = null;
    if (!was) return;
    // Past the list, which still believes it is there and would not move.
    const native = list.current?.getNativeScrollRef() as unknown as Native | null;
    native?.scrollTo({ y: was.y, animated: false });
    // A reaction made the last message taller meanwhile.
    if (was.newest) onNewest();
  };
  const opened = () => {
    if (Platform.OS === 'ios' && Date.now() - askedAt.current < ON_ITS_WAY_MS) onNewest();
  };
  useKeyboardHandler(
    {
      onStart: (e) => {
        'worklet';
        const closes = e.height === 0;
        isAgain.set(closes && isClosed.get());
        isClosed.set(closes);
        if (isAgain.get()) scheduleOnRN(note);
      },
      onEnd: (e) => {
        'worklet';
        if (e.height > 0) scheduleOnRN(opened);
        if (!isAgain.get()) return;
        isAgain.set(false);
        scheduleOnRN(putBack);
      },
    },
    [note, opened, putBack],
  );
  return null;
}
