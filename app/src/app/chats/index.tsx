// Messages (7.46): all chats, the last active first: with friends and in the groups of hangouts, which
// leave the list when they close. "Read" can be switched off here, for both sides, as people know it
// from other chat apps.
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { BellOff, MessageCircle } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ReadState } from '../../components/account/parts';
import { ChatCircle, GroupCircle } from '../../components/chats/parts';
import { ErrorLine } from '../../components/ErrorLine';
import { BackTo, NewDot, ROW_CIRCLE, ScreenTitle } from '../../components/friends/parts';
import { ChatsOutline } from '../../components/outlines/chats';
import { breakAtHyphen } from '../../components/people/fitWords';
import { PeopleScreen } from '../../components/people/parts';
import { SignInGate } from '../../components/SignInGate';
import {
  EmptyState,
  Icon,
  PressableScale,
  Text,
  ToggleRow,
  useLargeText,
} from '../../components/ui';
import {
  chatEngine,
  dataNow,
  useChatState,
  useHangoutPage,
  useLookAgain,
  type ChatInList,
  type HangoutPerson,
} from '../../data';
import { NOW_AGAIN_MS } from '../../data/useTimeAt';
import { useAuth } from '../../lib/auth';
import { useBackName } from '../../lib/backName';
import {
  CHATS_PATH,
  chatPath,
  chatTitle,
  lastText,
  listed,
  unreadText,
  whenText,
} from '../../lib/chats';
import { failedText } from '../../lib/connection';
import { FRIENDS_PATH } from '../../lib/friends';
import { borderWidth, colors, space } from '../../theme';

const NOBODY: HangoutPerson[] = [];

export default function ChatsScreen() {
  const router = useRouter();
  const backTo = useBackName('Friends');
  return (
    <PeopleScreen
      testID="chats"
      gap={space[5]}
      top={
        <BackTo
          page={backTo}
          onBack={() => (router.canGoBack() ? router.back() : router.replace(FRIENDS_PATH as Href))}
        />
      }
    >
      <ScreenTitle title="Messages" line="With friends, and with the people in your hangouts." />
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
  useFocusEffect(useCallback(() => chatEngine.showList(), []));
  // Once for all the groups together: every row reads again each time one asks.
  useLookAgain(list?.chats.some(({ kind }) => kind === 'group') ?? false, NOW_AGAIN_MS);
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
  // The hangout's page still opens a chat that closed, to read it.
  const chats = listed(list.chats, dataNow());
  return (
    <View>
      {chats.length === 0 ? (
        <View style={styles.none}>
          <EmptyState
            icon={MessageCircle}
            title="No messages yet"
            body="Tap the bubble beside a friend to write to them."
            action={{
              label: 'See your friends',
              onPress: () => router.dismissTo(FRIENDS_PATH as Href),
            }}
            testID="chats-none"
          />
        </View>
      ) : (
        chats.map((chat, i) => {
          const row = {
            chat,
            unsent: waiting.some((w) => w.chatId === chat.id),
            divider: i > 0,
            onPress: () => router.push(chatPath(chat.id) as Href),
          };
          return chat.kind === 'group' ? (
            <GroupRow key={chat.id} {...row} />
          ) : (
            <ChatInListRow key={chat.id} {...row} people={NOBODY} />
          );
        })
      )}
      <View style={styles.showRead}>
        <ToggleRow
          label="Show when I've read a message"
          help="Off: you don't see it from others either"
          value={list.showRead}
          onValueChange={showRead}
          testID="chats-show-read"
        />
      </View>
      {error ? <ErrorLine text={error} testID="chats-error" /> : null}
    </View>
  );
}

type RowProps = {
  chat: ChatInList;
  /** Something waits on this phone. */
  unsent: boolean;
  divider: boolean;
  onPress: () => void;
};

/** The list does not say who is in a group: its hangout does. */
function GroupRow(props: RowProps) {
  const { userId: me } = useAuth();
  const page = useHangoutPage(props.chat.hangoutId, false);
  const found = page.status === 'ready' ? page.data : null;
  const people = found ? [found.starter, ...found.guests] : [];
  return (
    <ChatInListRow
      {...props}
      people={people.filter((one): one is HangoutPerson => one !== null && one.id !== me)}
    />
  );
}

function ChatInListRow({
  chat,
  unsent,
  divider,
  onPress,
  people,
}: RowProps & {
  /** The others in a group, as far as they are known. */
  people: readonly HangoutPerson[];
}) {
  const large = useLargeText();
  const title = chatTitle(chat);
  const { last, unread, muted } = chat;
  const writer = people.find((one) => one.id === last?.from)?.name ?? null;
  const words = unsent ? 'Not sent yet' : lastText(chat, last, writer);
  const when = whenText(new Date(last?.at ?? chat.at), dataNow());
  const news = unread > 0 ? `${unreadText(unread)} new` : null;
  const time = (
    <Text variant="label" color="textMuted" tabular>
      {when}
    </Text>
  );
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[title, news, words, when, muted && 'Muted'].filter(Boolean).join('. ')}
      onPress={onPress}
      style={[styles.row, divider ? styles.divider : null]}
      testID={`chat-row-${chat.id}`}
    >
      <View style={styles.side}>
        {chat.kind === 'group' ? (
          <GroupCircle people={people} />
        ) : (
          <ChatCircle person={chat.person} size={ROW_CIRCLE} />
        )}
      </View>
      <View style={styles.words}>
        <View style={styles.line}>
          <Text weight="semibold" style={styles.flex}>
            {breakAtHyphen(title)}
          </Text>
          {large ? null : time}
        </View>
        <View style={styles.line}>
          <Text
            variant="small"
            weight={news ? 'semibold' : 'regular'}
            color={news ? 'text' : 'textMuted'}
            numberOfLines={2}
            style={styles.flex}
          >
            {words}
          </Text>
          {muted ? <Icon icon={BellOff} size="small" color="textMuted" /> : null}
          {news ? <NewDot /> : null}
        </View>
        {large ? time : null}
      </View>
    </PressableScale>
  );
}

export const styles = StyleSheet.create({
  row: { minHeight: 72, paddingVertical: space[3], flexDirection: 'row', gap: 14 },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
  side: { width: 48, alignItems: 'center' },
  words: { flex: 1, minWidth: 0, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  flex: { flex: 1, minWidth: 0 },
  none: { paddingBottom: space[5] },
  showRead: {
    minHeight: 64,
    justifyContent: 'center',
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
});
