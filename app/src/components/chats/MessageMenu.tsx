// What a held message offers: the six reactions, Reply, Copy, Delete and Report.
import { CircleAlert, Copy, Flag, Reply, RotateCw, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CHAT_REACTIONS, type ChatReaction } from '../../data';
import { REACTIONS, type ChatRow } from '../../lib/chats';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { AskSheet } from '../communities/parts';
import { ErrorLine } from '../ErrorLine';
import { Body, Button, Icon, Text } from '../ui';
import { Choice, REACTION_ICONS } from './parts';

export function MessageMenu({
  row,
  open,
  busy,
  error,
  onClose,
  onReact,
  onReply,
  onCopy,
  onRetry,
  onDelete,
  onDiscard,
  onReport,
}: {
  row: ChatRow | null;
  /** Whether anything can be written here. */
  open: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onReact: (reaction: ChatReaction | null) => void;
  onReply: () => void;
  onCopy: () => void;
  onRetry: () => void;
  onDelete: (everyone: boolean) => void;
  onDiscard: () => void;
  onReport: () => void;
}) {
  const [deleting, setDeleting] = useState<string | null>(null);
  const message = row?.message ?? null;
  const fine = message?.state === 'ok';
  const current = message?.reactions.find((r) => r.mine)?.reaction ?? null;
  const asks = row !== null && deleting === row._id;
  const close = () => {
    setDeleting(null);
    onClose();
  };
  return (
    <>
      <AskSheet
        visible={row !== null && !asks}
        title={row?.waiting ? 'Not sent yet' : 'Message'}
        onClose={close}
        testID="message-menu"
      >
        {fine && open ? (
          <View style={styles.reactions}>
            {CHAT_REACTIONS.map((reaction) => {
              const on = current === reaction;
              return (
                <Pressable
                  key={reaction}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={on ? `Take back ${REACTIONS[reaction]}` : REACTIONS[reaction]}
                  disabled={busy}
                  onPress={() => onReact(on ? null : reaction)}
                  style={[styles.reaction, on ? styles.on : null]}
                  testID={`react-${reaction}`}
                >
                  <Icon icon={REACTION_ICONS[reaction]} />
                  <Text variant="label" color="textMuted">
                    {REACTIONS[reaction]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <View>
          {row?.waiting?.state === 'failed' ? (
            <Choice icon={RotateCw} label="Try again" onPress={onRetry} testID="menu-retry" />
          ) : null}
          {fine && open ? (
            <Choice icon={Reply} label="Reply" onPress={onReply} testID="menu-reply" />
          ) : null}
          {(fine || row?.waiting) && row?.text ? (
            <Choice icon={Copy} label="Copy the text" divider onPress={onCopy} testID="menu-copy" />
          ) : null}
          {row?.waiting ? (
            <Choice
              icon={Trash2}
              label="Do not send"
              divider
              onPress={onDiscard}
              testID="menu-discard"
            />
          ) : (
            <Choice
              icon={Trash2}
              label="Delete"
              divider={fine}
              onPress={() => setDeleting(row?._id ?? null)}
              testID="menu-delete"
            />
          )}
          {message && !message.mine && message.state !== 'removed' ? (
            <Choice icon={Flag} label="Report" divider onPress={onReport} testID="menu-report" />
          ) : null}
        </View>
        {error ? <ErrorLine text={error} testID="message-menu-error" /> : null}
        <Button
          variant="secondary"
          size="compact"
          label="Close"
          onPress={close}
          testID="message-menu-close"
        />
      </AskSheet>
      <AskSheet visible={asks} title="Delete this message?" onClose={close} testID="message-delete">
        <Body small>
          {message?.mine && fine
            ? 'For everyone: the others see that a message was deleted. For you: only you stop seeing it.'
            : 'Only you stop seeing it.'}
        </Body>
        {error ? <ErrorLine text={error} testID="message-delete-error" /> : null}
        <View style={styles.answers}>
          {message?.mine && fine ? (
            <Button
              variant="destructive"
              icon={Trash2}
              label="Delete for everyone"
              disabled={busy}
              onPress={() => onDelete(true)}
              testID="delete-everyone"
            />
          ) : null}
          <Button
            variant="destructive"
            icon={Trash2}
            label="Delete for me"
            disabled={busy}
            onPress={() => onDelete(false)}
            testID="delete-me"
          />
          <Button
            variant="secondary"
            size="compact"
            label="Keep it"
            disabled={busy}
            onPress={close}
            testID="delete-keep"
          />
        </View>
      </AskSheet>
    </>
  );
}

/** A line over the text field, for something that did not work. */
export function Notice({ text }: { text: string }) {
  return (
    <View style={styles.notice} accessible accessibilityRole="alert" testID="chat-notice">
      <Icon icon={CircleAlert} size="small" color="danger" />
      <Text variant="small" color="danger" style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  reactions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  reaction: {
    flexGrow: 1,
    minWidth: 88,
    minHeight: tapTarget.regular,
    paddingVertical: space[2],
    alignItems: 'center',
    gap: space[1],
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
  },
  on: { borderColor: colors.text },
  answers: { gap: 10 },
  notice: { flexDirection: 'row', gap: 6, paddingTop: space[2] },
});
