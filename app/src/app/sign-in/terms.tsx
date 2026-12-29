// The terms and 18 or over, asked on a screen of their own: when a new version came since the person
// last accepted, and when the line under the sign-in buttons did not reach the server. One button.
// Backing out signs out, and an account made just now goes again.
import {
  Redirect,
  Stack,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
  type Href,
} from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { ReadState } from '../../components/account/parts';
import { ErrorLine } from '../../components/ErrorLine';
import { FormScreen } from '../../components/FormScreen';
import { LegalLine } from '../../components/LegalLine';
import { FooterOutline } from '../../components/outlines/parts';
import { Body, Button, Heading } from '../../components/ui';
import { useGoOn, type AfterTrip } from '../../lib/afterSignIn';
import { useAuth } from '../../lib/auth';
import { finishSignUp, leaveSignUp } from '../../lib/signUp';
import { useSignUp } from '../../lib/useSignUp';
import { space } from '../../theme';

const NOT_SENT = 'Could not reach Commotion. Check your connection and try again.';

export default function SignInTermsScreen() {
  const router = useRouter();
  const { first, ...trip } = useLocalSearchParams<AfterTrip>();
  const { status, client, signOut } = useAuth();
  const { signUp, retry } = useSignUp();
  const goOn = useGoOn();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // Accepting or signing out leaves this page, nothing else: no Android back, no iPhone swipe.
  useFocusEffect(
    useCallback(() => {
      const watch = BackHandler.addEventListener('hardwareBackPress', () => true);
      return () => watch.remove();
    }, []),
  );

  if (status === 'signedOut' && !busy) return <Redirect href={'/explore' as Href} />;

  const mine = signUp.status === 'ready' ? signUp.data : null;
  const isNew = first === '1' || mine?.finished === false;

  async function accept() {
    if (!client || !mine) return;
    setBusy(true);
    setFailed(false);
    try {
      const done = mine.terms ? await finishSignUp(client, mine.terms) : mine;
      await goOn(trip, { needs: done.name ? null : 'name', first: isNew });
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  async function backOut() {
    setBusy(true);
    if (client && mine && !mine.finished) await leaveSignUp(client).catch(() => {});
    await signOut().catch(() => {});
    router.dismissTo('/explore' as Href);
  }

  return (
    <FormScreen
      testID="sign-in-terms"
      street
      bottomSpace={space[4]}
      footer={
        <>
          {failed ? <ErrorLine text={NOT_SENT} testID="terms-error" /> : null}
          {mine ? (
            <Button
              label={busy ? 'One moment' : 'Accept and continue'}
              onPress={() => void accept()}
              disabled={busy}
              testID="terms-accept"
            />
          ) : signUp.status === 'loading' ? (
            <FooterOutline name="the terms" words={148} />
          ) : null}
          <Button
            variant="secondary"
            label="Sign out"
            onPress={() => void backOut()}
            disabled={busy}
            testID="terms-leave"
          />
          <LegalLine doing="accepting" />
        </>
      }
    >
      <Stack.Screen options={{ gestureEnabled: false }} />
      <View style={styles.top} />
      <View style={styles.intro}>
        <Heading accessibilityRole="header">
          {isNew ? 'One last thing' : 'Our terms have changed'}
        </Heading>
        <Body color="textMuted">
          {isNew
            ? 'Commotion is for people who are 18 or over. Accept the terms to go on.'
            : 'Read them, then accept to go on. Commotion is for people who are 18 or over.'}
        </Body>
      </View>
      {signUp.status === 'error' ? (
        <ReadState status="error" outline={null} part onRetry={retry} />
      ) : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  // The name screen's height above its headline (6.10): neither has a back button.
  top: {
    height: 48 - space[6],
  },
  intro: {
    gap: space[3],
  },
});
