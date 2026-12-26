// Make this phone a café's counter (15.1): the short code its owner made on their own phone, in
// Manage café. Nobody signs in here. Whoever was signed in on the phone is signed out, and it opens
// in counter mode from then on.
import { useRouter, type Href } from 'expo-router';
import { Smartphone } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AboveKeyboard } from '../components/AboveKeyboard';
import { CounterPage, IconTile } from '../components/counter/CounterPage';
import { Body, Button, Heading, TextField } from '../components/ui';
import { useAuth } from '../lib/auth';
import { COUNTER_CODE_LENGTH, setUpProblemText } from '../lib/counter';
import { useCounter } from '../lib/counterMode';
import { cleanShortCode, groupShortCode } from '../lib/shortCode';
import { colors, space } from '../theme';

export default function CounterSetupScreen() {
  const router = useRouter();
  const { status } = useAuth();
  const { setUp } = useCounter();
  const [code, setCode] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const back = () => (router.canGoBack() ? router.back() : router.replace('/' as Href));

  async function submit() {
    if (working || code.length < COUNTER_CODE_LENGTH) return;
    setWorking(true);
    setError(undefined);
    const result = await setUp(code);
    // On success the counter gate opens the counter screen.
    if (!result.ok) {
      setWorking(false);
      setError(setUpProblemText[result.problem]);
      // A dead code leaves the field: a wrong one stays, so one letter can be fixed.
      if (result.problem === 'tooMany' || result.problem === 'expired') setCode('');
    }
  }

  if (working) {
    return (
      <CounterPage testID="counter-setup" title="Counter phone">
        <View style={styles.loading}>
          <ActivityIndicator color={colors.text} accessibilityLabel="Setting up the counter" />
          <Body small color="textMuted">
            Setting up the counter
          </Body>
        </View>
      </CounterPage>
    );
  }
  return (
    <AboveKeyboard style={styles.screen}>
      <CounterPage
        testID="counter-setup"
        title="Counter phone"
        onBack={back}
        footer={
          <Button
            testID="counter-setup-button"
            label="Set up this phone"
            onPress={() => void submit()}
            disabled={code.length < COUNTER_CODE_LENGTH}
          />
        }
      >
        <IconTile icon={Smartphone} />
        <Heading>Make this the counter phone</Heading>
        <Body color="textMuted">
          The café&apos;s owner makes a code on their own phone: Profile, Manage café, then Counter
          phone. Type it here within 10 minutes.
        </Body>
        <TextField
          testID="counter-setup-code"
          label="Code"
          value={groupShortCode(code)}
          onChangeText={(text) => {
            setCode(cleanShortCode(text, COUNTER_CODE_LENGTH));
            if (error) setError(undefined);
          }}
          error={error}
          helper="8 letters and numbers, like K7P4-8QMX."
          staff
          tabular
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          spellCheck={false}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
        />
        {status === 'signedIn' ? (
          <Body small color="textMuted" testID="counter-setup-signed-in">
            You are signed in here. Setting this up signs you out on this phone, and it opens at the
            counter from then on.
          </Body>
        ) : null}
      </CounterPage>
    </AboveKeyboard>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  loading: {
    paddingVertical: space[8],
    alignItems: 'center',
    gap: space[3],
  },
});
