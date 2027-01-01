// Make this phone a café's counter (15.1): the short code its owner made on their own phone, in
// Manage café. Nobody signs in here. Whoever was signed in on the phone is signed out, and it opens
// in counter mode from then on: they are asked first, before the code is sent, so going back leaves
// it good for another phone.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Smartphone } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, View } from 'react-native';

import { AboveKeyboard } from '../components/AboveKeyboard';
import { CounterPage, IconTile } from '../components/counter/CounterPage';
import { useSwipeStep } from '../components/SwipeBack';
import { Body, Button, Heading, TextField } from '../components/ui';
import { useAuth } from '../lib/auth';
import { COUNTER_CODE_LENGTH, setUpProblemText } from '../lib/counter';
import { useCounter } from '../lib/counterMode';
import { previewSetUpCode } from '../lib/preview';
import { cleanShortCode, groupShortCode } from '../lib/shortCode';
import { colors, space } from '../theme';

export default function CounterSetupScreen() {
  const router = useRouter();
  const { status } = useAuth();
  const { setUp } = useCounter();
  // A board of the preview page types it and sends it. A production build has none.
  const typed = previewSetUpCode(useLocalSearchParams<{ code?: string }>().code);
  const [code, setCode] = useState(typed ?? '');
  const [working, setWorking] = useState(false);
  const [warning, setWarning] = useState(false);
  const [error, setError] = useState<string | undefined>();
  /** Where the code and what is wrong with it end on the page. */
  const [codeEnds, setCodeEnds] = useState(0);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/explore' as Href));
  // Until it is known whether somebody is signed in, nobody can be warned.
  const ready = code.length === COUNTER_CODE_LENGTH && status !== 'loading';

  function submit() {
    if (!ready || working) return;
    if (status === 'signedIn') {
      setError(undefined);
      setWarning(true);
    } else void setUpThisPhone();
  }

  async function setUpThisPhone() {
    setWarning(false);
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

  const submitting = useRef(submit);
  useEffect(() => {
    submitting.current = submit;
  });
  const signedInKnown = status !== 'loading';
  useEffect(() => {
    if (typed && signedInKnown) submitting.current();
  }, [typed, signedInKnown]);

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
  if (warning) {
    return <Warning onYes={() => void setUpThisPhone()} onBack={() => setWarning(false)} />;
  }
  return (
    <AboveKeyboard foot style={styles.screen}>
      <CounterPage
        testID="counter-setup"
        title="Counter phone"
        onBack={back}
        pinned
        saying={error !== undefined}
        saidEnds={codeEnds}
        footer={
          <Button
            testID="counter-setup-button"
            label="Set up this phone"
            onPress={submit}
            disabled={!ready}
          />
        }
      >
        <IconTile icon={Smartphone} />
        <Heading>Make this the counter phone</Heading>
        <Body color="textMuted">
          The café&apos;s owner makes a code on their own phone: Settings, Manage café, then Counter
          phone. Type it here within 10 minutes.
        </Body>
        <View
          onLayout={({ nativeEvent: { layout } }) => setCodeEnds(layout.y + layout.height)}
          testID="counter-setup-field"
        >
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
            onSubmitEditing={submit}
          />
        </View>
        <View style={styles.spacer} />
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

/** Somebody is signed in here. Nothing has changed yet, on the server or on the phone. */
function Warning({ onYes, onBack }: { onYes: () => void; onBack: () => void }) {
  useSwipeStep(onBack);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);
  return (
    <CounterPage
      testID="counter-setup-warning"
      title="Counter phone"
      onBack={onBack}
      pinned
      footer={
        <>
          <Button testID="counter-setup-yes" label="Make it the counter" onPress={onYes} />
          <Button testID="counter-setup-no" variant="secondary" label="Go back" onPress={onBack} />
        </>
      }
    >
      <IconTile icon={Smartphone} tone="caution" />
      <Heading>This phone will show only the counter</Heading>
      <Body color="textMuted">
        You will be signed out on it, and nobody can sign in here while it is the counter. Your
        account stays as it is.
      </Body>
      <Body color="textMuted">
        To turn the counter off later, an owner of the café types their PIN on this phone.
      </Body>
    </CounterPage>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  spacer: {
    flex: 1,
  },
  loading: {
    paddingVertical: space[8],
    alignItems: 'center',
    gap: space[3],
  },
});
