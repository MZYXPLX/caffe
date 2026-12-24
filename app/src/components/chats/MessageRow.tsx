// One message, in the look of 21.14: others on the left on `surface`, one's own on the right on
// `surfaceInner`, the name above in a group and the time below, with the mark in words. Holding a
// message opens its menu; a screen reader has the same as an action.
import { ImageIcon, Reply } from 'lucide-react-native';
import { memo } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import {
  chatEngine,
  dataNow,
  useChatPhoto,
  type ChatPhoto,
  type ChatQuote,
  type ChatReaction,
  type Waiting,
} from '../../data';
import {
  DELETED_ACCOUNT,
  MARKS,
  messageText,
  notSentText,
  rowLabel,
  type ChatRow,
} from '../../lib/chats';
import { clock } from '../../lib/dates';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { Icon, Text } from '../ui';
import { REACTION_ICONS } from './parts';

export type RowActions = {
  onMenu: (row: ChatRow) => void;
  /** A tap on one that was not sent. */
  onNotSent: (waiting: Waiting) => void;
  onPerson: (personId: string) => void;
  onQuote: (messageId: string) => void;
  onPhoto: (uri: string) => void;
  onReact: (messageId: string, reaction: ChatReaction | null) => void;
  nameOf: (personId: string | null) => string;
};

const PHOTO_WIDTH = 220;
const HOLD_MS = 300;
/** Between a wide and a tall one, so that no photo fills the screen: the whole of it opens on a tap. */
const shapeOf = ({ width, height }: { width: number; height: number }) =>
  Math.min(1.6, Math.max(0.7, width / Math.max(1, height)));

export const MessageRow = memo(function MessageRow({
  row,
  chatId,
  ...act
}: RowActions & { row: ChatRow; chatId: string }) {
  const { message, waiting, mine } = row;
  const gone = message !== null && message.state !== 'ok';
  const failed = waiting?.state === 'failed';
  const reply = gone ? null : (message?.reply ?? waiting?.reply);
  const text = message ? messageText({ ...message, photo: null }) : row.text;
  const name = mine ? 'You' : act.nameOf(row.from);
  const spoken = rowLabel(row, name, dataNow());
  const menu = () => act.onMenu(row);
  const tap = failed ? () => act.onNotSent(waiting) : undefined;
  return (
    <View style={[styles.row, mine ? styles.mine : null, row.first ? styles.first : null]}>
      {row.name ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${row.name}. Open their page`}
          disabled={!row.from || row.name === DELETED_ACCOUNT}
          onPress={() => row.from && act.onPerson(row.from)}
          hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}
          style={styles.name}
          testID={`message-name-${row.from}`}
        >
          <Text variant="label" color="textMuted">
            {row.name}
          </Text>
        </Pressable>
      ) : null}
      <Pressable
        accessible={false}
        onPress={tap}
        onLongPress={menu}
        delayLongPress={HOLD_MS}
        style={[styles.bubble, mine ? styles.own : null]}
      >
        {reply ? <Quote reply={reply} name={row.quoteName} onPress={act.onQuote} /> : null}
        {message?.photo && !gone ? (
          <SentPhoto
            chatId={chatId}
            messageId={message.id}
            photo={message.photo}
            label={text ? 'Photo' : spoken}
            onOpen={act.onPhoto}
            onMenu={menu}
          />
        ) : null}
        {waiting?.photo ? <WaitingPhoto waiting={waiting} /> : null}
        {text || !message?.photo ? (
          <Pressable
            accessible
            accessibilityLabel={spoken}
            accessibilityHint={failed ? undefined : 'Hold for reactions and more'}
            accessibilityActions={[{ name: 'longpress', label: 'Reactions and more' }]}
            onAccessibilityAction={menu}
            onPress={tap}
            onLongPress={menu}
            delayLongPress={HOLD_MS}
            testID={`message-${row.rowKey}`}
          >
            {text ? <Text color={gone ? 'textMuted' : 'text'}>{text}</Text> : null}
          </Pressable>
        ) : null}
      </Pressable>
      {message && message.reactions.length > 0 ? (
        <View style={[styles.reactions, mine ? styles.mineItems : null]}>
          {message.reactions.map(({ reaction, count, mine: on }) => (
            <Pressable
              key={reaction}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${reaction}, ${count}. ${on ? 'Take yours back' : 'Add yours'}`}
              onPress={() => act.onReact(message.id, on ? null : reaction)}
              hitSlop={{ top: 10, bottom: 10, left: 2, right: 2 }}
              style={[styles.reaction, on ? styles.reactionOn : null]}
              testID={`reaction-${reaction}-${message.id}`}
            >
              <Icon icon={REACTION_ICONS[reaction]} size="small" />
              <Text variant="label" tabular>
                {String(count)}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Text
        variant="label"
        color={failed ? 'danger' : 'textMuted'}
        tabular
        style={mine ? styles.right : null}
        // The bubble says all of it.
        importantForAccessibility="no"
        accessibilityElementsHidden
        testID={`message-under-${row.rowKey}`}
      >
        {underText(row)}
      </Text>
    </View>
  );
});

function underText({ waiting, mark, createdAt }: ChatRow): string {
  if (waiting?.state === 'failed') return notSentText(waiting.reason, waiting.until);
  if (waiting) return waiting.state === 'sending' ? 'Sending' : 'Waiting to be sent';
  return mark ? `${clock(createdAt)}, ${MARKS[mark].toLowerCase()}` : clock(createdAt);
}

function Quote({
  reply,
  name,
  onPress,
}: {
  reply: ChatQuote;
  name: string | null;
  onPress: (id: string) => void;
}) {
  const there = reply.state === 'ok';
  return (
    <Pressable
      disabled={!there}
      onPress={() => there && onPress(reply.id)}
      accessible={false}
      style={styles.quote}
      testID="message-quote"
    >
      <Icon icon={Reply} size="small" color="textMuted" />
      <View style={styles.flex}>
        {there ? (
          <Text variant="label" weight="semibold">
            {name ?? ''}
          </Text>
        ) : null}
        <Text variant="label" color="textMuted" numberOfLines={2}>
          {there ? reply.text || 'Photo' : 'This message is not there any more'}
        </Text>
      </View>
    </Pressable>
  );
}

/** The space is there before the photo is, so nothing moves when it comes. */
function SentPhoto({
  chatId,
  messageId,
  photo,
  label,
  onOpen,
  onMenu,
}: {
  chatId: string;
  messageId: string;
  photo: ChatPhoto;
  /** With no text beside it, the photo says all there is to say about the message. */
  label: string;
  onOpen: (uri: string) => void;
  onMenu: () => void;
}) {
  const fine = photo.state === 'ok';
  const { uri, again } = useChatPhoto(chatId, messageId, fine ? photo.path : null);
  const words = !fine
    ? photo.state === 'hidden'
      ? 'This photo was reported. The Commotion team will look at it.'
      : 'This photo is not there any more'
    : photo.path === null
      ? 'Photo, placeholder'
      : uri === null
        ? 'Did not load. Tap to try again'
        : 'Loading photo';
  return (
    <Pressable
      accessibilityRole={uri ? 'imagebutton' : 'image'}
      accessibilityLabel={`${label}. ${uri ? 'Open it' : words}`}
      accessibilityActions={[{ name: 'longpress', label: 'Reactions and more' }]}
      onAccessibilityAction={onMenu}
      onPress={() => (uri ? onOpen(uri) : fine && photo.path && again())}
      onLongPress={onMenu}
      delayLongPress={HOLD_MS}
      style={[styles.photo, fine ? { aspectRatio: shapeOf(photo) } : styles.noPhoto]}
      testID={`message-photo-${photo.id}`}
    >
      {uri ? (
        <Image source={{ uri }} resizeMode="cover" style={StyleSheet.absoluteFill} />
      ) : (
        <>
          <Icon icon={ImageIcon} color="textMuted" />
          <Text variant="label" color="textMuted" style={styles.centred}>
            {words}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/** One's own photo on its way: how far it is, and the way to stop it. */
function WaitingPhoto({ waiting }: { waiting: Waiting }) {
  const { photo, progress, clientId } = waiting;
  if (!photo) return null;
  const percent = progress === null ? null : Math.round(progress * 100);
  return (
    <View style={styles.sendingPhoto}>
      <View style={[styles.photo, { aspectRatio: shapeOf(photo) }]}>
        <Image source={{ uri: photo.uri }} resizeMode="cover" style={StyleSheet.absoluteFill} />
      </View>
      {percent !== null ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Sending the photo"
          accessibilityValue={{ min: 0, max: 100, now: percent }}
          style={styles.track}
        >
          <View style={[styles.done, { width: `${percent}%` }]} />
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Stop. Do not send this photo"
        onPress={() => chatEngine.discard(clientId)}
        style={styles.stop}
        testID={`photo-stop-${clientId}`}
      >
        <Text variant="small" weight="semibold">
          Do not send
        </Text>
      </Pressable>
    </View>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { alignItems: 'flex-start', gap: space[1], paddingBottom: space[2] },
  mine: { alignItems: 'flex-end' },
  first: { paddingTop: space[2] },
  name: { justifyContent: 'center' },
  bubble: {
    maxWidth: '82%',
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: space[2],
    borderRadius: radii.inner,
    backgroundColor: colors.surface,
  },
  own: { backgroundColor: colors.surfaceInner },
  quote: {
    flexDirection: 'row',
    gap: space[2],
    paddingLeft: space[2],
    borderLeftWidth: borderWidth.strong,
    borderLeftColor: colors.line,
  },
  photo: {
    width: PHOTO_WIDTH,
    maxWidth: '100%',
    borderRadius: radii.chip,
    overflow: 'hidden',
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
  },
  noPhoto: { padding: space[3] },
  centred: { textAlign: 'center' },
  sendingPhoto: { gap: space[2] },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.line, overflow: 'hidden' },
  done: { height: 4, backgroundColor: colors.text },
  stop: { minHeight: tapTarget.regular, justifyContent: 'center' },
  reactions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, maxWidth: '82%' },
  mineItems: { justifyContent: 'flex-end' },
  reaction: {
    minHeight: 28,
    paddingHorizontal: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    borderRadius: radii.chip,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  reactionOn: { borderColor: colors.text },
  right: { textAlign: 'right', maxWidth: '82%' },
});
