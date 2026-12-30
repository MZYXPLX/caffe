// Help (7.10): four common questions, one open at a time, and how to reach the Commotion team. It
// works signed out too: "Lost this number?" on sign-in opens it.
import { useRouter, type Href } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import {
  ChevronDown,
  ChevronUp,
  Coffee,
  Gift,
  MessageCircle,
  Pencil,
  Smartphone,
} from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTeamMessage } from '../../components/account/parts';
import { FormScreen } from '../../components/FormScreen';
import { Body, Button, Card, Heading, Icon, PressableScale, Text } from '../../components/ui';
import { useAuthIfAny } from '../../lib/auth';
import { AND_REWARDS } from '../../lib/xpWords';
import { borderWidth, colors, space } from '../../theme';

const QUESTIONS: { icon: LucideIcon; question: string; answer: string }[] = [
  {
    icon: Smartphone,
    question: 'I have a new phone',
    answer: `Sign in there with the same Google or Apple account. Your cards${AND_REWARDS} come with you, and the code on your old phone stops working.`,
  },
  {
    icon: Coffee,
    question: 'A punch is missing',
    answer:
      'Ask at the counter on the same visit. The barista can scan you again. Later than that, message us with the café and the time.',
  },
  {
    icon: Gift,
    question: 'My reward is gone',
    answer: 'Rewards last 90 days. The card shows the date it was used, or the date it ended.',
  },
  {
    icon: Pencil,
    question: 'I want another way to sign in',
    answer:
      'In Settings, under Your data, tap Add another sign-in. Google and Apple then open the same account.',
  },
];

export default function HelpScreen() {
  const router = useRouter();
  const [open, setOpen] = useState<number | null>(0);
  const { message, toast } = useTeamMessage();
  // Opened from sign-in there are no settings behind it to name.
  const fromSettings = useAuthIfAny()?.status === 'signedIn';

  return (
    <View style={styles.screen}>
      <FormScreen
        testID="help"
        street
        title={fromSettings ? 'Settings' : undefined}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/explore' as Href))}
      >
        <Heading accessibilityRole="header">Help</Heading>
        <Card bordered style={styles.questions}>
          {QUESTIONS.map(({ icon, question, answer }, i) => {
            const on = open === i;
            return (
              <View key={question} style={i > 0 ? styles.divider : null}>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={question}
                  accessibilityState={{ expanded: on }}
                  onPress={() => setOpen(on ? null : i)}
                  style={styles.question}
                  testID={`help-question-${i}`}
                >
                  <Icon icon={icon} size="inline" />
                  <Text style={styles.flex}>{question}</Text>
                  <Icon icon={on ? ChevronUp : ChevronDown} size="inline" color="textMuted" />
                </PressableScale>
                {on ? (
                  <Body small color="textMuted" style={styles.answer} testID={`help-answer-${i}`}>
                    {answer}
                  </Body>
                ) : null}
              </View>
            );
          })}
        </Card>
        <Card bordered style={styles.contact}>
          <Heading level="section" accessibilityRole="header">
            Still stuck?
          </Heading>
          <Body small color="textMuted">
            {message
              ? 'Message the Commotion team on WhatsApp. Say which café and when, and we can find it.'
              : 'The Commotion team answers on WhatsApp. Our number is not open yet.'}
          </Body>
          {message ? (
            <Button
              icon={MessageCircle}
              label="Message the Commotion team"
              onPress={message}
              testID="help-message"
            />
          ) : null}
          <Body small color="textMuted">
            Every day, 12 to 8 pm. We reply within a day.
          </Body>
        </Card>
        <Body small color="textMuted">
          We never ask for a password. Do not share one with anyone.
        </Body>
      </FormScreen>
      {toast}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  questions: {
    paddingVertical: 0,
    paddingHorizontal: space[4],
  },
  divider: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  question: {
    minHeight: 60,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  answer: {
    paddingLeft: space[8],
    paddingBottom: space[4],
  },
  contact: {
    gap: space[3],
  },
});
