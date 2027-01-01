// Counter phone (Manage café): the owner makes a short code here and types it on the phone at the
// counter, which has no account on it. The code works for 10 minutes, once. The phones that are the
// counter now are listed under it, and an owner turns one off here. On the counter phone itself that
// takes their PIN, so an owner who has none is told not to use the code on this phone.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Check, Power, Smartphone, TriangleAlert } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AskSheet } from '../../../components/communities/parts';
import { ErrorLine } from '../../../components/ErrorLine';
import { OwnerCounterOutline } from '../../../components/outlines/owner';
import { OwnerBar, OwnerMessage, OwnerPage, OwnerSignIn } from '../../../components/owner/parts';
import { Body, Button, Card, formatSeconds, Heading, Icon, Text } from '../../../components/ui';
import { dataNow, ownerData, useCounterPhones, type CounterPhones } from '../../../data';
import { useAuth } from '../../../lib/auth';
import { useBackName } from '../../../lib/backName';
import { dayMonth } from '../../../lib/dates';
import { useSecondsLeft, type Wait } from '../../../lib/otp';
import { spokenShortCode } from '../../../lib/shortCode';
import { space } from '../../../theme';

const CODE_SECONDS = 10 * 60;
/** How often it looks for the new counter phone while a code waits. */
const LOOK_MS = 3000;
const NOT_SENT = 'Could not reach Commotion. Check your connection and try again.';

/** The code on screen, and the phones there were before it. */
type Made = Wait & { code: string; before: string[] };

const STEPS = [
  'Open Commotion on the phone at your counter.',
  'Open Settings, then Make this a café\u2019s counter phone.',
  'Type the code there.',
];

export default function OwnerCounterScreen() {
  const router = useRouter();
  const backTo = useBackName('Settings');
  const { cafeId } = useLocalSearchParams<{ cafeId: string }>();
  const { status } = useAuth();
  const loaded = useCounterPhones(cafeId);
  // Read again here while a code waits and after a phone was turned off: newer than `loaded`.
  const [newer, setNewer] = useState<CounterPhones | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const left = useSecondsLeft(made);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile' as Href));
  const read = newer ?? (loaded.status === 'ready' ? loaded.data : null);
  const waiting = made !== null && left > 0;
  const setUp = made !== null && Boolean(read?.phones.some((p) => !made.before.includes(p.id)));

  useEffect(() => {
    if (!waiting || setUp || !cafeId) return;
    let active = true;
    const timer = setInterval(() => {
      ownerData()
        .counter(cafeId)
        .then((now) => active && now && setNewer(now))
        .catch(() => {});
    }, LOOK_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [waiting, setUp, cafeId]);

  if (status === 'signedOut') return <OwnerSignIn />;
  if (!read || !cafeId) {
    return (
      <OwnerMessage
        status={loaded.status}
        outline={<OwnerCounterOutline />}
        label={backTo}
        missing="Only the café's owner can set up its counter phone."
        onBack={back}
        testID="owner-counter-message"
      />
    );
  }

  async function make() {
    setBusy(true);
    setError(null);
    const result = await ownerData().makeCounterCode(cafeId!);
    setBusy(false);
    if (!result.ok) {
      setError(
        result.reason === 'not_owner'
          ? 'Only an owner of this café can make a code.'
          : 'Could not make a code. Check your connection and try again.',
      );
      return;
    }
    const since = Date.now();
    const seconds = Math.round((Date.parse(result.expiresAt) - dataNow().getTime()) / 1000);
    setMade({
      code: result.code,
      since,
      // A phone whose clock is wrong, and not put right yet, still counts down from ten minutes.
      seconds: seconds > 0 && seconds <= CODE_SECONDS ? seconds : CODE_SECONDS,
      before: read!.phones.map((p) => p.id),
    });
  }

  async function turnOff(phoneId: string) {
    setBusy(true);
    setError(null);
    const result = await ownerData().turnOffCounter(phoneId);
    if (result.ok) {
      setNewer({ ...read!, phones: read!.phones.filter((p) => p.id !== phoneId) });
      setMade(null);
    } else setError(NOT_SENT);
    setAsking(null);
    setBusy(false);
  }

  const showCode = made !== null && !setUp;
  return (
    <OwnerPage
      testID="owner-counter-screen"
      top={<OwnerBar label={backTo} onBack={back} />}
      action={
        <Button
          variant={showCode && left > 0 ? 'secondary' : 'primary'}
          label={busy ? 'One moment' : made ? 'Make a new code' : 'Make a code'}
          onPress={() => void make()}
          disabled={busy}
          testID="counter-make-code"
        />
      }
    >
      <View style={styles.block}>
        <Heading accessibilityRole="header">Counter phone</Heading>
        <Body color="textMuted">
          {`The phone baristas use at ${read.cafeName}. Nobody signs in on it: you make a code here, and type it there.`}
        </Body>
      </View>

      {read.myPinIsSet === false && !setUp ? (
        <Card bordered="caution" style={styles.warning} testID="counter-my-pin-missing">
          <Icon icon={TriangleAlert} color="caution" />
          <View style={[styles.flex, styles.words]}>
            <Text weight="semibold">You have no PIN yet</Text>
            <Body small>
              Use the code on another phone, not on this one. Without a PIN you can only turn a
              counter phone off here, in Manage café. Ask the Commotion team for a PIN.
            </Body>
          </View>
        </Card>
      ) : null}
      {showCode ? (
        <Card bordered style={styles.block} testID="counter-code-card">
          <Body small color="textMuted">
            Type this on the counter phone
          </Body>
          <Text
            variant="headline"
            tabular
            selectable
            accessibilityLabel={spokenShortCode(made.code)}
            testID="counter-code"
          >
            {made.code}
          </Text>
          <Text variant="small" tabular accessibilityRole="timer" testID="counter-code-left">
            {left > 0
              ? `Works for ${formatSeconds(left)}`
              : 'This code has run out. Make a new one.'}
          </Text>
        </Card>
      ) : null}
      {setUp ? (
        <Card bordered style={styles.line} testID="counter-set-up">
          <Icon icon={Check} />
          <Body style={styles.flex}>
            The counter phone is set up. Baristas can tap their name and type their PIN.
          </Body>
        </Card>
      ) : (
        <View style={styles.block}>
          {STEPS.map((step, i) => (
            <View key={step} style={styles.line}>
              <Text weight="semibold" tabular>
                {`${i + 1}.`}
              </Text>
              <Body style={styles.flex}>{step}</Body>
            </View>
          ))}
        </View>
      )}
      {error ? <ErrorLine text={error} testID="counter-error" /> : null}

      {read.phones.length > 0 ? (
        <View style={styles.block} testID="counter-phones">
          <Heading level="section">Counter phones now</Heading>
          {read.phones.map((phone) => (
            <Card key={phone.id} bordered padding="compact" style={styles.line}>
              <Icon icon={Smartphone} />
              <Body style={styles.flex}>{`Set up on ${dayMonth(new Date(phone.since))}`}</Body>
              <Button
                variant="secondary"
                size="compact"
                label="Turn off"
                accessibilityLabel={`Turn off the counter phone set up on ${dayMonth(new Date(phone.since))}`}
                onPress={() => setAsking(phone.id)}
                disabled={busy}
                testID={`counter-turn-off-${phone.id}`}
              />
            </Card>
          ))}
        </View>
      ) : null}

      <AskSheet
        visible={asking !== null}
        title="Turn off this counter phone?"
        onClose={() => setAsking(null)}
        testID="counter-off-sheet"
      >
        <Body small>
          Baristas cannot unlock it any more, and it goes back to being an ordinary phone. You can
          set it up again with a new code.
        </Body>
        <View style={styles.block}>
          <Button
            variant="destructive"
            icon={Power}
            label={busy ? 'Turning off' : 'Turn off'}
            onPress={() => void turnOff(asking!)}
            disabled={busy}
            testID="counter-off-confirm"
          />
          <Button
            variant="secondary"
            label="Keep it on"
            onPress={() => setAsking(null)}
            disabled={busy}
            testID="counter-off-keep"
          />
        </View>
      </AskSheet>
    </OwnerPage>
  );
}

export const styles = StyleSheet.create({
  block: {
    gap: space[3],
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  warning: {
    flexDirection: 'row',
    gap: space[3],
  },
  words: {
    gap: space[1],
  },
});
