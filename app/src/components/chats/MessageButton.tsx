// "Message" on a friend's row and on a friend's page: opens the chat with them, made if there is none.
import { useRouter, type Href } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { chatEngine, chatsData, type FriendTag } from '../../data';
import { chatPath } from '../../lib/chats';
import { failedText } from '../../lib/connection';
import { ErrorLine } from '../ErrorLine';
import { TopIcon } from '../people/parts';
import { Button } from '../ui';

type Friend = Pick<FriendTag, 'id' | 'name'>;
const FAILED = 'Could not open the chat. Try again.';

/** Their chat, when this phone has its messages: it opens without internet, also with some that wait. */
const heldWith = (friendId: string) =>
  Object.values(chatEngine.state().chats).find(({ held }) => held?.chat.person?.id === friendId)
    ?.held?.chat.id;

function useMessage(friend: Friend, onError: (text: string | null) => void) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const open = async () => {
    if (busy) return;
    setBusy(true);
    onError(null);
    const done = await chatsData()
      .withFriend(friend.id)
      .catch(() => null);
    setBusy(false);
    const id = done ? done.ok && done.data.id : heldWith(friend.id);
    if (id) router.push(chatPath(id) as Href);
    else onError(failedText(FAILED));
  };
  return { busy, open };
}

export function MessageButton({
  friend,
  onError,
}: {
  friend: Friend;
  onError: (text: string | null) => void;
}) {
  const { open } = useMessage(friend, onError);
  return (
    <TopIcon
      icon={MessageCircle}
      label={`Message ${friend.name}`}
      onPress={() => void open()}
      testID={`friend-message-${friend.id}`}
    />
  );
}

export function MessageFriend({ friend }: { friend: Friend }) {
  const [error, setError] = useState<string | null>(null);
  const { busy, open } = useMessage(friend, setError);
  return (
    <View style={styles.stack}>
      {error ? <ErrorLine text={error} testID="message-error" /> : null}
      <Button
        icon={MessageCircle}
        label="Message"
        disabled={busy}
        onPress={() => void open()}
        testID="person-message"
      />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 10 } });
