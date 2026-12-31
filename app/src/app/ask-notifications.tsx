// Ask for notifications (18.3): right after the first punch or the first Going, once more after the
// first full card since, then never. Opened by useAskNotifications, never at launch. While pushes do
// not work (D111) nothing opens it, and a link to it goes to Explore.
import { Redirect, useRouter, type Href } from 'expo-router';
import { Bell, Coffee, Gift, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { ROOMY_HEIGHT } from '../components/counter/PinnedActions';
import { FormScreen } from '../components/FormScreen';
import { Body, Button, CommunityMark, Heading, Icon, Text } from '../components/ui';
import { accountData } from '../data';
import { PUSHES_WORK } from '../lib/firstVersion';
import { borderWidth, colors, radii, space } from '../theme';

function Example({ mark, title, line }: { mark: ReactNode; title: string; line: string }) {
  return (
    <View style={styles.example}>
      {mark}
      <View style={styles.flex}>
        <Text weight="semibold">{title}</Text>
        <Text variant="label" color="textMuted">
          {line}
        </Text>
      </View>
    </View>
  );
}

const pink = (icon: LucideIcon) => <Icon icon={icon} color="pink" />;

export default function AskNotificationsScreen() {
  return PUSHES_WORK ? <AskNotifications /> : <Redirect href={'/explore' as Href} />;
}

function AskNotifications() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const low = useWindowDimensions().height < ROOMY_HEIGHT;

  useEffect(() => {
    void accountData()
      .markAsked()
      .catch(() => {});
  }, []);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/explore' as Href));
  const turnOn = async () => {
    setBusy(true);
    await accountData()
      .turnOnNotifications()
      .catch(() => {});
    leave();
  };

  return (
    <FormScreen
      testID="ask-notifications"
      pinFooter
      fill
      bottomSpace={low ? space[4] : undefined}
      footer={
        <>
          <Button
            label="Turn on notifications"
            onPress={() => void turnOn()}
            disabled={busy}
            testID="ask-turn-on"
          />
          <Button variant="secondary" label="Not now" onPress={leave} testID="ask-not-now" />
        </>
      }
    >
      <View style={low ? styles.close : styles.page}>
        {/* Pictures of three pushes, two on a low phone, in the words we send: a screen reader goes straight to the question.
            The event's café is on the board and not here: a push never says where an event is. Its ticket
            comes with the tickets. */}
        <View
          style={[styles.examples, low ? styles.high : null]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Example
            mark={pink(Gift)}
            title="Your reward is ready at Lantern"
            line="1 free drink. Get it at the counter."
          />
          <Example
            mark={<CommunityMark name="Margin Notes" />}
            title={'Margin Notes at Juniper, 9\u00a0pm'}
            line="You have a place at October read."
          />
          {low ? null : (
            <Example
              mark={pink(Coffee)}
              title="2 punches at Grove Coffee"
              line="2 more for your reward."
            />
          )}
        </View>
        <Heading accessibilityRole="header">Know when a reward is ready</Heading>
        <Body color="textMuted">
          We send a push for your punches, rewards, and events you said you are going to. You choose
          which ones in Settings.
        </Body>
        <View style={styles.promise}>
          <Icon icon={Bell} size="inline" />
          <Text style={styles.flex}>No adverts, ever.</Text>
        </View>
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  page: { gap: space[6] },
  close: { gap: space[4] },
  examples: {
    paddingTop: space[8],
    gap: 10,
  },
  high: { paddingTop: space[3] },
  example: {
    paddingVertical: 14,
    paddingHorizontal: space[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  promise: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
});
