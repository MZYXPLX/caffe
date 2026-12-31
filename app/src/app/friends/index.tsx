// Your friends (7.42), from your own page: the messages, everybody in the list with the café they are
// at if they let friends see it, and the one button that adds somebody. Nobody else sees the list or
// how long it is.
import { useRouter, type Href } from 'expo-router';
import { ChevronRight, MessageCircle, UserMinus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AskSheet } from '../../components/communities/parts';
import { ErrorLine } from '../../components/ErrorLine';
import { FriendRow } from '../../components/friends/FriendRow';
import { AddAFriend, BackTo, Foot, NewDot, ScreenTitle } from '../../components/friends/parts';
import { useFriendsAtCafes } from '../../components/friends/useFriendsAtCafes';
import { FriendsOutline } from '../../components/outlines/friends';
import { PeopleScreen } from '../../components/people/parts';
import { SignInGate } from '../../components/SignInGate';
import { ReadFailed } from '../../components/states';
import { Body, Button, Icon, PressableScale, Text, useLargeText } from '../../components/ui';
import { friendsData, useFriends, useUnreadChats, type Friend } from '../../data';
import { useAuth } from '../../lib/auth';
import { useBackName } from '../../lib/backName';
import { CHATS_PATH, unreadText } from '../../lib/chats';
import { failedText } from '../../lib/connection';
import { FRIENDS_PATH, outFirst } from '../../lib/friends';
import { borderWidth, colors, space } from '../../theme';

export default function FriendsScreen() {
  const router = useRouter();
  const { status } = useAuth();
  const backTo = useBackName('Your page');
  // A chat that could not be opened. In the foot: under a long list it would be out of sight.
  const [error, setError] = useState<string | null>(null);
  return (
    <PeopleScreen
      testID="friends"
      gap={space[5]}
      top={
        <BackTo
          page={backTo}
          onBack={() =>
            router.canGoBack() ? router.back() : router.replace('/profile/page' as Href)
          }
        />
      }
      bottom={
        status === 'signedIn' ? (
          <Foot>
            <View style={styles.answers} testID="friends-foot">
              {error ? <ErrorLine text={error} testID="friends-error" /> : null}
              <AddAFriend />
            </View>
          </Foot>
        ) : null
      }
    >
      <ScreenTitle title="Friends" line="Only you see this list." />
      <SignInGate
        title="Sign in to see your friends"
        next={FRIENDS_PATH}
        outline={<FriendsOutline />}
      >
        <View>
          <MessagesRow />
          <View style={styles.line} />
          <FriendsList onError={setError} />
        </View>
      </SignInGate>
    </PeopleScreen>
  );
}

/** All chats, with how many messages are new. */
function MessagesRow() {
  const router = useRouter();
  const unread = useUnreadChats();
  const large = useLargeText();
  const news = unread > 0 ? `${unreadText(unread)} new` : null;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={news ? `Messages, ${news}` : 'Messages'}
      onPress={() => router.push(CHATS_PATH as Href)}
      style={styles.messages}
      testID="friends-messages"
    >
      <View style={styles.side}>
        <Icon icon={MessageCircle} />
      </View>
      <View style={[styles.words, large ? null : styles.beside]}>
        <Text weight="semibold" style={large ? null : styles.words}>
          Messages
        </Text>
        {news ? (
          <View style={styles.news} testID="friends-messages-new">
            <NewDot />
            <Text variant="small" weight="semibold" tabular>
              {news}
            </Text>
          </View>
        ) : null}
      </View>
      <Icon icon={ChevronRight} size="inline" color="textMuted" />
    </PressableScale>
  );
}

function FriendsList({ onError }: { onError: (text: string | null) => void }) {
  const loaded = useFriends();
  const out = useFriendsAtCafes();
  const [leaving, setLeaving] = useState<Friend | null>(null);
  if (loaded.status === 'loading') return <FriendsOutline />;
  // Quieter than elsewhere: the one button of this screen is Add a friend.
  if (loaded.status === 'error') {
    return <ReadFailed needs="Your list of friends needs" plain code={false} />;
  }
  const friends = outFirst(loaded.data ?? [], out);
  if (friends.length === 0) {
    return (
      <Text style={styles.none} testID="friends-none">
        Add a friend by scanning their code.
      </Text>
    );
  }
  return (
    <>
      {friends.map((friend, i) => (
        <FriendRow
          key={friend.id}
          friend={friend}
          at={out[friend.id] ?? null}
          divider={i > 0}
          onError={onError}
          onMore={() => setLeaving(friend)}
        />
      ))}
      <RemoveSheet friend={leaving} onClose={() => setLeaving(null)} />
    </>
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
  messages: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 14 },
  side: { width: 64, alignItems: 'center' },
  words: { flex: 1, minWidth: 0 },
  beside: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  news: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  line: { height: borderWidth.hairline, backgroundColor: colors.line },
  none: { paddingVertical: space[6] },
  answers: { gap: space[2] },
});
