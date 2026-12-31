// One chat, for a friend and for the group of a hangout alike (21.14, 21.15). The list is an open
// source one that recycles its rows; what a row, a day line and the text field look like is ours.
// What is shown comes from data/chats/engine.ts, which also sends, catches up and marks as read.
import { Chat, type ChatHandle } from '@kesha-antonov/react-native-chat';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { ArrowDown, ChevronLeft, EllipsisVertical, MessageCircle, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Image,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  chatEngine,
  dataNow,
  peopleData,
  useHangoutPage,
  useOpenChat,
  useWaiting,
  type ChatAnswer,
  type FriendTag,
  type HeldChat,
  type OpenChat,
  type Waiting,
} from '../../data';
import { useAuth } from '../../lib/auth';
import {
  chatTitle,
  closedText,
  createRows,
  dayText,
  DELETED_ACCOUNT,
  isClosed,
  nameIn,
  unreadText,
  whoText,
  type ChatRow,
} from '../../lib/chats';
import { failedText, useOnline } from '../../lib/connection';
import { openWalkingDirections } from '../../lib/directions';
import { personPath, reportPath, requestsPath } from '../../lib/hangouts';
import { openHangoutPath } from '../../lib/startingHangout';
import { openCafeOnMap } from '../../lib/openCafeOnMap';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { ReadState } from '../account/parts';
import { HangoutBar } from '../hangouts/HangoutBar';
import { ChatOutline } from '../outlines/chats';
import { PageModal } from '../PageModal';
import { useLittleRoom } from '../FootLine';
import { useFriendsAtCafes } from '../friends/useFriendsAtCafes';
import { useMeetingGate } from '../people/MeetingGate';
import { breakAtHyphen } from '../people/fitWords';
import { MessageScreen, Middle, PeopleScreen, PeopleTop, TopIcon } from '../people/parts';
import { Button, Icon, Text } from '../ui';
import { ChatMenu, type ChatMenuStep } from './ChatMenu';
import { ClosedBar, Composer, type Written } from './Composer';
import { HoldPlace, type MessageList } from './HoldPlace';
import { MessageMenu, Notice } from './MessageMenu';
import { MessageRow, type RowActions } from './MessageRow';
import { ChatCircle, Unread } from './parts';

const FAILED = 'Could not do that. Try again.';

/** A new row is in the list by then. */
const ROW_DRAWN_MS = 50;
/** Its round button is not drawn: ours, `toNewest`, is square like every other one. */
const LIST_THEME = {
  colors: {
    background: colors.bg,
    scrollToBottomBackground: 'transparent',
    inputFieldBorder: 'transparent',
  },
};

export function ChatView({ id, onBack }: { id: string; onBack: () => void }) {
  const [front, setFront] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFront(true);
      return () => setFront(false);
    }, []),
  );
  const open = useOpenChat(id, front);
  if (open.held)
    return <Ready key={id} open={open} held={open.held} front={front} onBack={onBack} />;
  const top = <PeopleTop title="Chat" onBack={onBack} />;
  if (open.status === 'gone') {
    return (
      <MessageScreen top={top} testID="chat-gone">
        <Middle icon={MessageCircle} title="This chat is not there">
          It is over, or you are not in it any more.
        </Middle>
      </MessageScreen>
    );
  }
  return (
    <PeopleScreen top={top} testID="chat-loading">
      <ReadState
        status={open.status === 'error' ? 'error' : 'loading'}
        outline={<ChatOutline />}
        onRetry={() => void chatEngine.catchUp(id)}
      />
    </PeopleScreen>
  );
}

/** Closed, also when the clock passes the end while the chat is on screen. */
function useClosed(held: HeldChat): boolean {
  const { chat } = held;
  const [, turn] = useState(0);
  const left = chat.closesAt ? Date.parse(chat.closesAt) - dataNow().getTime() : null;
  useEffect(() => {
    // A longer time than this overflows the phone's timer, and nobody has a chat open that long.
    if (left === null || left <= 0 || left > 86_400_000) return;
    const timer = setTimeout(() => turn((n) => n + 1), left + 500);
    return () => clearTimeout(timer);
  }, [left]);
  return isClosed(chat, dataNow());
}

function Ready({
  open,
  held,
  front,
  onBack,
}: {
  open: OpenChat;
  held: HeldChat;
  front: boolean;
  onBack: () => void;
}) {
  const router = useRouter();
  const { userId: me } = useAuth();
  const { width } = useWindowDimensions();
  const online = useOnline();
  const gate = useMeetingGate();
  const waiting = useWaiting();
  const { chat, messages, more } = held;
  const closed = useClosed(held);
  // The chat of a hangout: where and when it is, and the ways out of it.
  const hangout = useHangoutPage(chat.hangoutId);
  const at = hangout.status === 'ready' ? hangout.data : null;
  const list = useRef<ChatHandle | null>(null);
  const messageList = useRef<MessageList['current']>(null!);
  const reduceMotion = useReduceMotion();
  /**
   * One's own message is always seen: the list goes down to it, wherever it was. 0 once the person went
   * somewhere else in the list, so that the keyboard does not take them down again (HoldPlace).
   */
  const newestAskedAt = useRef(0);
  const toNewest = () => {
    newestAskedAt.current = Date.now();
    setTimeout(() => {
      void messageList.current?.scrollToEnd({ animated: !reduceMotion });
    }, ROW_DRAWN_MS);
  };
  const sendAfterRules = (reason: 'terms' | 'suspended') =>
    gate.run(() => {
      chatEngine.retryAll(chat.id, reason);
      toNewest();
    });
  const [step, setStep] = useState<ChatMenuStep>(null);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [replyId, setReplyId] = useState<string | null>(null);
  const [putBack, setPutBack] = useState<{ text: string; key: string } | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [suspended, setSuspended] = useState<string | null>(null);

  const [makeRows] = useState(createRows);
  const rows = useMemo(
    () => makeRows(chat, messages, waiting, me),
    [makeRows, chat, messages, waiting, me],
  );
  // Looked up each time: a message can go at any moment, with its writer or by the team, and its menu
  // or the answer to it goes with it.
  const picked = rows.find((r) => r.rowKey === pickedKey) ?? null;
  const setPicked = (row: ChatRow | null) => setPickedKey(row?.rowKey ?? null);
  const replyTo = messages.find((m) => m.id === replyId && m.state === 'ok') ?? null;
  // Where the new ones began as the chat was opened. It stays there while the chat is open.
  const [firstNew] = useState(() => {
    const others = messages.filter((m) => !m.mine);
    return chat.unread > 0 ? (others[Math.min(chat.unread, others.length) - 1]?.id ?? null) : null;
  });

  const person = (personId: string) => {
    setStep(null);
    router.push(personPath(personId, chat.hangoutId ?? undefined) as Href);
  };
  const nameOf = (personId: string | null) =>
    personId === me ? 'You' : (chat.person?.name ?? nameIn(chat.people, personId));

  /** Runs a change of the chat, and says so when it did not get there. */
  const act = async <T,>(run: () => Promise<ChatAnswer<T>>, onDone: () => void) => {
    setBusy(true);
    setError(null);
    const done = await run().catch(() => null);
    setBusy(false);
    if (done?.ok) onDone();
    else setError(failedText(FAILED));
    return done?.ok ?? false;
  };

  /** What stands between a message and the chat: the rules first, words to change, or just again. */
  const notSent = (one: Waiting) => {
    if (one.reason === 'terms' || one.reason === 'suspended') {
      sendAfterRules(one.reason);
    } else if (one.reason === 'words') {
      if (one.photo) return setPicked(rows.find((r) => r.rowKey === one.clientId) ?? null);
      chatEngine.discard(one.clientId);
      setPutBack({ text: one.text, key: one.clientId });
    } else if (
      one.reason === null ||
      one.reason === 'too_much' ||
      one.reason === 'day' ||
      one.reason === 'deleted'
    ) {
      chatEngine.retry(one.clientId);
    } else {
      setPicked(rows.find((r) => r.rowKey === one.clientId) ?? null);
    }
  };
  // The rules come by themselves the first time a message needs them (D117), and why nobody can write.
  const asked = useRef(new Set<string>());
  const toldWhy = useRef(false);
  useEffect(() => {
    const needs = waiting.filter((w) => w.chatId === chat.id && w.state === 'failed');
    const terms = needs.find((w) => w.reason === 'terms' && !asked.current.has(w.clientId));
    if (terms && front) {
      needs.forEach((w) => asked.current.add(w.clientId));
      sendAfterRules('terms');
    }
    if (needs.some((w) => w.reason === 'suspended') && !toldWhy.current) {
      toldWhy.current = true;
      peopleData()
        .access()
        .then(
          (access) => setSuspended(access?.suspended ?? ''),
          () => {},
        );
    }
  });

  const seenTo = useRef(0);
  const frontNow = useRef(front);
  useEffect(() => {
    frontNow.current = front;
    if (front && seenTo.current) chatEngine.seen(chat.id, seenTo.current);
  }, [front, chat.id]);

  // Said out loud as it comes, for whoever does not see the list.
  const newest = messages[0];
  const said = useRef(newest?.seq ?? 0);
  useEffect(() => {
    if (!newest || newest.seq <= said.current) return;
    said.current = newest.seq;
    if (newest.mine || !frontNow.current) return;
    AccessibilityInfo.announceForAccessibility(
      `${nameOf(newest.from)}: ${newest.text || 'a photo'}`,
    );
  });

  const now: RowActions = {
    onMenu: (row) => {
      setError(null);
      setPicked(row);
    },
    onNotSent: notSent,
    onPerson: person,
    onQuote: (messageId) => {
      if (messages.some((m) => m.id === messageId)) {
        newestAskedAt.current = 0;
        list.current?.scrollToMessage(messageId, { animated: true });
      } else setNotice('That message is further up. Scroll up to load it.');
    },
    onPhoto: setPhoto,
    onReact: (messageId, reaction) => {
      if (closed) return;
      chatEngine.react(chat.id, messageId, reaction).then(
        (done) => !done.ok && setNotice(FAILED),
        () => setNotice(failedText(FAILED)),
      );
    },
    nameOf,
  };
  // The rows keep the same functions, so that typing in the field does not draw the list again.
  const latest = useRef(now);
  useEffect(() => {
    latest.current = now;
  });
  const [steady] = useState<RowActions>(() => ({
    onMenu: (row) => latest.current.onMenu(row),
    onNotSent: (one) => latest.current.onNotSent(one),
    onPerson: (one) => latest.current.onPerson(one),
    onQuote: (one) => latest.current.onQuote(one),
    onPhoto: (uri) => latest.current.onPhoto(uri),
    onReact: (one, reaction) => latest.current.onReact(one, reaction),
    nameOf: (one) => latest.current.nameOf(one),
  }));
  const renderMessage = useCallback(
    ({ currentMessage }: { currentMessage: ChatRow }) => (
      <MessageRow row={currentMessage} chatId={chat.id} offline={!online} {...steady} />
    ),
    [chat.id, online, steady],
  );
  const [listProps] = useState(() => ({
    onScrollBeginDrag: () => {
      newestAskedAt.current = 0;
    },
    onViewableItemsChanged: ({ viewableItems }: { viewableItems: { item: unknown }[] }) => {
      const seqs = viewableItems.map(({ item }) => (item as ChatRow | null)?.message?.seq ?? 0);
      seenTo.current = Math.max(seenTo.current, ...seqs);
      if (frontNow.current && seenTo.current) chatEngine.seen(chat.id, seenTo.current);
    },
  }));

  const send = ({ clientId, text, photo: withPhoto }: Written) => {
    setNotice(null);
    chatEngine.add({
      clientId,
      chatId: chat.id,
      text,
      photo: withPhoto,
      reply: replyTo && {
        id: replyTo.id,
        state: 'ok',
        from: replyTo.from,
        text: replyTo.text,
        photo: replyTo.photo !== null,
      },
      at: dataNow().toISOString(),
    });
    setReplyId(null);
    toNewest();
  };

  const why = closed
    ? closedText(chat, at && !at.now ? at.status === 'cancelled' : null)
    : suspended !== null
      ? {
          title: 'You cannot write messages now',
          body: suspended || 'The Commotion team stopped this for you.',
        }
      : null;
  const typing = open.typing.map(nameOf).filter((n) => n !== DELETED_ACCOUNT);
  const out = useFriendsAtCafes();
  const cafe = chat.kind === 'friends' && chat.person ? out[chat.person.id] : undefined;
  const under =
    typing.length > 0
      ? `${typing.join(' and ')} ${typing.length > 1 ? 'are' : 'is'} typing`
      : chat.kind === 'group'
        ? whoText(chat.people, me, at?.mine === 'going' ? at.starter?.id : undefined)
        : cafe
          ? `At ${cafe.cafeName}`
          : null;
  const title = chatTitle(chat);
  // Once a planned one is over its chat is closed, and says so itself. One that was on leaves its chat open.
  const bar =
    at && at.status !== 'cancelled' && (at.status !== 'over' || (at.now && !closed)) ? at : null;
  const ahead = at?.status === 'coming' || at?.status === 'on';
  const gutter = screenGutter(width);
  const little = useLittleRoom();

  return (
    <View style={styles.screen} testID="chat">
      <Top
        line={!bar}
        group={chat.kind === 'group'}
        friend={chat.kind === 'friends' ? chat.person : null}
        title={title}
        under={under}
        // While they write, the line is not the café's.
        onUnder={cafe && typing.length === 0 ? () => openCafeOnMap(router, cafe.cafeId) : undefined}
        onBack={onBack}
        onTitle={
          chat.kind === 'group'
            ? () => setStep('people')
            : chat.person
              ? () => person(chat.person!.id)
              : null
        }
        onMore={() => {
          setError(null);
          setStep('menu');
        }}
      />
      {bar ? (
        <HangoutBar
          page={bar}
          asOf={hangout.status === 'ready' ? hangout.asOf : undefined}
          onOpen={() => router.push(openHangoutPath(bar) as Href)}
          onRoute={(cafe) =>
            void openWalkingDirections(cafe).then(
              (opened) => !opened && setNotice('Google Maps did not open. Try again.'),
            )
          }
        />
      ) : null}
      <View style={styles.flex}>
        <Chat<ChatRow>
          chatRef={list}
          messagesContainerRef={messageList}
          messages={rows}
          user={{ _id: me ?? 'me' }}
          colorScheme="dark"
          darkTheme={LIST_THEME}
          renderWallpaper={null}
          messagesContainerStyle={{ paddingHorizontal: gutter }}
          renderMessage={renderMessage}
          renderDay={renderDay}
          isDayAnimationEnabled={false}
          renderChatEmpty={() => <Nothing name={title} group={chat.kind === 'group'} />}
          firstUnreadMessageId={firstNew}
          renderUnreadSeparator={renderNew}
          loadEarlierMessagesProps={{
            isAvailable: more,
            isLoading: open.older === 'loading',
            isInfiniteScrollEnabled: true,
            onPress: () => void chatEngine.loadOlder(chat.id),
          }}
          renderLoadEarlier={() => <Older state={open.older} id={chat.id} />}
          scrollToBottomComponent={ToNewest}
          scrollToBottomContentStyle={styles.toNewest}
          renderScrollToBottomUnreadCount={renderCount}
          listProps={listProps}
          emojiKeyboard={false}
          attachments={false}
          audioRecording={false}
          videoRecording={false}
          enableGestureHandlerRootView={false}
          renderInputToolbar={
            <View style={{ paddingHorizontal: gutter }}>
              <HoldPlace list={messageList} onNewest={toNewest} askedAt={newestAskedAt} />
              {notice ? <Notice text={notice} /> : null}
              {gate.error ? <Notice text={gate.error} /> : null}
              {!online ? (
                <View style={little ? styles.offline : null}>
                  <Text variant="label" color="textMuted" testID="chat-offline">
                    No internet. What you write waits here and goes when it is back.
                  </Text>
                </View>
              ) : null}
              {why ? (
                <ClosedBar {...why} />
              ) : (
                <Composer
                  chatId={chat.id}
                  replyTo={replyTo}
                  replyName={replyTo ? nameOf(replyTo.from) : ''}
                  putBack={putBack}
                  onNoReply={() => setReplyId(null)}
                  onSend={send}
                />
              )}
            </View>
          }
        />
      </View>
      <MessageMenu
        row={picked}
        open={!why}
        busy={busy}
        error={error}
        onClose={() => setPicked(null)}
        onReact={(reaction) =>
          void act(
            () => chatEngine.react(chat.id, picked!.message!.id, reaction),
            () => setPicked(null),
          )
        }
        onReply={() => {
          setReplyId(picked!.message!.id);
          setPicked(null);
        }}
        onCopy={() => {
          void Clipboard.setStringAsync(picked!.text);
          setPicked(null);
        }}
        onRetry={() => {
          const one = picked!.waiting!;
          setPicked(null);
          if (one.reason === 'terms' || one.reason === 'suspended') notSent(one);
          else chatEngine.retry(one.clientId);
        }}
        onDiscard={() => {
          chatEngine.discard(picked!.waiting!.clientId);
          setPicked(null);
        }}
        onDelete={(everyone) =>
          void act(
            () => chatEngine.remove(chat.id, picked!.message!, everyone),
            () => setPicked(null),
          )
        }
        onReport={() => {
          const { id } = picked!.message!;
          setPicked(null);
          router.push(
            `/chats/report/${encodeURIComponent(id)}?chat=${encodeURIComponent(chat.id)}` as Href,
          );
        }}
      />
      <ChatMenu
        chat={chat}
        me={me}
        step={step}
        busy={busy}
        error={error}
        onStep={(next) => {
          setError(null);
          setStep(next);
        }}
        onPerson={person}
        onMute={() =>
          void act(
            () => chatEngine.mute(chat.id, !chat.muted),
            () => setStep(null),
          )
        }
        onClear={() =>
          void act(
            () => chatEngine.clear(chat.id),
            () => setStep(null),
          )
        }
        hangout={
          chat.hangoutId
            ? {
                onLeave:
                  at?.mine === 'going' && ahead
                    ? () => {
                        setStep(null);
                        router.push(`${openHangoutPath(at)}${at.now ? '&' : '?'}ask=leave` as Href);
                      }
                    : null,
                onRemove:
                  at?.mine === 'starter' && ahead
                    ? () => {
                        setStep(null);
                        router.push(requestsPath(at.id) as Href);
                      }
                    : null,
                onReport: () => {
                  setStep(null);
                  router.push(reportPath(chat.hangoutId!) as Href);
                },
              }
            : undefined
        }
        onReportPerson={() => {
          setStep(null);
          router.push(`/person/${encodeURIComponent(chat.person!.id)}/report` as Href);
        }}
        onBlock={() =>
          void act(
            () =>
              peopleData()
                .block(chat.person!.id)
                .then((done): ChatAnswer =>
                  done.ok ? { ok: true, data: null } : { ok: false, reason: 'refused' },
                ),
            () => {
              setStep(null);
              void chatEngine.refreshList();
              onBack();
            },
          )
        }
      />
      {gate.sheets}
      <WholePhoto uri={photo} onClose={() => setPhoto(null)} />
    </View>
  );
}

/** A label is 18 tall: a tap on it counts over 48, most of it below, clear of the name. */
const UNDER_SLOP = { top: 6, bottom: 24, right: 24 };

function Top({
  line,
  group,
  friend,
  title,
  under,
  onUnder,
  onBack,
  onTitle,
  onMore,
}: {
  /** A line under it. Where a hangout is has its own (21.14). */
  line: boolean;
  /** The chat of a hangout: its menu has other things (21.43). */
  group: boolean;
  /** The other one, in a chat with a friend: their picture leads to their page. */
  friend: FriendTag | null;
  title: string;
  under: string | null;
  /** The café they are at: the line under the name opens it on the map. */
  onUnder?: () => void;
  onBack: () => void;
  onTitle: (() => void) | null;
  onMore: () => void;
}) {
  const insets = useSafeAreaInsets();
  const edge = screenGutter(useWindowDimensions().width);
  return (
    <View style={[styles.top, { paddingTop: insets.top }]}>
      <TopIcon icon={ChevronLeft} label="Back" onPress={onBack} />
      <View style={styles.title}>
        <Pressable
          accessibilityRole={onTitle ? 'button' : 'header'}
          accessibilityLabel={under && !onUnder ? `${title}. ${under}` : title}
          accessibilityLiveRegion="polite"
          disabled={!onTitle}
          onPress={onTitle ?? undefined}
          style={styles.press}
          testID="chat-title"
        />
        {/* Drawn over the button, so that the café's name in it can be one of its own. */}
        {friend ? (
          <View pointerEvents="none">
            <ChatCircle person={friend} size={36} />
          </View>
        ) : null}
        <View style={styles.names} pointerEvents="box-none">
          <View pointerEvents="none">
            <Text weight="semibold" numberOfLines={2} accessible={false}>
              {breakAtHyphen(title)}
            </Text>
          </View>
          {under ? (
            <Pressable
              accessible={Boolean(onUnder)}
              accessibilityRole={onUnder ? 'button' : undefined}
              accessibilityLabel={onUnder ? `${under}. Opens the café` : undefined}
              onPress={onUnder}
              hitSlop={UNDER_SLOP}
              pointerEvents={onUnder ? 'auto' : 'none'}
              style={styles.under}
              testID="chat-at"
            >
              <Text variant="label" color="textMuted" numberOfLines={2} testID="chat-under">
                {under}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <TopIcon
        icon={EllipsisVertical}
        label={group ? 'More: mute, report or leave' : 'More: mute, delete, report or block'}
        onPress={onMore}
        testID="chat-more"
      />
      {line ? <View style={[styles.edge, { left: edge, right: edge }]} /> : null}
    </View>
  );
}

function DayLine({ at }: { at: Date }) {
  return <Line text={dayText(at, dataNow())} />;
}

// Always the same functions: a new one would draw every day line again.
const renderDay = ({ createdAt }: { createdAt: Date | number }) => (
  <DayLine at={new Date(createdAt)} />
);
const renderNew = () => <Line text="New messages" />;

function Line({ text }: { text: string }) {
  return (
    <View style={styles.day} accessible accessibilityRole="header" accessibilityLabel={text}>
      <View style={styles.rule} />
      <Text variant="label" color="textMuted">
        {text}
      </Text>
      <View style={styles.rule} />
    </View>
  );
}

function Nothing({ name, group }: { name: string; group: boolean }) {
  return (
    <View style={styles.nothing} testID="chat-empty">
      <Text weight="semibold">No messages yet</Text>
      <Text variant="small" color="textMuted" style={styles.centred}>
        {group ? 'Say hello to the others.' : `Say hello to ${name}.`}
      </Text>
    </View>
  );
}

function Older({ state, id }: { state: OpenChat['older']; id: string }) {
  if (state === 'error') {
    return (
      <Button
        variant="quiet"
        size="compact"
        label="Older messages did not load. Try again"
        onPress={() => void chatEngine.loadOlder(id)}
        testID="chat-older-again"
      />
    );
  }
  return (
    <Text variant="label" color="textMuted" style={styles.older}>
      {state === 'loading' ? 'Loading older messages' : ' '}
    </Text>
  );
}

const ToNewest = () => <Icon icon={ArrowDown} size="inline" />;
const renderCount = (count: number) => ({
  content: count > 0 ? <Unread text={unreadText(count)} /> : null,
  accessibilityLabel: count > 0 ? `Go to the newest, ${count} new` : 'Go to the newest',
});

function WholePhoto({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <PageModal
      visible={uri !== null}
      transparent={false}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={[styles.whole, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <TopIcon icon={X} label="Close" onPress={onClose} testID="photo-close" />
        {uri ? (
          <Image
            source={{ uri }}
            resizeMode="contain"
            accessibilityLabel="Photo"
            style={styles.flex}
            testID="photo-whole"
          />
        ) : null}
      </View>
    </PageModal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.bg },
  top: {
    paddingHorizontal: space[2],
    flexDirection: 'row',
    alignItems: 'center',
  },
  edge: {
    position: 'absolute',
    bottom: 0,
    height: borderWidth.hairline,
    backgroundColor: colors.line,
  },
  title: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    paddingVertical: space[1],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  press: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  names: { flex: 1, minWidth: 0 },
  under: { alignSelf: 'flex-start', maxWidth: '100%' },
  day: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3] },
  rule: { flex: 1, height: borderWidth.hairline, backgroundColor: colors.line },
  nothing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[1] },
  centred: { textAlign: 'center' },
  older: { textAlign: 'center', paddingVertical: space[2] },
  // On a low phone with large text the messages end right above these words.
  offline: {
    marginTop: space[1],
    paddingTop: space[2],
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  toNewest: {
    alignItems: 'center',
    justifyContent: 'center',
    width: tapTarget.regular,
    height: tapTarget.regular,
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  whole: { flex: 1, backgroundColor: colors.bg },
});
