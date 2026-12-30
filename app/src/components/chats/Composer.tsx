// The bottom of a chat (21.14): the message being answered, the photo that goes with it, the text
// field and Send. Or, where nobody can write, why not (21.15).
import { Camera, ImagePlus, Images, Send, X } from 'lucide-react-native';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Image, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CHAT_LIMITS, chatEngine, type ChatMessage, type ChatPhotoFile } from '../../data';
import { dropWaitingPhoto } from '../../lib/chatFiles';
import { chatPhotoFrom, readyChatPhoto, type PhotoFrom } from '../../lib/chatPhoto';
import { messageText } from '../../lib/chats';
import { newRequestId } from '../../lib/friends';
import { borderWidth, colors, radii, space, tapTarget, typeScale } from '../../theme';
import { AskSheet } from '../communities/parts';
import { cursor } from '../cursor';
import { ErrorLine } from '../ErrorLine';
import { Icon, Text } from '../ui';
import { Choice } from './parts';

export type Written = {
  clientId: string;
  text: string;
  photo: ChatPhotoFile | null;
};
type Attached = { clientId: string; photo: ChatPhotoFile };

export function Composer({
  chatId,
  replyTo,
  replyName,
  /** Text put back to change it, with the id of the message it was. */
  putBack,
  onNoReply,
  onSend,
}: {
  chatId: string;
  replyTo: ChatMessage | null;
  replyName: string;
  putBack: { text: string; key: string } | null;
  onNoReply: () => void;
  onSend: (written: Written) => void;
}) {
  const insets = useSafeAreaInsets();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState(() => chatEngine.draft(chatId));
  const [attached, setAttached] = useState<Attached | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [used, setUsed] = useState<string | null>(null);

  if (putBack && putBack.key !== used) {
    setUsed(putBack.key);
    setText(putBack.text);
  }
  useEffect(() => {
    if (replyTo || putBack) input.current?.focus();
  }, [replyTo, putBack]);

  // A photo that was picked and not sent goes from the phone with the screen.
  const unsent = useRef<Attached | null>(null);
  useEffect(() => {
    unsent.current = attached;
  }, [attached]);
  useEffect(() => () => void (unsent.current && dropWaitingPhoto(unsent.current.photo.uri)), []);

  const write = (now: string) => {
    setText(now);
    chatEngine.keepDraft(chatId, now);
    if (now.trim()) chatEngine.typing(chatId);
  };
  const add = async (from: PhotoFrom) => {
    setError(null);
    setBusy(true);
    try {
      const picked = await chatPhotoFrom(from);
      if (picked === 'refused') {
        setError('Commotion cannot use the camera. Allow it in your phone settings.');
      } else if (picked !== 'closed') {
        const clientId = newRequestId();
        const photo = await readyChatPhoto(picked.uri, clientId);
        if (attached) dropWaitingPhoto(attached.photo.uri);
        setAttached({ clientId, photo });
      }
    } catch {
      setError('Could not open that photo. Try another one.');
    }
    setBusy(false);
    setAdding(false);
  };
  const send = () => {
    const words = text.trim();
    if (!words && !attached) return;
    unsent.current = null;
    onSend({
      clientId: attached?.clientId ?? newRequestId(),
      text: words,
      photo: attached?.photo ?? null,
    });
    setAttached(null);
    setText('');
    chatEngine.keepDraft(chatId, '');
    setError(null);
  };
  const ready = text.trim().length > 0 || attached !== null;

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom + space[2] }]}>
      {error ? <ErrorLine text={error} testID="composer-error" /> : null}
      {replyTo ? (
        <View style={styles.above}>
          <View style={styles.flex} accessible>
            <Text variant="label" weight="semibold">{`Answering ${replyName}`}</Text>
            <Text variant="label" color="textMuted" numberOfLines={1}>
              {messageText(replyTo)}
            </Text>
          </View>
          <Take label="Do not answer this message" onPress={onNoReply} testID="reply-off" />
        </View>
      ) : null}
      {attached ? (
        <View style={styles.above}>
          <Image
            source={{ uri: attached.photo.uri }}
            accessibilityLabel="The photo you picked"
            style={styles.thumb}
          />
          <Text variant="small" style={styles.flex}>
            Photo ready to send
          </Text>
          <Take
            label="Take the photo off"
            onPress={() => {
              dropWaitingPhoto(attached.photo.uri);
              setAttached(null);
            }}
            testID="photo-off"
          />
        </View>
      ) : null}
      <View style={styles.line}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a photo"
          onPress={() => setAdding(true)}
          style={styles.add}
          testID="composer-photo"
        >
          <Icon icon={ImagePlus} />
        </Pressable>
        <TextInput
          {...cursor}
          ref={input}
          value={text}
          onChangeText={write}
          multiline
          maxLength={CHAT_LIMITS.text}
          placeholder="Message"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Message"
          style={styles.input}
          testID="composer-text"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: !ready }}
          disabled={!ready}
          onPress={send}
          style={styles.send}
          testID="composer-send"
        >
          <Icon icon={Send} color={ready ? 'text' : 'textMuted'} />
        </Pressable>
      </View>
      <AskSheet
        visible={adding}
        title="Add a photo"
        onClose={() => setAdding(false)}
        testID="add-photo"
      >
        <View>
          <Choice
            icon={Camera}
            label="Take a photo"
            disabled={busy}
            onPress={() => void add('camera')}
            testID="photo-camera"
          />
          <Choice
            icon={Images}
            label="Choose a photo"
            disabled={busy}
            divider
            onPress={() => void add('gallery')}
            testID="photo-gallery"
          />
        </View>
      </AskSheet>
    </View>
  );
}

function Take({ label, onPress, testID }: { label: string; onPress: () => void; testID: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.take}
      testID={testID}
    >
      <Icon icon={X} size="inline" />
    </Pressable>
  );
}

/** In place of the text field (21.15). */
export function ClosedBar({ title, body }: { title: string; body: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom + space[4] }]}>
      <View style={styles.closed} accessible testID="chat-closed">
        <Text weight="semibold">{title}</Text>
        <Text variant="small" color="textMuted">
          {body}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  bar: { paddingTop: space[2], gap: space[2], backgroundColor: colors.bg },
  above: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  thumb: { width: 48, height: 48, borderRadius: radii.chip, backgroundColor: colors.surfaceInner },
  take: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  // Its icon stands at the edge of the screen's margin, and close to the field.
  add: {
    width: tapTarget.regular,
    height: 56,
    marginLeft: -space[3],
    marginRight: -space[2],
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    maxHeight: 144,
    paddingHorizontal: 14,
    paddingVertical: 15,
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
    color: colors.text,
    fontFamily: typeScale.body.fontFamily,
    fontSize: 16,
    lineHeight: 24,
    textAlignVertical: 'center',
  },
  send: {
    width: 56,
    height: 56,
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closed: {
    padding: space[4],
    gap: space[1],
    borderRadius: radii.inner,
    backgroundColor: colors.surface,
  },
});
