// Report one message or its photo, in the look of 7.20 and 7.21. It says what the team will see, and
// offers a block only after the report is in: after a block nobody can open the messages.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ErrorLine } from '../../../components/ErrorLine';
import { Field, Input, Radio } from '../../../components/organiser/parts';
import {
  MessageScreen,
  Middle,
  PeopleScreen,
  PeopleTop,
  RowsCard,
} from '../../../components/people/parts';
import { Button, Heading, Text } from '../../../components/ui';
import {
  CHAT_LIMITS,
  chatEngine,
  chatsData,
  peopleData,
  PERSON_REPORT_REASONS,
  useChatState,
  type PersonReportReason,
} from '../../../data';
import { messageText, nameIn } from '../../../lib/chats';
import { failedText } from '../../../lib/connection';
import { borderWidth, colors, radii, space, tapTarget } from '../../../theme';
import { ENOUGH_FOR_TODAY } from '../../../lib/dayLimit';

export default function ReportMessageScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ message: string; chat: string; sent?: string }>();
  const held = useChatState((state) => state.chats[params.chat]?.held ?? null);
  const [reason, setReason] = useState<PersonReportReason>(PERSON_REPORT_REASONS[0]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(params.sent === 'yes');

  const message = held?.messages.find((m) => m.id === params.message);
  const from = message?.from ?? null;
  const name = held && from ? nameIn(held.chat.people, from) : null;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/chats' as Href));

  const send = async () => {
    setBusy(true);
    setError(null);
    const done = await chatsData()
      .report(params.message, reason, note.trim())
      .catch(() => null);
    setBusy(false);
    if (!done?.ok) {
      return setError(
        done?.reason === 'day' ? ENOUGH_FOR_TODAY : failedText('Could not send. Try again.'),
      );
    }
    setSent(true);
    void chatEngine.catchUp(params.chat);
  };
  const block = async () => {
    setBusy(true);
    setError(null);
    const done = await peopleData()
      .block(from!)
      .catch(() => null);
    setBusy(false);
    if (!done?.ok) {
      return setError(
        done?.reason === 'day' ? ENOUGH_FOR_TODAY : failedText('Could not save. Try again.'),
      );
    }
    void chatEngine.refreshList();
    // A chat with one friend is out of sight now; a group is still there.
    if (held?.chat.kind === 'group' || !router.canDismiss()) return back();
    router.dismiss(2);
  };

  if (sent) {
    return (
      <MessageScreen
        testID="chat-report-sent"
        top={<PeopleTop close onBack={back} />}
        bottom={
          <View style={styles.bottom}>
            {error ? <ErrorLine text={error} testID="block-error" /> : null}
            <Button label="Done" onPress={back} testID="report-done" />
            {from && name ? (
              <Button
                variant="secondary"
                size="compact"
                label={`Block ${name}`}
                disabled={busy}
                onPress={() => void block()}
                testID="report-block"
              />
            ) : null}
          </View>
        }
      >
        <Middle icon={Check} title="Thank you for telling us">
          The Commotion team will look at it within 24 hours.
        </Middle>
      </MessageScreen>
    );
  }
  return (
    <PeopleScreen
      testID="chat-report-screen"
      top={<PeopleTop close title="Report" onBack={back} />}
      bottom={
        <View style={styles.bottom}>
          {error ? <ErrorLine text={error} testID="report-error" /> : null}
          <Button
            label={busy ? 'Sending' : 'Send report'}
            disabled={busy}
            onPress={() => void send()}
            testID="report-send"
          />
        </View>
      }
    >
      <View style={styles.head}>
        <Heading>What is wrong?</Heading>
        {name ? (
          <Text variant="small" color="textMuted">
            {`A message from ${name}`}
          </Text>
        ) : null}
      </View>
      {message ? (
        <View style={styles.quote}>
          <Text numberOfLines={4}>{messageText(message)}</Text>
        </View>
      ) : null}
      <RowsCard accessibilityRole="radiogroup" accessibilityLabel="Reason">
        {PERSON_REPORT_REASONS.map((one, i) => (
          <Pressable
            key={one}
            accessibilityRole="radio"
            accessibilityState={{ checked: one === reason }}
            accessibilityLabel={one}
            onPress={() => setReason(one)}
            style={[styles.reason, i > 0 ? styles.divider : null]}
            testID={`reason-${i}`}
          >
            <Text style={styles.flex}>{one}</Text>
            <Radio on={one === reason} />
          </Pressable>
        ))}
      </RowsCard>
      <Field label="Anything to add (optional)">
        <Input
          value={note}
          onChange={setNote}
          label="Anything to add, optional"
          placeholder="For the Commotion team only"
          max={CHAT_LIMITS.reportNote}
          lines={2}
          testID="report-note"
        />
      </Field>
      <Text variant="small" color="textMuted" testID="report-what">
        {`The Commotion team will see this message and up to 5 before and after it. ${name ?? 'The person'} is not told who reported it.`}
      </Text>
    </PeopleScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { gap: 6 },
  bottom: { gap: 10 },
  quote: { padding: space[4], borderRadius: radii.inner, backgroundColor: colors.surface },
  reason: {
    minHeight: tapTarget.regular,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
});
