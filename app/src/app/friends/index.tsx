// Your friends (D128), from Profile: the two ways to add one, the list, and removing one quietly.
// Nobody else sees the list or how long it is.
import { useRouter, type Href } from 'expo-router';
import {
  ChevronRight,
  EllipsisVertical,
  Lock,
  MessageCircle,
  UserMinus,
  Users,
} from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ReadState } from '../../components/account/parts';
import { Unread } from '../../components/chats/parts';
import { MessageButton } from '../../components/chats/MessageButton';
import { AskSheet } from '../../components/communities/parts';
import { ErrorLine } from '../../components/ErrorLine';
import { PersonCircle, WaysToAdd } from '../../components/friends/parts';
import { FriendsOutline } from '../../components/outlines/friends';
import { PeopleScreen, PeopleTop, RowsCard, TopIcon } from '../../components/people/parts';
import { SignInGate } from '../../components/SignInGate';
import { Body, Button, EmptyState, Icon, PressableScale, Text } from '../../components/ui';
import { friendsData, readAgain, useFriends, useUnreadChats, type Friend } from '../../data';
import { CHATS_PATH, unreadText } from '../../lib/chats';
import { failedText } from '../../lib/connection';
import { dayMonth } from '../../lib/dates';
import { FRIENDS_PATH } from '../../lib/friends';
import { borderWidth, colors, space } from '../../theme';

export default function FriendsScreen() {
  const router = useRouter();
  return (
    <PeopleScreen
      testID="friends"
      top={
        <PeopleTop
          title="Friends"
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile' as Href))}
        />
      }
    >
      <SignInGate
        title="Sign in to see your friends"
        next={FRIENDS_PATH}
        outline={<FriendsOutline />}
      >
        <MessagesRow />
        <WaysToAdd />
        <FriendsList />
      </SignInGate>
    </PeopleScreen>
  );
}

/** All chats, with how many messages are not read. */
function MessagesRow() {
  const router = useRouter();
  const unread = useUnreadChats();
  const count = unread > 0 ? unreadText(unread) : null;
  return (
    <RowsCard>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={count ? `Messages, ${count} not read` : 'Messages'}
        onPress={() => router.push(CHATS_PATH as Href)}
        style={styles.messages}
        testID="friends-messages"
      >
        <Icon icon={MessageCircle} />
        <Text weight="semibold" style={styles.words}>
          Messages
        </Text>
        {count ? <Unread text={count} /> : null}
        <Icon icon={ChevronRight} size="inline" color="textMuted" />
      </PressableScale>
    </RowsCard>
  );
}

function FriendsList() {
  const router = useRouter();
  const loaded = useFriends();
  const [leaving, setLeaving] = useState<Friend | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (loaded.status !== 'ready') {
    return <ReadState status={loaded.status} outline={<FriendsOutline />} onRetry={readAgain} />;
  }
  const friends = loaded.data ?? [];
  if (friends.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="No friends yet"
        body="Let a friend scan your code, or scan theirs. Then you can share the punches of an order."
        testID="friends-none"
      />
    );
  }
  return (
    <View style={styles.list}>
      <View style={styles.private}>
        <Icon icon={Lock} size="inline" color="textMuted" />
        <Text variant="small" color="textMuted" style={styles.words}>
          Only you see this list.
        </Text>
      </View>
      <RowsCard>
        {friends.map((friend, i) => (
          <View key={friend.id} style={[styles.row, i > 0 ? styles.divider : null]}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`${friend.name}. Open their page`}
              onPress={() => router.push(`/person/${encodeURIComponent(friend.id)}` as Href)}
              style={styles.person}
              testID={`friend-${friend.id}`}
            >
              <PersonCircle person={friend} />
              <View style={styles.words}>
                <Text weight="semibold">{friend.name}</Text>
                <Text variant="label" color="textMuted" tabular>
                  {`Friends since ${dayMonth(new Date(friend.since))}`}
                </Text>
              </View>
            </PressableScale>
            <MessageButton friend={friend} onError={setError} />
            <TopIcon
              icon={EllipsisVertical}
              label={`More about ${friend.name}`}
              onPress={() => setLeaving(friend)}
              testID={`friend-more-${friend.id}`}
            />
          </View>
        ))}
      </RowsCard>
      {error ? <ErrorLine text={error} testID="friends-error" /> : null}
      <RemoveSheet friend={leaving} onClose={() => setLeaving(null)} />
    </View>
  );
}

/** Quiet: they are not told. */
function RemoveSheet({ friend, onClose }: { friend: Friend | null; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setError(null);
    onClose();
  };
  const remove = async () => {
    if (!friend) return;
    setBusy(true);
    setError(null);
    const done = await friendsData()
      .remove(friend.id)
      .then(
        () => true,
        () => false,
      );
    setBusy(false);
    if (done) close();
    else setError(failedText('Could not save. Try again.'));
  };
  const name = friend?.name ?? '';
  return (
    <AskSheet
      visible={friend !== null}
      title={`Remove ${name}?`}
      onClose={close}
      testID="remove-friend"
    >
      <Body small>{`${name} is not told, and your chat closes.`}</Body>
      {error ? <ErrorLine text={error} testID="remove-error" /> : null}
      <View style={styles.answers}>
        <Button
          variant="destructive"
          icon={UserMinus}
          label={busy ? 'Removing' : `Remove ${name}`}
          disabled={busy}
          onPress={() => void remove()}
          testID="remove-confirm"
        />
        <Button
          variant="secondary"
          size="compact"
          label="Not now"
          disabled={busy}
          onPress={close}
          testID="remove-not-now"
        />
      </View>
    </AskSheet>
  );
}

export const styles = StyleSheet.create({
  messages: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  list: { gap: space[3] },
  private: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center' },
  person: {
    flex: 1,
    minWidth: 0,
    minHeight: 64,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  words: { flex: 1, minWidth: 0 },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
  answers: { gap: space[2] },
});
