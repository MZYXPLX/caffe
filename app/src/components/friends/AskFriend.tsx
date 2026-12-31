// A friend's code opened as a link asks first (D128): whose code it is, one button that adds them, and a
// way out. Nobody is added before the button. The camera does not ask: scanning is the yes.
import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, View } from 'react-native';

import type { CodePerson } from '../../data';
import { FRIEND_CODE_MS } from '../../lib/friends';
import { breakAtHyphen, useFittedTitle } from '../people/fitWords';
import { MessageScreen, styles as people } from '../people/parts';
import { Button, Heading, Text } from '../ui';
import { styles as result } from './AddResult';
import { PersonCircle } from './parts';

export const ASK_CIRCLE = 72;

export function AskFriend({
  person,
  top,
  busy,
  onAdd,
  onLeave,
  onRunOut,
}: {
  person: CodePerson;
  top: ReactNode;
  busy: boolean;
  onAdd: () => void;
  onLeave: () => void;
  /** No code works as long as this screen has been open. */
  onRunOut: () => void;
}) {
  const title = `Add ${person.name} as a friend?`;
  const { words, look } = useFittedTitle(title, 'cafeName');
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(title);
  }, [title]);
  useEffect(() => {
    const timer = setTimeout(onRunOut, FRIEND_CODE_MS);
    return () => clearTimeout(timer);
  }, [onRunOut]);
  return (
    <MessageScreen
      testID="friend-ask"
      top={top}
      bottom={
        <View style={result.actions}>
          <Button
            label={`Add ${breakAtHyphen(person.name)}`}
            accessibilityLabel={`Add ${person.name}`}
            disabled={busy}
            onPress={onAdd}
            testID="friend-ask-add"
          />
          <Button
            variant="secondary"
            label="Not now"
            onPress={onLeave}
            testID="friend-ask-not-now"
          />
        </View>
      }
    >
      <View style={people.middle}>
        <PersonCircle person={person} size={ASK_CIRCLE} />
        <Heading level="cafeName" {...look} style={[people.centred, look.style]}>
          {words}
        </Heading>
        <Text color="textMuted" style={people.centred}>
          {
            "This link has their friend code. As friends you can open each other's page, share punches and chat. Add only people you know."
          }
        </Text>
      </View>
    </MessageScreen>
  );
}
