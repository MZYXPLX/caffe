// The menu of a whole chat: with a friend, mute, delete, report and block; of a hangout, mute, report and
// leave (21.43), with who is in it behind its title.
import {
  Ban,
  Bell,
  BellOff,
  Flag,
  Trash2,
  UserRound,
} from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { Chat } from '../../data';
import { chatTitle } from '../../lib/chats';
import { space, tapTarget } from '../../theme';
import { AskSheet } from '../communities/parts';
import { ErrorLine } from '../ErrorLine';
import { blockAndHangouts } from '../people/PersonMenu';
import { Body, Button, PressableScale, Text } from '../ui';
import { ChatCircle, Choice } from './parts';

export type ChatMenuStep = 'menu' | 'people' | 'clear' | 'report' | 'block' | null;

export function ChatMenu({
  chat,
  me,
  step,
  busy,
  error,
  onStep,
  onPerson,
  onMute,
  onClear,
  onReportPerson,
  onBlock,
  hangout,
}: {
  chat: Chat;
  me: string | null;
  step: ChatMenuStep;
  busy: boolean;
  error: string | null;
  onStep: (step: ChatMenuStep) => void;
  onPerson: (id: string) => void;
  onMute: () => void;
  onClear: () => void;
  onReportPerson: () => void;
  onBlock: () => void;
  /** Only in the chat of a hangout: what its menu has (21.43). */
  hangout?: {
    /** Null: they are not going any more, or it is over. */
    onLeave: (() => void) | null;
    /** Null for anybody but the starter. */
    onRemove: (() => void) | null;
    onReport: () => void;
  };
}) {
  const close = () => onStep(null);
  const title = chatTitle(chat);
  const { person, muted } = chat;
  const wrong = error ? <ErrorLine text={error} testID="chat-menu-error" /> : null;
  return (
    <>
      <AskSheet
        visible={step === 'menu' && chat.kind === 'group'}
        untitled
        title={title}
        onClose={close}
        testID="chat-menu"
      >
        <View style={styles.rows}>
          <Choice
            label={muted ? 'Turn its notifications on' : 'Mute this chat'}
            disabled={busy}
            onPress={onMute}
            testID="chat-menu-mute"
          />
          {hangout ? (
            <Choice
              label="Report"
              divider
              onPress={hangout.onReport}
              testID="chat-menu-report"
            />
          ) : null}
          {hangout?.onRemove ? (
            <Choice
              label="Remove someone"
              divider
              onPress={hangout.onRemove}
              testID="chat-menu-remove"
            />
          ) : null}
          {hangout?.onLeave ? (
            <Choice
              label="Leave"
              danger
              divider
              onPress={hangout.onLeave}
              testID="chat-menu-leave"
            />
          ) : null}
        </View>
        {wrong}
      </AskSheet>
      <AskSheet
        visible={step === 'menu' && chat.kind === 'friends'}
        title={title}
        onClose={close}
        testID="chat-menu"
      >
        <View>
          {person ? (
            <Choice
              icon={UserRound}
              label={`Open the page of ${person.name}`}
              onPress={() => onPerson(person.id)}
              testID="chat-menu-page"
            />
          ) : null}
          <Choice
            icon={muted ? Bell : BellOff}
            label={muted ? 'Turn notifications on' : 'Mute'}
            note={muted ? undefined : 'No notifications from this chat, and it is not counted.'}
            disabled={busy}
            divider
            onPress={onMute}
            testID="chat-menu-mute"
          />
          <Choice
            icon={Trash2}
            label="Delete all messages for me"
            disabled={busy}
            divider
            onPress={() => onStep('clear')}
            testID="chat-menu-clear"
          />
          <Choice
            icon={Flag}
            label="Report"
            disabled={busy}
            divider
            onPress={() => onStep('report')}
            testID="chat-menu-report"
          />
          {person ? (
            <Choice
              icon={Ban}
              label={`Block ${person.name}`}
              note="You see nothing of each other anywhere on Commotion."
              disabled={busy}
              divider
              onPress={() => onStep('block')}
              testID="chat-menu-block"
            />
          ) : null}
        </View>
        {wrong}
        <Button
          variant="secondary"
          size="compact"
          label="Close"
          onPress={close}
          testID="chat-menu-close"
        />
      </AskSheet>
      <AskSheet
        visible={step === 'people'}
        title="Who is here"
        onClose={close}
        testID="chat-people"
      >
        <View>
          {chat.people
            .filter((p) => p.here)
            .map((p) => (
              <PressableScale
                key={p.id}
                accessibilityRole="button"
                accessibilityLabel={p.id === me ? 'You' : `${p.name}. Open their page`}
                disabled={p.id === me}
                onPress={() => onPerson(p.id)}
                style={styles.person}
                testID={`chat-person-${p.id}`}
              >
                <ChatCircle person={p} />
                <Text weight="semibold">{p.id === me ? 'You' : p.name}</Text>
              </PressableScale>
            ))}
        </View>
        <Button
          variant="secondary"
          size="compact"
          label="Close"
          onPress={close}
          testID="chat-people-close"
        />
      </AskSheet>
      <AskSheet
        visible={step === 'clear'}
        title="Delete all messages for you?"
        onClose={close}
        testID="chat-clear"
      >
        <Body small>
          Every message in this chat goes for you. The others keep theirs. You cannot undo this.
        </Body>
        {wrong}
        <View style={styles.answers}>
          <Button
            variant="destructive"
            icon={Trash2}
            label="Delete for me"
            disabled={busy}
            onPress={onClear}
            testID="chat-clear-confirm"
          />
          <Button
            variant="secondary"
            size="compact"
            label="Keep them"
            disabled={busy}
            onPress={close}
            testID="chat-clear-keep"
          />
        </View>
      </AskSheet>
      <AskSheet
        visible={step === 'report'}
        title="What do you want to report?"
        onClose={close}
        testID="chat-report"
      >
        <Body small>
          For a message or a photo: close this, hold the message and tap Report. The Commotion team
          then sees that message and up to 5 before and after it.
        </Body>
        <View style={styles.answers}>
          {person ? (
            <Button
              variant="secondary"
              icon={Flag}
              label={`Report ${person.name}`}
              onPress={onReportPerson}
              testID="chat-report-person"
            />
          ) : null}
          <Button
            variant="secondary"
            size="compact"
            label="Close"
            onPress={close}
            testID="chat-report-close"
          />
        </View>
      </AskSheet>
      <AskSheet
        visible={step === 'block'}
        title={`Block ${title}?`}
        onClose={close}
        testID="chat-block"
      >
        <Body small>
          {`This chat goes out of sight for both of you, and you see nothing of each other anywhere. ${title} is not told. If something was wrong, report it first: after a block you cannot open the messages. You can undo a block in Profile, under People you blocked.`}
        </Body>
        <Body small>{blockAndHangouts(title)}</Body>
        {wrong}
        <View style={styles.answers}>
          <Button
            variant="secondary"
            icon={Flag}
            label="Report first"
            disabled={busy}
            onPress={() => onStep('report')}
            testID="chat-block-report"
          />
          <Button
            variant="destructive"
            icon={Ban}
            label={`Block ${title}`}
            disabled={busy}
            onPress={onBlock}
            testID="chat-block-confirm"
          />
          <Button
            variant="secondary"
            size="compact"
            label="Not now"
            disabled={busy}
            onPress={close}
            testID="chat-block-not-now"
          />
        </View>
      </AskSheet>
    </>
  );
}

const styles = StyleSheet.create({
  // The rows have their own room, over the first and under the last.
  rows: { marginTop: -space[2], marginBottom: -space[3] },
  answers: { gap: 10 },
  person: {
    minHeight: tapTarget.regular + space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
});
