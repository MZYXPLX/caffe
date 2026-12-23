// Keeps the place in a chat while a sheet opens and closes. On Android the keyboard library says "the
// keyboard closed" each time a Modal is shown and each time it goes, also when no keyboard was open. Its
// list then moves up by the height the last keyboard had, away from the newest message. This sits in the
// same keyboard provider as the list and puts it back.
import type { Chat } from '@kesha-antonov/react-native-chat';
import type { ScrollView } from 'react-native';
import { useKeyboardHandler } from 'react-native-keyboard-controller';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useRef } from 'react';

import type { ChatRow } from '../../lib/chats';

export type MessageList = NonNullable<Parameters<typeof Chat<ChatRow>>[0]['messagesContainerRef']>;

export function HoldPlace({ list, onNewest }: { list: MessageList; onNewest: () => void }) {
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
    const native = list.current?.getNativeScrollRef() as unknown as Pick<
      ScrollView,
      'scrollTo'
    > | null;
    native?.scrollTo({ y: was.y, animated: false });
    // A reaction made the last message taller meanwhile.
    if (was.newest) onNewest();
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
      onEnd: () => {
        'worklet';
        if (!isAgain.get()) return;
        isAgain.set(false);
        scheduleOnRN(putBack);
      },
    },
    [note, putBack],
  );
  return null;
}
