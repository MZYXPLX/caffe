// Starts and stops the chats with the app (docs/contracts/chat.md): one live line per person, joined
// only while the app is open in front of them. Drawn once, after the navigator, and draws nothing.
// Never on a café's counter phone, and not in the first version, which has no friends.
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { chatEngine } from '../../data';
import { useAuth } from '../../lib/auth';
import { useCounterMode } from '../../lib/counterMode';
import { firstVersionOn } from '../../lib/firstVersion';

export function ChatLine() {
  const { status, userId } = useAuth();
  const counter = useCounterMode();
  const who = status === 'signedIn' && counter === 'off' && !firstVersionOn() ? userId : null;
  const signedOut = status === 'signedOut';

  useEffect(() => {
    if (!who) return;
    const look = (state?: string | null) => {
      if (state === 'background') chatEngine.pause();
      // The iPhone says "inactive" for a moment when a call or a menu covers the app, and "unknown"
      // when it has only just started.
      else if (state !== 'inactive') chatEngine.start(who);
    };
    look(AppState.currentState);
    const listener = AppState.addEventListener('change', look);
    return () => {
      listener.remove();
      chatEngine.pause();
    };
  }, [who]);

  useEffect(() => {
    if (signedOut) chatEngine.forget();
  }, [signedOut]);
  return null;
}
