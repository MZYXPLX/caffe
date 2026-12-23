// All chats, the last active first: with friends and in the groups of hangouts. Not on the design
// sheet; the rows follow the lists of the person pages. "Read" can be switched off here, for both
// sides, as people know it from other chat apps.
import { useRouter, type Href } from 'expo-router';
import { BellOff, MessageCircle } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ReadState } from '../../components/account/parts';
import { ChatCircle, GroupCircle, Unread } from '../../components/chats/parts';
import { ErrorLine } from '../../components/ErrorLine';
import { ChatsOutline } from '../../components/outlines/chats';
import { PeopleScreen, PeopleTop, RowsCard } from '../../components/people/parts';
import { SignInGate } from '../../components/SignInGate';
import { EmptyState, Icon, PressableScale, Text, ToggleRow } from '../../components/ui';
import { chatEngine, dataNow, useChatState, type ChatInList } from '../../data';
import { CHATS_PATH, chatPath, chatTitle, lastText, unreadText, whenText } from '../../lib/chats';
import { failedText } from '../../lib/connection';
import { borderWidth, colors, space } from '../../theme';

export default function ChatsScreen() {
  const router = useRouter();
  return (
    <PeopleScreen
      testID="chats"
      top={
        <PeopleTop
          title="Messages"
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/friends' as Href))}
        />
      }
    >
      <SignInGate
        title="Sign in to read your messages"
        next={CHATS_PATH}
        outline={<ChatsOutline />}
      >
        <Chats />
      </SignInGate>
    </PeopleScreen>
  );
}

function Chats() {
  const router = useRouter();
  const list = useChatState((state) => state.list);
  const status = useChatState((state) => state.listStatus);
  const waiting = useChatState((state) => state.waiting);
  const [error, setError] = useState<string | null>(null);
  if (!list) {
    return (
      <ReadState
        status={status === 'error' ? 'error' : 'loading'}
        outline={<ChatsOutline />}
        onRetry={() => void chatEngine.refreshList()}
      />
    );
  }
  const showRead = (on: boolean) => {
    setError(null);
    chatEngine.setShowRead(on).then(
      (done) => !done.ok && setError('Could not save. Try again.'),
      () => setError(failedText('Could not save. Try again.')),
    );
  };
  return (
    <>
      {list.chats.length === 0 ? (
        <EmptyState
          icon={MessageCircle}
          title="No messages yet"
          body="Open a friend and tap Message to write to them."
          testID="chats-none"
        />
      ) : (
        <RowsCard>
          {list.chats.map((chat, i) => (
            <ChatInListRow
              key={chat.id}
              chat={chat}
              unsent={waiting.some((w) => w.chatId === chat.id)}
              divider={i > 0}
              onPress={() => router.push(chatPath(chat.id) as Href)}
            />
          ))}
        </RowsCard>
      )}
      <RowsCard>
        <ToggleRow
          label="Show when I have read messages"
          help="When this is off, you do not see it from others either."
          value={list.showRead}
          onValueChange={showRead}
          testID="chats-show-read"
        />
      </RowsCard>
      {error ? <ErrorLine text={error} testID="chats-error" /> : null}
    </>
  );
}

function ChatInListRow({
  chat,
  unsent,
  divider,
  onPress,
}: {
  chat: ChatInList;
  /** Something waits on this phone. */
  unsent: boolean;
  divider: boolean;
  onPress: () => void;
}) {
  const title = chatTitle(chat);
  const { last, unread, muted } = chat;
  // The list does not say who wrote in a group: the row only knows that it was somebody else.
  const words = unsent ? 'Not sent yet' : lastText(chat, last, null);
  const when = whenText(new Date(last?.at ?? chat.at), dataNow());
  const count = unread > 0 ? unreadText(unread) : null;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[title, count && `${count} not read`, words, when, muted && 'Muted']
        .filter(Boolean)
        .join('. ')}
      onPress={onPress}
      style={[styles.row, divider ? styles.divider : null]}
      testID={`chat-row-${chat.id}`}
    >
      {chat.kind === 'group' ? <GroupCircle /> : <ChatCircle person={chat.person} />}
      <View style={styles.words}>
        <Text weight="semibold">{title}</Text>
        <Text variant="small" color={count ? 'text' : 'textMuted'} numberOfLines={2}>
          {words}
        </Text>
      </View>
      <View style={styles.end}>
        <Text variant="label" color="textMuted" tabular>
          {when}
        </Text>
        <View style={styles.marks}>
          {muted ? <Icon icon={BellOff} size="small" color="textMuted" /> : null}
          {count ? <Unread text={count} /> : null}
        </View>
      </View>
    </PressableScale>
  );
}

export const styles = StyleSheet.create({
  row: {
    minHeight: 72,
    paddingVertical: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
  words: { flex: 1, minWidth: 0 },
  end: { alignItems: 'flex-end', gap: space[1] },
  marks: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 22 },
});
